import type { Task, TaskAction, TaskPriority, TaskStatus } from '@deltask/shared';
import { allDayToInstant, dateInTimeZone, utcDate } from '../../../shared/time.js';
import { InvalidStatusTransitionError } from './errors.js';

export type TaskRecord = {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: Date | null;
  dueHasTime: boolean;
  position: number;
  idempotencyKey: string | null;
  completedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export const OPEN_STATUSES: readonly TaskStatus[] = ['PENDING', 'IN_PROGRESS'];

/** Espaço entre posições no Kanban, para inserir entre dois cartões sem renumerar. */
export const POSITION_GAP = 1024;

/** Transições permitidas (requirements.md, RF-TASK). A mesma regra serve REST e agente. */
const ALLOWED: Record<TaskStatus, readonly TaskStatus[]> = {
  PENDING: ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'],
  IN_PROGRESS: ['PENDING', 'COMPLETED', 'CANCELLED'],
  COMPLETED: ['PENDING', 'IN_PROGRESS'],
  CANCELLED: ['PENDING'],
};

export function canTransition(from: TaskStatus, to: TaskStatus): boolean {
  return from === to || ALLOWED[from].includes(to);
}

/** Valida a transição e devolve os campos que mudam junto com o status. */
export function changeStatus(
  task: Pick<TaskRecord, 'status' | 'completedAt'>,
  to: TaskStatus,
  now: Date,
): { status: TaskStatus; completedAt: Date | null } {
  if (!canTransition(task.status, to)) throw new InvalidStatusTransitionError(task.status, to);
  if (task.status === to) return { status: to, completedAt: task.completedAt };
  return { status: to, completedAt: to === 'COMPLETED' ? now : null };
}

/** Ação registrada no histórico para uma mudança de status. */
export function statusAction(from: TaskStatus, to: TaskStatus): TaskAction {
  if (to === 'COMPLETED') return 'COMPLETED';
  if (from === 'COMPLETED') return 'REOPENED';
  return 'STATUS_CHANGED';
}

/** Converte o vencimento recebido na API para o formato gravado (ADR-008). */
export function parseDueDate(input: string | null): { dueDate: Date | null; dueHasTime: boolean } {
  if (input === null) return { dueDate: null, dueHasTime: false };
  if (input.length === 10) return { dueDate: allDayToInstant(input), dueHasTime: false };
  return { dueDate: new Date(input), dueHasTime: true };
}

/** Vencimento como a API devolve: `YYYY-MM-DD` (dia inteiro) ou ISO em UTC. */
export function formatDueDate(task: Pick<TaskRecord, 'dueDate' | 'dueHasTime'>): string | null {
  if (!task.dueDate) return null;
  return task.dueHasTime ? task.dueDate.toISOString() : utcDate(task.dueDate);
}

/**
 * RF-TASK-07: aberta, não excluída e vencida. Com hora, compara o instante; de dia inteiro,
 * fica atrasada a partir da meia-noite seguinte no fuso do usuário.
 */
export function isOverdue(
  task: Pick<TaskRecord, 'status' | 'dueDate' | 'dueHasTime' | 'deletedAt'>,
  now: Date,
  timeZone: string,
): boolean {
  if (!task.dueDate || task.deletedAt || !OPEN_STATUSES.includes(task.status)) return false;
  if (task.dueHasTime) return task.dueDate.getTime() < now.getTime();
  return utcDate(task.dueDate) < dateInTimeZone(now, timeZone);
}

/** Dia em que a tarefa aparece no calendário do usuário. */
export function calendarDay(
  task: Pick<TaskRecord, 'dueDate' | 'dueHasTime'>,
  timeZone: string,
): string | null {
  if (!task.dueDate) return null;
  return task.dueHasTime ? dateInTimeZone(task.dueDate, timeZone) : utcDate(task.dueDate);
}

export function toTaskDto(task: TaskRecord, now: Date, timeZone: string): Task {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    priority: task.priority,
    status: task.status,
    dueDate: formatDueDate(task),
    dueHasTime: task.dueHasTime,
    isOverdue: isOverdue(task, now, timeZone),
    position: task.position,
    completedAt: task.completedAt?.toISOString() ?? null,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}

/** Campos que o histórico acompanha, já no formato da API. */
export type TaskSnapshot = {
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string | null;
};

export function snapshot(task: TaskRecord): TaskSnapshot {
  return {
    title: task.title,
    description: task.description,
    priority: task.priority,
    status: task.status,
    dueDate: formatDueDate(task),
  };
}

/** Só os campos que mudaram, antes e depois. */
export function diff(
  before: TaskSnapshot,
  after: TaskSnapshot,
): { previousData: Partial<TaskSnapshot>; newData: Partial<TaskSnapshot> } | null {
  const previousData: Record<string, unknown> = {};
  const newData: Record<string, unknown> = {};
  for (const key of Object.keys(after) as (keyof TaskSnapshot)[]) {
    if (before[key] !== after[key]) {
      previousData[key] = before[key];
      newData[key] = after[key];
    }
  }
  if (Object.keys(newData).length === 0) return null;
  return {
    previousData: previousData as Partial<TaskSnapshot>,
    newData: newData as Partial<TaskSnapshot>,
  };
}
