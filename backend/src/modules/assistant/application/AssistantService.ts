import type {
  AgentRunDetail,
  AgentRunPage,
  AiProviderId,
  ChatMessage,
  ConfirmPendingActionResponse,
  Conversation,
  ConversationPage,
  ListConversationsQuery,
  ListMessagesQuery,
  ListRunsQuery,
  MessagePage,
  ProvidersResponse,
  SendMessageResponse,
} from '@deltask/shared';
import type { Logger } from 'pino';
import type { Clock } from '../../../shared/clock.js';
import { AppError, NotFoundError } from '../../../shared/errors/AppError.js';
import { addDays, startOfDayInTimeZone } from '../../../shared/time.js';
import type { TaskService } from '../../tasks/index.js';
import { stripDelimiter, truncate } from '../domain/sanitize.js';
import type {
  AssistantRepository,
  MessageRecord,
  NewMessage,
  PendingActionRecord,
} from './AssistantRepository.js';
import type { CircuitBreaker } from './CircuitBreaker.js';
import { ConfirmationService, type AgentActionNotifier } from './ConfirmationService.js';
import { ContextBuilder } from './ContextBuilder.js';
import { Orchestrator, type ToolStrategy, type TraceStep } from './Orchestrator.js';
import { LlmProviderError, type LlmProvider } from './ports/LlmProvider.js';
import { ProviderCaller, realSleep, type Sleep } from './ProviderCaller.js';
import type { Candidate, ProviderRegistry } from './ProviderRegistry.js';
import { toChatMessage, toConversationDto, toRunDto, toStepDto } from './presenters.js';
import type { QuotaGuard } from './QuotaGuard.js';
import type { ToolRegistry } from './tools/ToolRegistry.js';
import { TurnExecutor } from './TurnExecutor.js';

export const DEFAULT_CONVERSATION_TITLE = 'Nova conversa';
export const PENDING_TTL_MS = 10 * 60_000;
const RUN_DEADLINE_MS = 180_000;
const DAY_MS = 86_400_000;

export const PROVIDER_LABEL: Record<AiProviderId, string> = {
  OLLAMA: 'Ollama',
  GEMINI: 'Gemini',
  GROQ: 'Groq',
};

export type UserSettingsLookup = (
  userId: string,
) => Promise<{ timezone: string; aiProvider: AiProviderId | null }>;

export type AssistantConfig = {
  userMessagesPerDay: number;
  toolStrategy: 'auto' | ToolStrategy;
};

export type AssistantDeps = {
  repo: AssistantRepository;
  registry: ProviderRegistry;
  quota: QuotaGuard;
  breaker: CircuitBreaker;
  tools: ToolRegistry;
  tasks: TaskService;
  clock: Clock;
  logger: Logger;
  userSettings: UserSettingsLookup;
  notify: AgentActionNotifier;
  config: AssistantConfig;
  sleep?: Sleep;
};

/** Casos de uso do assistente (api.md §7). */
export class AssistantService {
  private readonly orchestrator: Orchestrator;
  private readonly context: ContextBuilder;
  readonly confirmations: ConfirmationService;

  constructor(private readonly deps: AssistantDeps) {
    this.orchestrator = new Orchestrator(deps.tools);
    this.context = new ContextBuilder(deps.repo);
    this.confirmations = new ConfirmationService(deps.repo, deps.tasks, deps.clock, deps.notify);
  }

  // ---------- Provedores ----------

  async providers(userId: string): Promise<ProvidersResponse> {
    const settings = await this.deps.userSettings(userId);
    const used = await this.deps.repo.countUserMessagesSince(userId, this.dayAgo());
    return {
      providers: await this.deps.registry.status(settings.aiProvider),
      active: this.deps.registry.primaryFor(settings.aiProvider) ?? null,
      userMessagesToday: { used, limit: this.deps.config.userMessagesPerDay },
    };
  }

  // ---------- Conversas ----------

  async createConversation(userId: string, title?: string): Promise<Conversation> {
    return toConversationDto(await this.deps.repo.createConversation(userId, title));
  }

