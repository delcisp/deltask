import { z } from 'zod';
import {
  AgentName,
  AiProviderId,
  ExecutionStatus,
  PendingActionStatus,
  RunStatus,
  StepType,
} from '../enums.js';
import { isoDateSchema } from './task.js';

const dateTime = z.iso.datetime({ offset: true });

export const ASSISTANT_MESSAGE_MAX = 2000;
export const CONVERSATION_TITLE_MAX = 120;

// ---------- Provedores ----------

export const providerStatusSchema = z.object({
  id: z.enum(AiProviderId),
  model: z.string(),
  /** Configurado, online e com suporte a ferramentas. */
  available: z.boolean(),
  supportsTools: z.boolean().nullable(),
  isDefault: z.boolean(),
  isFallback: z.boolean(),
  /** Motivo de estar indisponível, em português. */
  reason: z.string().nullable(),
  privacyNote: z.string().nullable(),
  quotaToday: z.object({ used: z.number().int(), limit: z.number().int().nullable() }),
});
export type ProviderStatus = z.infer<typeof providerStatusSchema>;

export const providersResponseSchema = z.object({
  providers: z.array(providerStatusSchema),
  /** Provedor que responderia agora para este usuário (preferência → padrão do servidor). */
  active: z.enum(AiProviderId).nullable(),
  userMessagesToday: z.object({ used: z.number().int(), limit: z.number().int() }),
});
export type ProvidersResponse = z.infer<typeof providersResponseSchema>;

// ---------- Conversas e mensagens ----------

export const conversationSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  createdAt: dateTime,
  updatedAt: dateTime,
});
export type Conversation = z.infer<typeof conversationSchema>;

export const listConversationsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type ListConversationsQuery = z.output<typeof listConversationsQuerySchema>;

export const conversationPageSchema = z.object({
  items: z.array(conversationSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
});
export type ConversationPage = z.infer<typeof conversationPageSchema>;

const conversationTitleSchema = z.string().trim().min(1).max(CONVERSATION_TITLE_MAX);

export const createConversationInputSchema = z
  .object({ title: conversationTitleSchema.optional() })
  .strict();
export type CreateConversationInput = z.infer<typeof createConversationInputSchema>;

export const renameConversationInputSchema = z.object({ title: conversationTitleSchema }).strict();
export type RenameConversationInput = z.infer<typeof renameConversationInputSchema>;

export const AssistantActionType = [
  'TASK_CREATED',
  'TASK_UPDATED',
  'TASK_COMPLETED',
  'TASK_DELETED',
] as const;
export type AssistantActionType = (typeof AssistantActionType)[number];

/** Chip "Tarefa criada" com link (RF-AI-08). */
export const assistantActionSchema = z.object({
  type: z.enum(AssistantActionType),
  taskId: z.uuid(),
  label: z.string(),
});
export type AssistantAction = z.infer<typeof assistantActionSchema>;

export const pendingActionPreviewSchema = z.object({
  summary: z.string(),
  items: z.array(
    z.object({
      taskId: z.uuid().nullable(),
      title: z.string(),
      detail: z.string().nullable(),
    }),
  ),
  /** Avisos do servidor (ex.: o plano não cabe até o prazo). */
  warnings: z.array(z.string()),
});
export type PendingActionPreview = z.infer<typeof pendingActionPreviewSchema>;

export const pendingActionSchema = z.object({
  id: z.uuid(),
  status: z.enum(PendingActionStatus),
  /** Ferramentas agrupadas no cartão (ex.: ["deleteTask"]). */
  tools: z.array(z.string()),
  expiresAt: dateTime,
  preview: pendingActionPreviewSchema,
});
export type PendingAction = z.infer<typeof pendingActionSchema>;

export const providerUsedSchema = z.object({
  id: z.enum(AiProviderId),
  model: z.string(),
  fallbackUsed: z.boolean(),
});
export type ProviderUsed = z.infer<typeof providerUsedSchema>;

export const chatMessageSchema = z.object({
  id: z.uuid(),
  role: z.enum(['USER', 'ASSISTANT']),
  content: z.string(),
  createdAt: dateTime,
  actions: z.array(assistantActionSchema),
  runId: z.uuid().nullable(),
  pendingAction: pendingActionSchema.nullable(),
  provider: providerUsedSchema.nullable(),
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const listMessagesQuerySchema = z.object({
  /** Cursor: devolve mensagens anteriores a este id (paginação para trás). */
  before: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type ListMessagesQuery = z.output<typeof listMessagesQuerySchema>;

export const messagePageSchema = z.object({
  items: z.array(chatMessageSchema),
  hasMore: z.boolean(),
});
export type MessagePage = z.infer<typeof messagePageSchema>;

export const sendMessageInputSchema = z
  .object({ content: z.string().trim().min(1).max(ASSISTANT_MESSAGE_MAX) })
  .strict();
export type SendMessageInput = z.infer<typeof sendMessageInputSchema>;

export const sendMessageResponseSchema = z.object({
  userMessage: chatMessageSchema,
  message: chatMessageSchema,
  actions: z.array(assistantActionSchema),
  pendingAction: pendingActionSchema.nullable(),
  runId: z.uuid(),
  provider: providerUsedSchema,
});
export type SendMessageResponse = z.infer<typeof sendMessageResponseSchema>;

export const confirmPendingActionResponseSchema = z.object({
  message: chatMessageSchema,
  actions: z.array(assistantActionSchema),
  runId: z.uuid().nullable(),
});
export type ConfirmPendingActionResponse = z.infer<typeof confirmPendingActionResponseSchema>;

// ---------- Execuções e trace ----------

export const listRunsQuerySchema = z
  .object({
    status: z.enum(RunStatus).optional(),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(20),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    message: 'from deve ser anterior ou igual a to',
    path: ['to'],
  });
export type ListRunsQuery = z.output<typeof listRunsQuerySchema>;

export const agentRunSchema = z.object({
  id: z.uuid(),
  conversationId: z.uuid().nullable(),
  status: z.enum(RunStatus),
  provider: z.enum(AiProviderId),
  model: z.string(),
  llmCalls: z.number().int(),
  inputTokens: z.number().int(),
  outputTokens: z.number().int(),
  errorCode: z.string().nullable(),
  firstUserMessage: z.string().nullable(),
  startedAt: dateTime,
  finishedAt: dateTime.nullable(),
});
export type AgentRun = z.infer<typeof agentRunSchema>;

export const agentRunPageSchema = z.object({
  items: z.array(agentRunSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
});
export type AgentRunPage = z.infer<typeof agentRunPageSchema>;

export const agentStepSchema = z.object({
  id: z.uuid(),
  stepIndex: z.number().int(),
  agent: z.enum(AgentName),
  stepType: z.enum(StepType),
  toolName: z.string().nullable(),
  status: z.enum(ExecutionStatus),
  summary: z.string(),
  errorCode: z.string().nullable(),
  durationMs: z.number().int().nullable(),
  createdAt: dateTime,
});
export type AgentStep = z.infer<typeof agentStepSchema>;

export const agentRunDetailSchema = z.object({
  run: agentRunSchema,
  steps: z.array(agentStepSchema),
});
export type AgentRunDetail = z.infer<typeof agentRunDetailSchema>;
