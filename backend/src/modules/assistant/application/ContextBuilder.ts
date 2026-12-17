import { dateInTimeZone } from '../../../shared/time.js';
import { dayTable, WEEKDAYS_PT, weekday } from '../domain/DateResolver.js';
import { stripDelimiter, truncate, wrapData } from '../domain/sanitize.js';
import type {
  AssistantRepository,
  ConversationRecord,
  MessageRecord,
} from './AssistantRepository.js';
import type { LlmMessage } from './ports/LlmProvider.js';
import { buildSystemPrompt } from './prompts/orchestrator.v1.js';
import type { Specialist } from './tools/types.js';

/** Perfis de contexto (ai-providers.md §4), em caracteres (≈ tokens × 4). */
export const CONTEXT_PROFILES = {
  standard: { historyChars: 24_000, maxMessages: 30 },
  compact: { historyChars: 10_000, maxMessages: 12 },
} as const;
export type ContextProfile = keyof typeof CONTEXT_PROFILES;

const SUMMARY_MAX = 1_500;
const MEMORY_CONVERSATIONS = 3;

export type BuiltContext = {
  history: LlmMessage[];
  system(specialists: Specialist[]): string;
};

/**
 * Monta o contexto de cada mensagem (ai-agents.md §5): system prompt com data e tabela de dias,
 * resumo da conversa, últimas mensagens dentro do orçamento e títulos das conversas recentes.
 * As mensagens antigas viram um resumo extrativo, sem gastar chamadas ao modelo.
 */
export class ContextBuilder {
  constructor(private readonly repo: AssistantRepository) {}

  async build(options: {
    conversation: ConversationRecord;
    userId: string;
    now: Date;
    timeZone: string;
    profile: ContextProfile;
  }): Promise<BuiltContext> {
    const { conversation, now, timeZone } = options;
    const profile = CONTEXT_PROFILES[options.profile];
    const recent = await this.repo.listVisibleMessages(conversation.id, {
      limit: profile.maxMessages + 20,
      after: conversation.summarizedUntil ?? undefined,
    });

    const kept: MessageRecord[] = [];
    let used = 0;
    for (const message of recent) {
      const size = message.content.length + 200;
      if (kept.length >= profile.maxMessages || used + size > profile.historyChars) break;
      kept.push(message);
      used += size;
    }
    const dropped = recent.slice(kept.length);
    let summary = conversation.summary;
    if (dropped.length) {
      summary = extractiveSummary(summary, [...dropped].reverse());
      await this.repo.updateConversation(options.userId, conversation.id, {
        summary,
        summarizedUntil: dropped[0]!.createdAt,
      });
    }

    const memory = await this.repo.recentConversations(
      options.userId,
      conversation.id,
      MEMORY_CONVERSATIONS,
    );
    const history = kept.reverse().map(toLlmMessage);
    const today = dateInTimeZone(now, timeZone);
    const time = new Intl.DateTimeFormat('pt-BR', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
    }).format(now);
    const days = dayTable(now, timeZone);

    return {
      history,
      system: (specialists) =>
        buildSystemPrompt({
          now: { weekday: WEEKDAYS_PT[weekday(today)]!, date: today, time, timeZone },
          days,
          specialists,
          conversationSummary: summary ? stripDelimiter(summary) : null,
          memory: memory.map((m) => ({
            title: stripDelimiter(m.title),
            summary: m.summary ? stripDelimiter(m.summary) : null,
          })),
        }),
    };
  }
}

function toLlmMessage(message: MessageRecord): LlmMessage {
  if (message.role === 'USER') return { role: 'user', content: stripDelimiter(message.content) };
  // As tarefas citadas na resposta seguem como dado, para "conclua essa" funcionar depois.
  const refs = message.metadata?.refs ?? [];
  const actions = message.metadata?.actions ?? [];
  const extra =
    refs.length || actions.length
      ? `\n${wrapData({
          tarefas_citadas: refs.slice(0, 10),
          acoes: actions.slice(0, 10).map((a) => ({ tipo: a.type, taskId: a.taskId })),
        })}`
      : '';
  return { role: 'assistant', content: `${message.content}${extra}` };
}

/** Resumo determinístico: pedidos do usuário e ações executadas (ai-agents.md §5). */
export function extractiveSummary(previous: string | null, messages: MessageRecord[]): string {
  const lines = previous ? previous.split('\n') : [];
  for (const message of messages) {
    if (message.role === 'USER')
      lines.push(`- Pediu: ${truncate(message.content.replace(/\s+/g, ' '), 100)}`);
    for (const action of message.metadata?.actions ?? []) {
      lines.push(`- Feito: ${action.type} ${truncate(action.label, 60)}`);
    }
  }
  let text = lines.join('\n');
  while (text.length > SUMMARY_MAX && lines.length > 1) {
    lines.shift();
    text = lines.join('\n');
  }
  return truncate(text, SUMMARY_MAX);
}
