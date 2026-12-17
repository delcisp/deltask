import type {
  CalendarQuery,
  CalendarResponse,
  ChangeSource,
  ChangeTaskStatusInput,
  CreateTaskData,
  ListTasksQuery,
  Task,
  TaskHistoryEntry,
  TaskPage,
  TaskStatus,
  UpdateTaskData,
} from '@deltask/shared';
import type { Clock } from '../../../shared/clock.js';
import { NotFoundError } from '../../../shared/errors/AppError.js';
import {
  addDays,
  dateInTimeZone,
  startOfDayInTimeZone,
  utcMidnight,
} from '../../../shared/time.js';
import {
  calendarDay,
  changeStatus,
  diff,
  parseDueDate,
  snapshot,
  statusAction,
  toTaskDto,
  type TaskRecord,
} from '../domain/Task.js';
import type {
  BatchStep,
  DueRange,
  MutationPlan,
  NewTaskData,
  TaskChange,
  TaskEventNotification,
  TaskListFilter,
  TaskRepository,
  TaskUpdateData,
} from './TaskRepository.js';

/** Devolve o fuso IANA do usuário (vem do módulo users, ligado no composition root). */
export type TimeZoneLookup = (userId: string) => Promise<string>;

/** Origem da alteração no histórico. O agente (Fase 4) passa `AGENT`. */
export type MutationOptions = { source?: ChangeSource };

