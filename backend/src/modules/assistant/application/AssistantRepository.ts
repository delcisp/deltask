import type {
  AgentName,
  AiProviderId,
  ExecutionStatus,
  PendingActionPreview,
  PendingActionStatus,
  RunStatus,
  StepType,
} from '@deltask/shared';

export type ConversationRecord = {
  id: string;
  userId: string;
  title: string;
  summary: string | null;
  summarizedUntil: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type MessageRole = 'USER' | 'ASSISTANT' | 'TOOL';

/** Metadados de uma mensagem do assistente (ações, cartão, provedor e tarefas citadas). */
export type MessageMetadata = {
  runId?: string;
  actions?: { type: string; taskId: string; label: string }[];
  pendingActionId?: string;
  provider?: { id: AiProviderId; model: string; fallbackUsed: boolean };
  refs?: { id: string; title: string }[];
  /** Mensagem gerada por template (confirmação), não pelo modelo. */
  template?: boolean;
};

export type MessageRecord = {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  toolName: string | null;
  toolCallId: string | null;
  metadata: MessageMetadata | null;
  createdAt: Date;
};

export type NewMessage = {
  role: MessageRole;
  content: string;
  toolName?: string;
  toolCallId?: string;
  toolArgs?: unknown;
  metadata?: MessageMetadata;
};

export type RunRecord = {
  id: string;
  userId: string;
  conversationId: string | null;
  provider: AiProviderId;
  model: string;
  status: RunStatus;
  llmCalls: number;
  inputTokens: number;
  outputTokens: number;
  errorCode: string | null;
  startedAt: Date;
  finishedAt: Date | null;
};

export type StepRecord = {
  id: string;
  stepIndex: number;
  agent: AgentName;
  stepType: StepType;
  toolName: string | null;
  summary: string;
  executionStatus: ExecutionStatus;
  errorCode: string | null;
  durationMs: number | null;
  createdAt: Date;
};

export type NewStep = {
  userId: string;
  runId: string | null;
  conversationId: string | null;
  taskId?: string | null;
  stepIndex: number;
  agent: AgentName;
  stepType: StepType;
  toolName?: string | null;
  summary: string;
  inputData?: unknown;
  outputData?: unknown;
  executionStatus: ExecutionStatus;
  errorCode?: string | null;
  durationMs?: number | null;
};

export type PendingActionRecord = {
  id: string;
  userId: string;
  conversationId: string;
  runId: string | null;
  toolName: string;
  args: unknown;
  preview: PendingActionPreview;
  status: PendingActionStatus;
  expiresAt: Date;
  resolvedAt: Date | null;
  createdAt: Date;
};

export type UsageRow = {
  userId: string;
  runId: string | null;
  conversationId: string | null;
  provider: AiProviderId;
  model: string;
  purpose: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  status: 'ok' | 'rate_limited' | 'error' | 'timeout';
};

export type RunFilter = { status?: RunStatus; from?: Date; to?: Date };

export interface AssistantRepository {
  // Conversas
  createConversation(userId: string, title?: string): Promise<ConversationRecord>;
  findConversation(userId: string, id: string): Promise<ConversationRecord | null>;
  listConversations(
    userId: string,
    filter: { q?: string },
    page: { skip: number; take: number },
  ): Promise<{ items: ConversationRecord[]; total: number }>;
  updateConversation(
    userId: string,
    id: string,
    data: Partial<Pick<ConversationRecord, 'title' | 'summary' | 'summarizedUntil'>>,
  ): Promise<ConversationRecord | null>;
  deleteConversation(userId: string, id: string): Promise<boolean>;
  /** Títulos e resumos das conversas mais recentes (memória leve entre conversas). */
  recentConversations(
    userId: string,
    excludeId: string,
    limit: number,
  ): Promise<ConversationRecord[]>;

  // Mensagens
  addMessages(conversationId: string, messages: NewMessage[]): Promise<MessageRecord[]>;
  /** USER e ASSISTANT com texto, da mais nova para a mais antiga. */
  listVisibleMessages(
    conversationId: string,
    options: { before?: string; limit: number; after?: Date },
  ): Promise<MessageRecord[]>;
  countUserMessagesSince(userId: string, since: Date): Promise<number>;

  // Execuções e trace
  createRun(data: {
    userId: string;
    conversationId: string;
    provider: AiProviderId;
    model: string;
  }): Promise<RunRecord>;
  updateRun(
    id: string,
    data: Partial<
      Pick<
        RunRecord,
        | 'status'
        | 'llmCalls'
        | 'inputTokens'
        | 'outputTokens'
        | 'errorCode'
        | 'finishedAt'
        | 'provider'
        | 'model'
      >
    >,
  ): Promise<void>;
  findRun(
    userId: string,
    id: string,
  ): Promise<(RunRecord & { firstUserMessage: string | null }) | null>;
  listRuns(
    userId: string,
    filter: RunFilter,
    page: { skip: number; take: number },
  ): Promise<{ items: (RunRecord & { firstUserMessage: string | null })[]; total: number }>;
  runSteps(runId: string): Promise<StepRecord[]>;
  addStep(step: NewStep): Promise<void>;
  nextStepIndex(runId: string): Promise<number>;

  // Confirmações
  /** Cria a ação e expira as anteriores ainda pendentes na mesma conversa. */
  createPendingAction(data: {
    userId: string;
    conversationId: string;
    runId: string;
    toolName: string;
    args: unknown;
    preview: PendingActionPreview;
    expiresAt: Date;
  }): Promise<PendingActionRecord>;
  findPendingAction(userId: string, id: string): Promise<PendingActionRecord | null>;
  findPendingActions(ids: string[]): Promise<PendingActionRecord[]>;
  /**
   * Atualização condicional (database.md §6): só muda se ainda estiver PENDING, for do usuário
   * e, quando `notExpiredAt` vier, não tiver expirado. Devolve se mudou.
   */
  transitionPendingAction(
    userId: string,
    id: string,
    to: PendingActionStatus,
    now: Date,
    options: { from: PendingActionStatus; notExpiredAt?: Date },
  ): Promise<boolean>;

  // Uso e cotas
  recordUsage(row: UsageRow): Promise<void>;
  providerUsageSince(
    provider: AiProviderId,
    since: Date,
  ): Promise<{ requests: number; tokens: number }>;
  /**
   * Retenção (database.md §6): apaga execuções (com os passos), uso de LLM e ações pendentes
   * criadas antes de `before`. As conversas e mensagens ficam até o usuário excluir.
   */
  purgeBefore(
    before: Date,
  ): Promise<{ runs: number; steps: number; usage: number; pending: number }>;
}
