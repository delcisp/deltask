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