  async listConversations(
    userId: string,
    query: ListConversationsQuery,
  ): Promise<ConversationPage> {
    const { items, total } = await this.deps.repo.listConversations(
      userId,
      { q: query.q || undefined },
      { skip: (query.page - 1) * query.pageSize, take: query.pageSize },
    );
    return {
      items: items.map(toConversationDto),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async renameConversation(userId: string, id: string, title: string): Promise<Conversation> {
    const updated = await this.deps.repo.updateConversation(userId, id, { title });
    if (!updated) throw new NotFoundError('Conversa');
    return toConversationDto(updated);
  }

  async deleteConversation(userId: string, id: string): Promise<void> {
    if (!(await this.deps.repo.deleteConversation(userId, id))) throw new NotFoundError('Conversa');
  }

  async listMessages(userId: string, id: string, query: ListMessagesQuery): Promise<MessagePage> {
    await this.requireConversation(userId, id);
    const rows = await this.deps.repo.listVisibleMessages(id, {
      before: query.before,
      limit: query.limit + 1,
    });
    const page = rows.slice(0, query.limit).reverse();
    return { items: await this.present(page), hasMore: rows.length > query.limit };
  }

  // ---------- Execuções ----------

  async listRuns(userId: string, query: ListRunsQuery): Promise<AgentRunPage> {
    const { timezone } = await this.deps.userSettings(userId);
    const { items, total } = await this.deps.repo.listRuns(
      userId,
      {
        status: query.status,
        from: query.from ? startOfDayInTimeZone(query.from, timezone) : undefined,
        to: query.to ? startOfDayInTimeZone(addDays(query.to, 1), timezone) : undefined,
      },
      { skip: (query.page - 1) * query.pageSize, take: query.pageSize },
    );
    return { items: items.map(toRunDto), page: query.page, pageSize: query.pageSize, total };
  }

  async getRun(userId: string, id: string): Promise<AgentRunDetail> {
    const run = await this.deps.repo.findRun(userId, id);
    if (!run) throw new NotFoundError('Execução');
    const steps = await this.deps.repo.runSteps(id);
    return { run: toRunDto(run), steps: steps.map(toStepDto) };
  }

  // ---------- Confirmação ----------

  async confirm(userId: string, id: string): Promise<ConfirmPendingActionResponse> {
    const { message, actions, runId } = await this.confirmations.confirm(userId, id);
    return { message: (await this.present([message]))[0]!, actions, runId };
  }

  reject(userId: string, id: string): Promise<void> {
    return this.confirmations.reject(userId, id);
  }

  // ---------- Mensagem ----------

  async sendMessage(
    userId: string,
    conversationId: string,
    rawContent: string,
    clientSignal: AbortSignal,
  ): Promise<SendMessageResponse> {
    const conversation = await this.requireConversation(userId, conversationId);
    const used = await this.deps.repo.countUserMessagesSince(userId, this.dayAgo());
    if (used >= this.deps.config.userMessagesPerDay) {
      throw new AppError(
        429,
        'AI_USER_QUOTA',
        'Limite diário do assistente',
        `Você usou as ${this.deps.config.userMessagesPerDay} mensagens de hoje. O limite renova em 24 horas.`,
      );
    }
    const settings = await this.deps.userSettings(userId);
    const candidates = this.deps.registry.candidates(settings.aiProvider);
    if (!candidates.length) {
      throw new AppError(
        503,
        'AI_NOT_CONFIGURED',
        'Assistente não configurado',
        'Nenhum provedor de IA está configurado no servidor. Veja docs/ai-providers.md.',
      );
    }

    const preSteps: TraceStep[] = [];
    const usable = await this.usableCandidates(candidates, preSteps);
    if (!usable.length) throw this.unavailableError(preSteps);

    const now = this.deps.clock.now();
    const content = stripDelimiter(rawContent).trim() || rawContent.trim();
    let candidate = usable[0]!;
    const run = await this.deps.repo.createRun({
      userId,
      conversationId,
      provider: candidate.id,
      model: candidate.provider.model,
    });
    const steps: TraceStep[] = [...preSteps];
    const trace = (step: TraceStep) => steps.push(step);

    const built = await this.context.build({
      conversation,
      userId,
      now,
      timeZone: settings.timezone,
      profile: candidate.provider.smallModel ? 'compact' : 'standard',
    });
    const [userMessage] = await this.deps.repo.addMessages(conversationId, [
      { role: 'USER', content, metadata: { runId: run.id } },
    ]);
    if (conversation.title === DEFAULT_CONVERSATION_TITLE) {
      await this.deps.repo.updateConversation(userId, conversationId, {
        title: truncate(content.replace(/\s+/g, ' '), 60),
      });
    }

    const signal = AbortSignal.any([clientSignal, AbortSignal.timeout(RUN_DEADLINE_MS)]);
    const caller = new ProviderCaller(
      { repo: this.deps.repo, breaker: this.deps.breaker, sleep: this.deps.sleep ?? realSleep },
      { userId, runId: run.id, conversationId },
    );

    let executor!: TurnExecutor;
    let result: Awaited<ReturnType<Orchestrator['run']>> | null = null;
    let failure: LlmProviderError | null = null;
    let fallbackUsed = false;

    try {
      for (let i = 0; ; i++) {
        executor = new TurnExecutor(this.deps.tools, this.deps.tasks, {
          userId,
          runId: run.id,
          conversationId,
          timeZone: settings.timezone,
          now,
          llm: (purpose, req) =>
            caller.call(candidate.provider, candidate.id, purpose, req, signal),
        });
        try {
          result = await this.orchestrator.run({
            userText: content,
            history: built.history,
            strategy: this.strategyFor(candidate.provider),
            system: built.system,
            llm: (purpose, req) =>
              caller.call(candidate.provider, candidate.id, purpose, req, signal),
            runner: executor,
            trace,
          });
          break;
        } catch (error) {
          if (!(error instanceof LlmProviderError) || signal.aborted) throw error;
          this.deps.registry.invalidate(candidate.id);
          const next = usable[i + 1];
          // Troca de provedor só antes de qualquer ferramenta rodar (ai-agents.md §3).
          if (next && !executor.touched) {
            trace({
              agent: 'ORCHESTRATOR',
              stepType: error.kind === 'rate_limited' ? 'QUOTA_EXCEEDED' : 'PROVIDER_FALLBACK',
              summary: `${error.message}; respondido pelo ${PROVIDER_LABEL[next.id]}`,
              status: 'FAILED',
              errorCode: `PROVIDER_${error.kind.toUpperCase()}`,
            });
            candidate = next;
            fallbackUsed = true;
            await this.deps.repo.updateRun(run.id, {
              provider: next.id,
              model: next.provider.model,
            });
            continue;
          }
          failure = error;
          break;
        }
      }
    } catch (error) {
      const aborted = clientSignal.aborted;
      trace({
        agent: 'ORCHESTRATOR',
        stepType: 'ERROR',
        summary: aborted
          ? 'Pedido cancelado pelo cliente'
          : signal.aborted
            ? 'Tempo total esgotado'
            : 'Erro interno',
        status: 'FAILED',
        errorCode: aborted ? 'CLIENT_ABORTED' : signal.aborted ? 'RUN_TIMEOUT' : 'INTERNAL',
      });
      await this.finishRun(
        run.id,
        userId,
        conversationId,
        steps,
        caller,
        'FAILED',
        aborted ? 'CLIENT_ABORTED' : signal.aborted ? 'RUN_TIMEOUT' : 'INTERNAL',
      );
      if (signal.aborted && !aborted) {
        throw new AppError(
          504,
          'AI_TIMEOUT',
          'O assistente demorou demais',
          'Tente um pedido mais simples.',
        );
      }
      throw error;
    }

    const provider = { id: candidate.id, model: candidate.provider.model, fallbackUsed };
    const toolMessages = this.toolMessages(result?.turn ?? []);

    let pending: PendingActionRecord | null = null;
    if (executor.pending) {
      pending = await this.deps.repo.createPendingAction({
        userId,
        conversationId,
        runId: run.id,
        toolName: executor.pending.tools.join(',').slice(0, 64),
        args: {
          version: 1,
          tools: executor.pending.tools,
          operations: executor.pending.operations,
          labels: executor.pending.labels,
        },
        preview: executor.pending.preview,
        expiresAt: new Date(this.deps.clock.now().getTime() + PENDING_TTL_MS),
      });
      trace({
        agent: 'ORCHESTRATOR',
        stepType: 'CONFIRMATION_REQUESTED',
        toolName: executor.pending.tools.join(','),
        summary: `Aguardando sua aprovação: ${executor.pending.preview.summary}`,
        status: 'PENDING_CONFIRMATION',
      });
    }

    let text: string;
    if (failure) {
      text = this.failureText(failure, candidate, executor);
      trace({
        agent: 'ORCHESTRATOR',
        stepType: failure.kind === 'rate_limited' ? 'QUOTA_EXCEEDED' : 'ERROR',
        summary: truncate(failure.message, 300),
        status: 'FAILED',
        errorCode: `PROVIDER_${failure.kind.toUpperCase()}`,
      });
    } else {
      text = result!.text;
      trace({
        agent: 'ORCHESTRATOR',
        stepType: 'RESPONSE',
        summary: `Resposta enviada · ${caller.stats.calls} ${caller.stats.calls === 1 ? 'chamada' : 'chamadas'} ao modelo · ${candidate.provider.model}${result!.fromModel ? '' : ' · texto de reserva'}`,
        status: 'SUCCESS',
      });
    }

    const stored = await this.deps.repo.addMessages(conversationId, [
      ...toolMessages,
      {
        role: 'ASSISTANT',
        content: text,
        metadata: {
          runId: run.id,
          actions: executor.actions,
          provider,
          refs: executor.refs.slice(0, 20),
          ...(pending && { pendingActionId: pending.id }),
        },
      },
    ]);
    const assistantMessage = stored.at(-1)!;

    await this.finishRun(
      run.id,
      userId,
      conversationId,
      steps,
      caller,
      failure ? 'FAILED' : pending ? 'AWAITING_CONFIRMATION' : 'COMPLETED',
      failure ? `PROVIDER_${failure.kind.toUpperCase()}` : null,
    );

    const [userDto, assistantDto] = await this.present([userMessage!, assistantMessage]);
    return {
      userMessage: userDto!,
      message: assistantDto!,
      actions: executor.actions,
      pendingAction: assistantDto!.pendingAction,
      runId: run.id,
      provider,
    };
  }

  // ---------- Auxiliares ----------

  private strategyFor(provider: LlmProvider): ToolStrategy {
    const configured = this.deps.config.toolStrategy;
    if (configured !== 'auto') return configured;
    return provider.smallModel ? 'routed' : 'all';
  }

  /** Filtra os candidatos que podem responder agora e registra por que os outros não. */
  private async usableCandidates(
    candidates: Candidate[],
    trace: TraceStep[],
  ): Promise<Candidate[]> {
    const usable: Candidate[] = [];
    for (const candidate of candidates) {
      const label = PROVIDER_LABEL[candidate.id];
      if (this.deps.registry.isOpen(candidate.id)) {
        trace.push(
          this.skipStep(
            'PROVIDER_FALLBACK',
            `${label} com falhas seguidas; ignorado por 1 minuto`,
            'CIRCUIT_OPEN',
          ),
        );
        continue;
      }
      const caps = await this.deps.registry.capabilities(candidate.id);
      if (!caps.online || !caps.supportsTools) {
        trace.push(
          this.skipStep(
            'PROVIDER_FALLBACK',
            `${label} indisponível: ${caps.reason ?? 'sem suporte a ferramentas'}`,
            'PROVIDER_UNAVAILABLE',
          ),
        );
        continue;
      }
      const small = candidate.provider.smallModel;
      const quota = await this.deps.quota.check(candidate.id, {
        calls: small ? 3 : 2,
        tokens: small ? 6_000 : 8_000,
      });
      if (!quota.ok) {
        const step = this.skipStep(
          'QUOTA_EXCEEDED',
          `Cota local do ${label} atingida (${quota.reason.toUpperCase()})`,
          'QUOTA_EXCEEDED',
        );
        step.outputData = { resetAt: quota.resetAt.toISOString() };
        trace.push(step);
        continue;
      }
      usable.push(candidate);
    }
    return usable;
  }

  private skipStep(
    stepType: 'PROVIDER_FALLBACK' | 'QUOTA_EXCEEDED',
    summary: string,
    errorCode: string,
  ): TraceStep {
    return { agent: 'ORCHESTRATOR', stepType, summary, status: 'FAILED', errorCode };
  }

  private unavailableError(steps: TraceStep[]): AppError {
    const quota = steps.find((s) => s.stepType === 'QUOTA_EXCEEDED');
    if (quota) {
      const resetAt = (quota.outputData as { resetAt?: string } | undefined)?.resetAt;
      const when = resetAt
        ? ` Tente de novo depois de ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(resetAt))} (UTC).`
        : '';
      return new AppError(
        429,
        'AI_QUOTA_EXCEEDED',
        'Cota do assistente esgotada',
        `${quota.summary}.${when}`,
      );
    }
    return new AppError(
      503,
      'AI_UNAVAILABLE',
      'Assistente indisponível',
      steps.map((s) => s.summary).join(' · ') || 'Nenhum provedor de IA disponível agora.',
    );
  }

  private failureText(
    error: LlmProviderError,
    candidate: Candidate,
    executor: TurnExecutor,
  ): string {
    const label = PROVIDER_LABEL[candidate.id];
    const base =
      error.kind === 'rate_limited'
        ? `A cota gratuita do ${label} acabou por agora. Tente de novo mais tarde.`
        : error.kind === 'timeout'
          ? `O ${label} demorou demais para responder. Tente um pedido mais curto ou um modelo menor.`
          : error.kind === 'auth'
            ? `A chave do ${label} foi recusada. Confira a configuração do servidor.`
            : error.kind === 'bad_request'
              ? `O ${label} recusou o pedido. Tente reformular.`
              : `Não consegui falar com o ${label}.${candidate.id === 'OLLAMA' ? ' Confira se o Ollama está rodando.' : ''}`;
    const done = executor.actions.map((a) => a.label);
    return done.length ? `${base}\n\nAntes da falha, fiz: ${done.join(', ')}.` : base;
  }

  private toolMessages(turn: Awaited<ReturnType<Orchestrator['run']>>['turn']): NewMessage[] {
    const args = new Map<string, unknown>();
    const out: NewMessage[] = [];
    for (const message of turn) {
      if (message.role === 'assistant')
        for (const call of message.toolCalls ?? []) args.set(call.id, call.args);
      if (message.role === 'tool') {
        out.push({
          role: 'TOOL',
          content: truncate(message.content, 4000),
          toolName: message.name.slice(0, 64),
          toolCallId: message.toolCallId.slice(0, 100),
          toolArgs: args.get(message.toolCallId) ?? null,
        });
      }
    }
    return out;
  }

  private async finishRun(
    runId: string,
    userId: string,
    conversationId: string,
    steps: TraceStep[],
    caller: ProviderCaller,
    status: 'COMPLETED' | 'AWAITING_CONFIRMATION' | 'FAILED',
    errorCode: string | null,
  ): Promise<void> {
    for (const [stepIndex, step] of steps.entries()) {
      await this.deps.repo.addStep({
        userId,
        runId,
        conversationId,
        stepIndex,
        agent: step.agent,
        stepType: step.stepType,
        toolName: step.toolName,
        summary: step.summary,
        inputData: step.inputData,
        outputData: step.outputData,
        executionStatus: step.status,
        errorCode: step.errorCode,
        durationMs: step.durationMs,
        taskId: step.taskId,
      });
    }
    await this.deps.repo.updateRun(runId, {
      status,
      errorCode,
      llmCalls: caller.stats.calls,
      inputTokens: caller.stats.inputTokens,
      outputTokens: caller.stats.outputTokens,
      finishedAt: this.deps.clock.now(),
    });
  }

  private async present(messages: MessageRecord[]): Promise<ChatMessage[]> {
    const ids = messages.map((m) => m.metadata?.pendingActionId).filter((id): id is string => !!id);
    const pending = new Map((await this.deps.repo.findPendingActions(ids)).map((p) => [p.id, p]));
    const now = this.deps.clock.now();
    return messages.map((m) => toChatMessage(m, pending, now));
  }

  private async requireConversation(userId: string, id: string) {
    const conversation = await this.deps.repo.findConversation(userId, id);
    if (!conversation) throw new NotFoundError('Conversa');
    return conversation;
  }

  /** Retenção do trace, do uso de LLM e das ações pendentes (database.md §6). */
  purgeHistory(days: number) {
    return this.deps.repo.purgeBefore(new Date(this.deps.clock.now().getTime() - days * DAY_MS));
  }

  private dayAgo(): Date {
    return new Date(this.deps.clock.now().getTime() - DAY_MS);
  }
}
