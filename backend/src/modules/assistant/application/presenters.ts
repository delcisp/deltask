import type {
  AgentRun,
  AgentStep,
  ChatMessage,
  Conversation,
  PendingAction,
  PendingActionStatus,
} from '@deltask/shared';
import type {
  ConversationRecord,
  MessageRecord,
  PendingActionRecord,
  RunRecord,
  StepRecord,
} from './AssistantRepository.js';

export function toConversationDto(c: ConversationRecord): Conversation {
  return {
    id: c.id,
    title: c.title,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

/** Uma ação PENDING vencida aparece como EXPIRED mesmo antes de alguém gravar isso. */
export function effectiveStatus(p: PendingActionRecord, now: Date): PendingActionStatus {
  return p.status === 'PENDING' && p.expiresAt <= now ? 'EXPIRED' : p.status;
}

export function toPendingDto(p: PendingActionRecord, now: Date): PendingAction {
  const args = p.args as { tools?: string[] } | null;
  return {
    id: p.id,
    status: effectiveStatus(p, now),
    tools: args?.tools ?? p.toolName.split(','),
    expiresAt: p.expiresAt.toISOString(),
    preview: p.preview,
  };
}

export function toChatMessage(
  m: MessageRecord,
  pending: Map<string, PendingActionRecord>,
  now: Date,
): ChatMessage {
  const meta = m.metadata ?? {};
  const action = meta.pendingActionId ? pending.get(meta.pendingActionId) : undefined;
  return {
    id: m.id,
    role: m.role === 'USER' ? 'USER' : 'ASSISTANT',
    content: m.content,
    createdAt: m.createdAt.toISOString(),
    actions: (meta.actions ?? []) as ChatMessage['actions'],
    runId: meta.runId ?? null,
    pendingAction: action ? toPendingDto(action, now) : null,
    provider: m.role === 'ASSISTANT' ? (meta.provider ?? null) : null,
  };
}

export function toRunDto(run: RunRecord & { firstUserMessage?: string | null }): AgentRun {
  return {
    id: run.id,
    conversationId: run.conversationId,
    status: run.status,
    provider: run.provider,
    model: run.model,
    llmCalls: run.llmCalls,
    inputTokens: run.inputTokens,
    outputTokens: run.outputTokens,
    errorCode: run.errorCode,
    firstUserMessage: run.firstUserMessage ?? null,
    startedAt: run.startedAt.toISOString(),
    finishedAt: run.finishedAt?.toISOString() ?? null,
  };
}

export function toStepDto(step: StepRecord): AgentStep {
  return {
    id: step.id,
    stepIndex: step.stepIndex,
    agent: step.agent,
    stepType: step.stepType,
    toolName: step.toolName,
    status: step.executionStatus,
    summary: step.summary,
    errorCode: step.errorCode,
    durationMs: step.durationMs,
    createdAt: step.createdAt.toISOString(),
  };
}
