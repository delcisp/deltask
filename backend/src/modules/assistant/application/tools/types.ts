import type { AssistantAction, PendingActionPreview, ToolName } from '@deltask/shared';
import type { z } from 'zod';
import type { TaskBatchOperation } from '../../../tasks/index.js';
import type { LlmRequest, LlmResponse } from '../ports/LlmProvider.js';

export type Specialist = 'task' | 'planning' | 'priority';
export type ToolRisk = 'READ' | 'WRITE' | 'DESTRUCTIVE' | 'BULK';

export type LlmPurpose = 'route' | 'orchestrate' | 'plan' | 'justify' | 'summarize';

/** Identidade e relógio do turno. O `userId` vem do JWT, nunca do modelo (RN-15). */
export type ToolContext = {
  userId: string;
  runId: string;
  conversationId: string;
  timeZone: string;
  now: Date;
  /** Chamada extra ao LLM (Planning Agent), contada nas cotas e no trace. */
  llm(purpose: LlmPurpose, req: LlmRequest): Promise<LlmResponse>;
};

export type ToolErrorCode =
  | 'UNKNOWN_TOOL'
  | 'VALIDATION'
  | 'AMBIGUOUS_DATE'
  | 'NOT_FOUND'
  | 'INVALID_STATUS_TRANSITION'
  | 'TASK_CHANGED'
  | 'DUPLICATE_CALL'
  | 'LIMIT_REACHED'
  | 'PLAN_FAILED'
  | 'INTERNAL';

export type ToolError = {
  ok: false;
  error: { code: ToolErrorCode; message: string; hint?: string; retryable: boolean };
};

/** Tarefa citada no turno: vai para o contexto das próximas mensagens (só id e título). */
export type TaskRef = { id: string; title: string };

export type ToolDone = {
  ok: true;
  status: 'DONE';
  /** O que o modelo recebe (sempre dentro do delimitador de dados). */
  data: unknown;
  /** Resumo em template para o trace. */
  summary: string;
  actions?: AssistantAction[];
  refs?: TaskRef[];
};

export type ToolNeedsConfirmation = {
  ok: true;
  status: 'NEEDS_CONFIRMATION';
  data: unknown;
  summary: string;
  refs?: TaskRef[];
};

export type ToolOutcome = ToolDone | ToolNeedsConfirmation | ToolError;

/** Escrita preparada: validada e com prévia, mas ainda não executada. */
export type PreparedWrite = {
  kind: 'prepared';
  operations: TaskBatchOperation[];
  preview: PendingActionPreview;
  /** Rótulos dos chips, na ordem das operações. */
  labels: string[];
  /** Dados extras para o modelo (ex.: a proposta de reorganização). */
  data?: unknown;
  refs?: TaskRef[];
};

export type ToolDefinition<S extends z.ZodType = z.ZodType> = {
  name: ToolName;
  specialist: Specialist;
  /** Curta e com um exemplo: modelos pequenos seguem melhor. */
  description: string;
  argsSchema: S;
  risk: ToolRisk;
  /** Leituras executam direto. */
  run?(args: z.output<S>, ctx: ToolContext): Promise<ToolOutcome>;
  /** Escritas só preparam; o executor decide entre executar e pedir confirmação. */
  prepare?(args: z.output<S>, ctx: ToolContext): Promise<PreparedWrite | ToolOutcome>;
};

export function toolError(
  code: ToolErrorCode,
  message: string,
  hint?: string,
  retryable = code === 'VALIDATION' || code === 'AMBIGUOUS_DATE',
): ToolError {
  return { ok: false, error: { code, message, ...(hint && { hint }), retryable } };
}

export function actionFor(operation: TaskBatchOperation): AssistantAction['type'] {
  switch (operation.kind) {
    case 'create':
      return 'TASK_CREATED';
    case 'update':
      return operation.input.status === 'COMPLETED' ? 'TASK_COMPLETED' : 'TASK_UPDATED';
    case 'complete':
      return 'TASK_COMPLETED';
    case 'delete':
      return 'TASK_DELETED';
  }
}
