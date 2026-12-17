import type { TaskStatus } from '@deltask/shared';
import { ConflictError } from '../../../shared/errors/AppError.js';

const LABEL: Record<TaskStatus, string> = {
  PENDING: 'pendente',
  IN_PROGRESS: 'em andamento',
  COMPLETED: 'concluída',
  CANCELLED: 'cancelada',
};

export class InvalidStatusTransitionError extends ConflictError {
  constructor(
    readonly from: TaskStatus,
    readonly to: TaskStatus,
  ) {
    super(
      'INVALID_STATUS_TRANSITION',
      `Uma tarefa ${LABEL[from]} não pode passar para ${LABEL[to]}`,
    );
  }
}

export class IdempotencyKeyReusedError extends ConflictError {
  constructor() {
    super('IDEMPOTENCY_KEY_REUSED', 'Esta Idempotency-Key já criou uma tarefa que foi excluída');
  }
}

/** A tarefa mudou desde a prévia mostrada ao usuário (confirmação do assistente). */
export class TaskChangedError extends ConflictError {
  constructor() {
    super(
      'TASK_CHANGED',
      'Uma das tarefas foi alterada depois da prévia. Peça de novo ao assistente.',
    );
  }
}
