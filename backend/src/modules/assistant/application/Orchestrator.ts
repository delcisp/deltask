import type { AgentName, ExecutionStatus, StepType, ToolName } from '@deltask/shared';
import { truncate, wrapData } from '../domain/sanitize.js';
import { routeIntent, type Route } from './IntentRouter.js';
import type { LlmMessage, LlmRequest, LlmResponse } from './ports/LlmProvider.js';
import { SPECIALIST_TOOLS, type ToolRegistry } from './tools/ToolRegistry.js';
import type { LlmPurpose, Specialist } from './tools/types.js';
import type { ExecutionRecord, ToolRunner } from './TurnExecutor.js';

export const MAX_ITERATIONS = 5;
export const ORCHESTRATOR_MAX_TOKENS = 600;

export type TraceStep = {
  agent: AgentName;
  stepType: StepType;
  toolName?: string;
  summary: string;
  status: ExecutionStatus;
  errorCode?: string;
  durationMs?: number;
  inputData?: unknown;
  outputData?: unknown;
  taskId?: string;
};

export type ToolStrategy = 'all' | 'routed';

export type OrchestratorInput = {
  userText: string;
  history: LlmMessage[];
  strategy: ToolStrategy;
  system(specialists: Specialist[]): string;
  llm(purpose: LlmPurpose, req: LlmRequest): Promise<LlmResponse>;
  runner: ToolRunner;
  trace(step: TraceStep): void;
};

export type OrchestratorResult = {
  text: string;
  /** Texto veio do modelo (false = template de reserva). */
  fromModel: boolean;
  records: ExecutionRecord[];
  routes: Route[];
  /** Mensagens do turno (assistente com chamadas + resultados), para persistir. */
  turn: LlmMessage[];
};

const AGENT: Record<Specialist, AgentName> = {
  task: 'TASK',
  priority: 'PRIORITY',
  planning: 'PLANNING',
};
const SPECIALIST_LABEL: Record<Specialist, string> = {
  task: 'Task Agent',
  priority: 'Priority Agent',
  planning: 'Planning Agent',
};
const ROUTE_LABEL: Record<Route, string> = {
  task: 'operação com tarefas',
  priority: 'priorização',
  planning: 'planejamento',
  chat: 'conversa',
};

/**
 * Loop do Deltask AI (ai-agents.md §3): o LLM escolhe ferramentas, o backend executa. Não
 * conhece banco nem provedor concreto, então serve à API e ao conjunto de avaliação.
 */
export class Orchestrator {
  constructor(private readonly registry: ToolRegistry) {}

  async run(input: OrchestratorInput): Promise<OrchestratorResult> {
    const { runner, trace } = input;
    const active = new Set<Specialist>();
    let routes: Route[] = [];

    if (input.strategy === 'routed') {
      const previous = input.history.at(-1);
      const routed = await routeIntent(input.userText, previous, (req) => input.llm('route', req));
      routes = routed.routes;
      trace({
        agent: 'ORCHESTRATOR',
        stepType: 'INTENT',
        summary: `Pedido identificado como ${routes.map((r) => ROUTE_LABEL[r]).join(' e ')}${routed.source === 'keywords' ? ' (por palavras-chave)' : ''}`,
        status: 'SUCCESS',
        outputData: { routes, source: routed.source },
      });
      for (const route of routes) if (route !== 'chat') this.delegate(route, active, trace);
    } else {
      for (const s of Object.keys(SPECIALIST_TOOLS) as Specialist[]) active.add(s);
    }

    const messages: LlmMessage[] = [...input.history, { role: 'user', content: input.userText }];
    const turnStart = messages.length;
    const records: ExecutionRecord[] = [];
    const introduced = new Set<Specialist>(input.strategy === 'routed' ? active : []);
    let text: string | null = null;

    for (let iteration = 0; iteration <= MAX_ITERATIONS; iteration++) {
      const allowed = this.allowed(active);
      const last = iteration === MAX_ITERATIONS;
      const res = await input.llm('orchestrate', {
        system: input.system([...active]),
        messages,
        tools: allowed.size ? this.registry.specs(allowed) : undefined,
        // Na última volta, só texto: o modelo resume com o que já tem.
        toolChoice: last || !allowed.size ? 'none' : 'auto',
        maxOutputTokens: ORCHESTRATOR_MAX_TOKENS,
        temperature: 0.2,
      });
      if (!res.toolCalls.length || last) {
        text = res.text;
        break;
      }
      messages.push({
        role: 'assistant',
        content: res.text,
        toolCalls: res.toolCalls,
        providerItems: res.providerItems,
      });
      for (const call of res.toolCalls) {
        const record = await runner.execute(call, allowed);
        records.push(record);
        this.traceRecord(record, introduced, trace);
        if (record.expand && !active.has(record.expand)) {
          this.delegate(record.expand, active, trace);
          introduced.add(record.expand);
        }
        messages.push({
          role: 'tool',
          toolCallId: call.id,
          name: call.name,
          content: wrapData(
            record.outcome.ok ? { ok: true, ...(record.outcome.data as object) } : record.outcome,
          ),
        });
      }
    }

    const fromModel = Boolean(text?.trim());
    return {
      text: fromModel ? text!.trim() : fallbackText(records, runner),
      fromModel,
      records,
      routes,
      turn: messages.slice(turnStart),
    };
  }