export class TaskService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly clock: Clock,
    private readonly timeZoneOf: TimeZoneLookup,
  ) {}

  async create(
    userId: string,
    input: CreateTaskData,
    options: MutationOptions & { idempotencyKey?: string } = {},
  ): Promise<{ task: Task; created: boolean }> {
    const now = this.clock.now();
    const { task, created } = await this.tasks.create(userId, newTaskData(input, now), {
      source: options.source ?? 'USER',
      idempotencyKey: options.idempotencyKey,
      completedNotification: input.status === 'COMPLETED',
    });
    return { task: await this.present(userId, task), created };
  }

  async get(userId: string, id: string): Promise<Task> {
    const task = await this.tasks.findById(userId, id);
    if (!task) throw new NotFoundError('Tarefa');
    return this.present(userId, task);
  }

  async list(userId: string, query: ListTasksQuery): Promise<TaskPage> {
    const timeZone = await this.timeZoneOf(userId);
    const now = this.clock.now();
    const filter: TaskListFilter = {
      statuses: query.status,
      priorities: query.priority,
      search: query.q || undefined,
    };
    if (query.dueFrom || query.dueTo) {
      filter.due = dueRange(query.dueFrom, query.dueTo, timeZone);
    }
    if (query.overdue !== undefined) {
      filter.overdue = {
        value: query.overdue,
        now,
        allDayBefore: utcMidnight(dateInTimeZone(now, timeZone)),
      };
    }
    const { items, total } = await this.tasks.list(userId, filter, {
      sort: query.sort,
      page: query.page,
      pageSize: query.pageSize,
    });
    return {
      items: items.map((task) => toTaskDto(task, now, timeZone)),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async update(
    userId: string,
    id: string,
    input: UpdateTaskData,
    options: MutationOptions = {},
  ): Promise<Task> {
    return this.mutate(userId, id, updatePlan(input, this.clock.now(), options.source ?? 'USER'));
  }

  /** Kanban: muda a coluna e/ou a posição. Mover dentro da coluna não gera histórico. */
  async changeStatus(
    userId: string,
    id: string,
    input: ChangeTaskStatusInput,
    options: MutationOptions = {},
  ): Promise<Task> {
    const now = this.clock.now();
    return this.mutate(userId, id, async (task, ctx) =>
      planStatusChange(task, input.status, now, options.source ?? 'USER', {
        position:
          input.position ??
          (input.status === task.status ? undefined : await ctx.nextPosition(input.status)),
      }),
    );
  }

  /** Atalho idempotente: concluir uma tarefa já concluída não muda nada. */
  async complete(userId: string, id: string, options: MutationOptions = {}): Promise<Task> {
    return this.mutate(userId, id, completePlan(this.clock.now(), options.source ?? 'USER'));
  }

  /** Soft delete (RF-TASK-02): a tarefa some das consultas e o histórico registra a exclusão. */
  async delete(userId: string, id: string, options: MutationOptions = {}): Promise<void> {
    const deleted = await this.tasks.mutate(
      userId,
      id,
      deletePlan(this.clock.now(), options.source ?? 'USER'),
    );
    if (!deleted) throw new NotFoundError('Tarefa');
  }

  /**
   * Várias operações numa única transação: tudo ou nada (database.md §6). Usado pelas ações
   * confirmadas do assistente. Com `expectedUpdatedAt`, uma tarefa alterada desde a prévia
   * cancela o lote inteiro com 409.
   */
  async applyBatch(
    userId: string,
    operations: TaskBatchOperation[],
    options: MutationOptions = {},
  ): Promise<{ operation: TaskBatchOperation; task: Task }[]> {
    const now = this.clock.now();
    const source = options.source ?? 'USER';
    const steps: BatchStep[] = operations.map((op) => {
      if (op.kind === 'create') {
        return {
          kind: 'create',
          data: newTaskData(op.input, now),
          idempotencyKey: op.idempotencyKey,
          completedNotification: op.input.status === 'COMPLETED',
        };
      }
      const plan =
        op.kind === 'update'
          ? updatePlan(op.input, now, source)
          : op.kind === 'complete'
            ? completePlan(now, source)
            : deletePlan(now, source);
      return {
        kind: 'mutate',
        id: op.id,
        expectedUpdatedAt: op.expectedUpdatedAt ? new Date(op.expectedUpdatedAt) : undefined,
        plan,
      };
    });
    const records = await this.tasks.batch(userId, steps, { source });
    const timeZone = await this.timeZoneOf(userId);
    return records.map((record, i) => ({
      operation: operations[i]!,
      task: toTaskDto(record, now, timeZone),
    }));
  }

  async history(userId: string, id: string): Promise<TaskHistoryEntry[]> {
    if (!(await this.tasks.findById(userId, id))) throw new NotFoundError('Tarefa');
    const entries = await this.tasks.history(userId, id);
    return entries.map((entry) => ({
      id: entry.id,
      taskId: entry.taskId,
      action: entry.action,
      source: entry.source,
      previousData: entry.previousData,
      newData: entry.newData,
      createdAt: entry.createdAt.toISOString(),
    }));
  }

  /** Retenção (database.md §6): a lixeira guarda as tarefas excluídas por `days` dias. */
  purgeDeleted(days: number): Promise<number> {
    return this.tasks.purgeDeleted(new Date(this.clock.now().getTime() - days * 86_400_000));
  }

  /** Tarefas agrupadas pelo dia de vencimento no fuso do usuário. */
  async calendar(userId: string, query: CalendarQuery): Promise<CalendarResponse> {
    const timeZone = await this.timeZoneOf(userId);
    const now = this.clock.now();
    const tasks = await this.tasks.listByDue(userId, dueRange(query.from, query.to, timeZone));
    const days: CalendarResponse['days'] = {};
    for (const task of tasks) {
      const day = calendarDay(task, timeZone);
      if (!day || day < query.from || day > query.to) continue;
      (days[day] ??= []).push(toTaskDto(task, now, timeZone));
    }
    return { days };
  }

  private async mutate(
    userId: string,
    id: string,
    plan: Parameters<TaskRepository['mutate']>[2],
  ): Promise<Task> {
    const task = await this.tasks.mutate(userId, id, plan);
    if (!task) throw new NotFoundError('Tarefa');
    return this.present(userId, task);
  }

  private async present(userId: string, task: TaskRecord): Promise<Task> {
    return toTaskDto(task, this.clock.now(), await this.timeZoneOf(userId));
  }
}

export type TaskBatchOperation =
  | { kind: 'create'; input: CreateTaskData; idempotencyKey?: string }
  | { kind: 'update'; id: string; input: UpdateTaskData; expectedUpdatedAt?: string }
  | { kind: 'complete'; id: string; expectedUpdatedAt?: string }
  | { kind: 'delete'; id: string; expectedUpdatedAt?: string };

function newTaskData(input: CreateTaskData, now: Date): NewTaskData {
  return {
    title: input.title,
    description: input.description ?? null,
    priority: input.priority,
    status: input.status,
    ...parseDueDate(input.dueDate ?? null),
    completedAt: input.status === 'COMPLETED' ? now : null,
  };
}

function updatePlan(input: UpdateTaskData, now: Date, source: ChangeSource): MutationPlan {
  return async (task, ctx) => {
    const data: TaskUpdateData = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.description !== undefined) data.description = input.description;
    if (input.priority !== undefined) data.priority = input.priority;
    if (input.dueDate !== undefined) Object.assign(data, parseDueDate(input.dueDate));
    if (input.status !== undefined && input.status !== task.status) {
      Object.assign(data, changeStatus(task, input.status, now));
      data.position = await ctx.nextPosition(input.status);
    }

    const after = { ...task, ...data };
    const changes = diff(snapshot(task), snapshot(after));
    if (!changes) return null;
    const action = data.status ? statusAction(task.status, data.status) : 'UPDATED';
    return {
      data,
      history: { action, source, ...changes },
      notification: completedNotification(task, data),
    };
  };
}

