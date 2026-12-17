import type { TaskAction, TaskPriority, TaskStatus } from '@deltask/shared';

export const STATUS_LABEL: Record<TaskStatus, string> = {
  PENDING: 'Pendente',
  IN_PROGRESS: 'Em andamento',
  COMPLETED: 'Concluída',
  CANCELLED: 'Cancelada',
};

export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  LOW: 'Baixa',
  MEDIUM: 'Média',
  HIGH: 'Alta',
  URGENT: 'Urgente',
};

export const ACTION_LABEL: Record<TaskAction, string> = {
  CREATED: 'Criou',
  UPDATED: 'Editou',
  STATUS_CHANGED: 'Mudou o status',
  COMPLETED: 'Concluiu',
  REOPENED: 'Reabriu',
  DELETED: 'Excluiu',
  RESTORED: 'Restaurou',
};

export const FIELD_LABEL: Record<string, string> = {
  title: 'Título',
  description: 'Descrição',
  priority: 'Prioridade',
  status: 'Status',
  dueDate: 'Vencimento',
};

/** Valor de um campo do histórico em texto legível. */
export function describeValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (field === 'status') return STATUS_LABEL[value as TaskStatus] ?? String(value);
  if (field === 'priority') return PRIORITY_LABEL[value as TaskPriority] ?? String(value);
  return String(value);
}