  private allowed(active: Set<Specialist>): Set<ToolName> {
    const names = new Set<ToolName>();
    for (const s of active) for (const name of SPECIALIST_TOOLS[s]) names.add(name);
    return names;
  }

  private delegate(specialist: Specialist, active: Set<Specialist>, trace: (s: TraceStep) => void) {
    if (active.has(specialist)) return;
    active.add(specialist);
    trace({
      agent: 'ORCHESTRATOR',
      stepType: 'DELEGATION',
      summary: `Delegado ao ${SPECIALIST_LABEL[specialist]}`,
      status: 'SUCCESS',
    });
  }

  private traceRecord(
    record: ExecutionRecord,
    introduced: Set<Specialist>,
    trace: (s: TraceStep) => void,
  ) {
    const specialist = record.specialist;
    // Com todas as ferramentas, a intenção é a do especialista dono da primeira ferramenta.
    if (specialist && !introduced.has(specialist) && !record.expand) {
      introduced.add(specialist);
      trace({
        agent: 'ORCHESTRATOR',
        stepType: introduced.size === 1 ? 'INTENT' : 'DELEGATION',
        summary:
          introduced.size === 1
            ? `Pedido identificado como ${ROUTE_LABEL[specialist]} · delegado ao ${SPECIALIST_LABEL[specialist]}`
            : `Delegado ao ${SPECIALIST_LABEL[specialist]}`,
        status: 'SUCCESS',
      });
    }
    const agent: AgentName = specialist ? AGENT[specialist] : 'ORCHESTRATOR';
    const outcome = record.outcome;
    const input = safeArgs(record.call.args);
    if (record.validationFailed && !outcome.ok) {
      trace({
        agent,
        stepType: 'VALIDATION_ERROR',
        toolName: record.toolName,
        summary: truncate(
          `Argumentos inválidos em ${record.toolName}: ${outcome.error.hint ?? outcome.error.message}`,
          300,
        ),
        status: 'FAILED',
        errorCode: outcome.error.code,
        durationMs: record.durationMs,
        inputData: input,
      });
      return;
    }
    const status: ExecutionStatus = !outcome.ok
      ? 'FAILED'
      : outcome.status === 'NEEDS_CONFIRMATION'
        ? 'PENDING_CONFIRMATION'
        : 'SUCCESS';
    const detail = outcome.ok ? outcome.summary : outcome.error.message;
    trace({
      agent,
      stepType: 'TOOL_CALL',
      toolName: record.toolName,
      summary: truncate(
        `${record.toolName} · ${detail}${record.duplicate ? ' (repetida, resultado reaproveitado)' : ''}`,
        300,
      ),
      status,
      errorCode: outcome.ok ? undefined : outcome.error.code,
      durationMs: record.durationMs,
      inputData: input,
      outputData: outcome.ok
        ? { summary: outcome.summary, taskIds: (outcome.refs ?? []).slice(0, 20).map((r) => r.id) }
        : { code: outcome.error.code },
      taskId: outcome.ok && outcome.refs?.length === 1 ? outcome.refs[0]!.id : undefined,
    });
  }
}

/** Argumentos para o trace: só tipos simples e texto truncado (database.md, AgentLog). */
function safeArgs(args: unknown): unknown {
  if (typeof args !== 'object' || args === null) return null;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args).slice(0, 12)) {
    if (typeof value === 'string') out[key] = truncate(value, 200);
    else if (typeof value === 'number' || typeof value === 'boolean') out[key] = value;
    else if (Array.isArray(value))
      out[key] = value.slice(0, 20).map((v) => (typeof v === 'string' ? truncate(v, 60) : v));
  }
  return out;
}

/** Resposta em template quando o modelo não escreveu texto (RN-10: só fatos dos resultados). */
function fallbackText(records: ExecutionRecord[], runner: ToolRunner): string {
  if (runner.pending)
    return `Preparei a ação: **${runner.pending.preview.summary}**. Confirme no cartão abaixo para eu executar.`;
  if (runner.actions.length) {
    return `Pronto: ${runner.actions.map((a) => a.label).join(', ')}.`;
  }
  if (records.some((r) => !r.outcome.ok))
    return 'Não consegui concluir o pedido. Pode dar mais detalhes?';
  return 'Não entendi bem o pedido. Pode reformular?';
}