function completePlan(now: Date, source: ChangeSource): MutationPlan {
  return async (task, ctx) =>
    task.status === 'COMPLETED'
      ? null
      : planStatusChange(task, 'COMPLETED', now, source, {
          position: await ctx.nextPosition('COMPLETED'),
        });
}

function deletePlan(now: Date, source: ChangeSource): MutationPlan {
  return (task) => ({
    data: { deletedAt: now },
    history: { action: 'DELETED', source, previousData: snapshot(task), newData: null },
  });
}

function planStatusChange(
  task: TaskRecord,
  to: TaskStatus,
  now: Date,
  source: ChangeSource,
  { position }: { position?: number },
): TaskChange {
  const data: TaskUpdateData = {};
  if (to !== task.status) Object.assign(data, changeStatus(task, to, now));
  if (position !== undefined && position !== task.position) data.position = position;
  if (Object.keys(data).length === 0) return null;
  if (!data.status) return { data, history: null };
  return {
    data,
    history: {
      action: statusAction(task.status, to),
      source,
      previousData: { status: task.status },
      newData: { status: to },
    },
    notification: completedNotification(task, data),
  };
}

/** RF-NOTIF-01: concluir gera um aviso, uma única vez por conclusão (`dedupeKey`). */
function completedNotification(
  task: TaskRecord,
  data: TaskUpdateData,
): TaskEventNotification | undefined {
  if (data.status !== 'COMPLETED' || !data.completedAt) return undefined;
  return {
    type: 'COMPLETED',
    title: `Tarefa concluída: ${task.title}`.slice(0, 200),
    dedupeKey: `COMPLETED:${task.id}:${data.completedAt.toISOString()}`,
  };
}

/**
 * Converte um intervalo de dias (inclusivo) em instantes: tarefas com hora usam a meia-noite
 * no fuso do usuário; tarefas de dia inteiro usam a meia-noite UTC (ADR-008).
 */
export function dueRange(
  from: string | undefined,
  to: string | undefined,
  timeZone: string,
): DueRange {
  const end = to && addDays(to, 1);
  return {
    timed: {
      gte: from ? startOfDayInTimeZone(from, timeZone) : undefined,
      lt: end ? startOfDayInTimeZone(end, timeZone) : undefined,
    },
    allDay: {
      gte: from ? utcMidnight(from) : undefined,
      lt: end ? utcMidnight(end) : undefined,
    },
  };
}
