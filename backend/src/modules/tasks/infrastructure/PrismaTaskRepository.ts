import type { TaskSort } from '@deltask/shared';
import { Prisma } from '../../../generated/prisma/client.js';
import type { Database } from '../../../infrastructure/prisma/client.js';
import { NotFoundError } from '../../../shared/errors/AppError.js';
import type {
  BatchStep,
  DueRange,
  HistoryEntryData,
  HistoryEntryRecord,
  MutationPlan,
  NewTaskData,
  TaskListFilter,
  TaskRepository,
} from '../application/TaskRepository.js';
import { OPEN_STATUSES, POSITION_GAP, type TaskRecord } from '../domain/Task.js';
import { IdempotencyKeyReusedError, TaskChangedError } from '../domain/errors.js';

type Tx = Prisma.TransactionClient;

const CALENDAR_LIMIT = 2000;
/**
 * Teto de IDs da busca textual, abaixo do limite de parâmetros do Postgres. Com a meta de
 * 10 mil tarefas por usuário (database.md §5), um termo muito amplo pode ficar truncado.
 */
const SEARCH_LIMIT = 10_000;

export class PrismaTaskRepository implements TaskRepository {
  constructor(private readonly db: Database) {}

  async create(
    userId: string,
    data: NewTaskData,
    options: {
      idempotencyKey?: string;
      source: HistoryEntryData['source'];
      completedNotification?: boolean;
    },
  ): Promise<{ task: TaskRecord; created: boolean }> {
    try {
      const task = await this.db.$transaction((tx) => createInTx(tx, userId, data, options));
      return { task, created: true };
    } catch (error) {
      if (options.idempotencyKey && isUniqueViolation(error)) {
        const existing = await this.db.task.findFirst({
          where: { userId, idempotencyKey: options.idempotencyKey },
        });
        // A chave já criou uma tarefa que foi excluída: não devolve a tarefa apagada.
        if (existing?.deletedAt) throw new IdempotencyKeyReusedError();
        if (existing) return { task: existing, created: false };
      }
      throw error;
    }
  }

  findById(userId: string, id: string): Promise<TaskRecord | null> {
    return this.db.task.findFirst({ where: { id, userId, deletedAt: null } });
  }

  async list(
    userId: string,
    filter: TaskListFilter,
    options: { sort: TaskSort; page: number; pageSize: number },
  ): Promise<{ items: TaskRecord[]; total: number }> {
    const where = await this.buildWhere(userId, filter);
    if (!where) return { items: [], total: 0 };
    const [items, total] = await Promise.all([
      this.db.task.findMany({
        where,
        orderBy: orderBy(options.sort),
        skip: (options.page - 1) * options.pageSize,
        take: options.pageSize,
      }),
      this.db.task.count({ where }),
    ]);
    return { items, total };
  }

  async mutate(userId: string, id: string, plan: MutationPlan): Promise<TaskRecord | null> {
    return this.db.$transaction((tx) => mutateInTx(tx, userId, id, plan));
  }

  async batch(
    userId: string,
    steps: BatchStep[],
    options: { source: HistoryEntryData['source'] },
  ): Promise<TaskRecord[]> {
    return this.db.$transaction(
      async (tx) => {
        const results: TaskRecord[] = [];
        for (const step of steps) {
          if (step.kind === 'create') {
            // Repetição de um lote já executado: devolve a tarefa criada antes, sem duplicar.
            const existing = step.idempotencyKey
              ? await tx.task.findFirst({ where: { userId, idempotencyKey: step.idempotencyKey } })
              : null;
            // Igual ao create avulso: a chave que criou uma tarefa já excluída não a devolve.
            if (existing?.deletedAt) throw new IdempotencyKeyReusedError();
            results.push(
              existing ??
                (await createInTx(tx, userId, step.data, {
                  source: options.source,
                  idempotencyKey: step.idempotencyKey,
                  completedNotification: step.completedNotification,
                })),
            );
            continue;
          }
          const task = await mutateInTx(tx, userId, step.id, (current, ctx) => {
            if (
              step.expectedUpdatedAt &&
              current.updatedAt.getTime() !== step.expectedUpdatedAt.getTime()
            ) {
              throw new TaskChangedError();
            }
            return step.plan(current, ctx);
          });
          if (!task) throw new NotFoundError('Tarefa');
          results.push(task);
        }
        return results;
        // Até 20 operações com bloqueio de linha: o padrão de 5 s do Prisma é justo demais.
      },
      { timeout: 15_000 },
    );
  }

  async history(userId: string, taskId: string): Promise<HistoryEntryRecord[]> {
    const rows = await this.db.taskHistory.findMany({
      where: { userId, taskId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 200,
    });
    return rows.map((row) => ({
      id: row.id,
      taskId: row.taskId,
      action: row.action,
      source: row.source,
      previousData: row.previousData as HistoryEntryRecord['previousData'],
      newData: row.newData as HistoryEntryRecord['newData'],
      createdAt: row.createdAt,
    }));
  }

  async purgeDeleted(before: Date): Promise<number> {
    const { count } = await this.db.task.deleteMany({ where: { deletedAt: { lt: before } } });
    return count;
  }

  listByDue(userId: string, due: DueRange): Promise<TaskRecord[]> {
    return this.db.task.findMany({
      where: { userId, deletedAt: null, ...dueWhere(due) },
      orderBy: [{ dueDate: 'asc' }, { position: 'asc' }, { id: 'asc' }],
      take: CALENDAR_LIMIT,
    });
  }

  /** Monta o filtro. Devolve `null` quando a busca textual não encontra nada. */
  private async buildWhere(
    userId: string,
    filter: TaskListFilter,
  ): Promise<Prisma.TaskWhereInput | null> {
    const and: Prisma.TaskWhereInput[] = [];
    if (filter.statuses?.length) and.push({ status: { in: filter.statuses } });
    if (filter.priorities?.length) and.push({ priority: { in: filter.priorities } });
    if (filter.due) and.push(dueWhere(filter.due));
    if (filter.overdue) {
      const overdue = overdueWhere(filter.overdue.now, filter.overdue.allDayBefore);
      // Sem prazo nunca está atrasada. O OR evita o NULL do SQL: NOT (… dueDate < x) com
      // dueDate nulo dá NULL e esconderia essas tarefas.
      and.push(filter.overdue.value ? overdue : { OR: [{ dueDate: null }, { NOT: overdue }] });
    }
    if (filter.search) {
      const ids = await this.searchIds(userId, filter.search);
      if (ids.length === 0) return null;
      and.push({ id: { in: ids } });
    }
    return { userId, deletedAt: null, AND: and };
  }

  /**
   * Busca sem diferenciar maiúsculas nem acentos, com a mesma expressão do índice trigram
   * `task_search_trgm` (database.md §4). Tagged template: o texto vira parâmetro, nunca SQL.
   */
  private async searchIds(userId: string, search: string): Promise<string[]> {
    const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
    const rows = await this.db.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Task"
      WHERE "userId" = ${userId}::uuid
        AND "deletedAt" IS NULL
        AND f_unaccent(lower("title" || ' ' || coalesce("description", '')))
            LIKE f_unaccent(lower(${pattern}))
      LIMIT ${SEARCH_LIMIT}`;
    return rows.map((row) => row.id);
  }
}

async function createInTx(
  tx: Tx,
  userId: string,
  data: NewTaskData,
  options: {
    idempotencyKey?: string;
    source: HistoryEntryData['source'];
    completedNotification?: boolean;
  },
): Promise<TaskRecord> {
  const created = await tx.task.create({
    data: {
      ...data,
      userId,
      idempotencyKey: options.idempotencyKey ?? null,
      position: await nextPosition(tx, userId, data.status),
    },
  });
  await writeHistory(tx, userId, created.id, {
    action: 'CREATED',
    source: options.source,
    previousData: null,
    newData: {
      title: created.title,
      description: created.description,
      priority: created.priority,
      status: created.status,
    },
  });
  if (options.completedNotification && created.completedAt) {
    await tx.notification.createMany({
      data: [
        {
          userId,
          taskId: created.id,
          type: 'COMPLETED',
          title: `Tarefa concluída: ${created.title}`.slice(0, 200),
          dedupeKey: `COMPLETED:${created.id}:${created.completedAt.toISOString()}`,
        },
      ],
      skipDuplicates: true,
    });
  }
  return created;
}

/** Trava a linha: dois cliques ou abas simultâneas aplicam as mudanças em fila. */
async function mutateInTx(
  tx: Tx,
  userId: string,
  id: string,
  plan: MutationPlan,
): Promise<TaskRecord | null> {
  const locked = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Task"
    WHERE "id" = ${id}::uuid AND "userId" = ${userId}::uuid AND "deletedAt" IS NULL
    FOR UPDATE`;
  if (locked.length === 0) return null;
  const current = await tx.task.findUniqueOrThrow({ where: { id } });
  const change = await plan(current, {
    nextPosition: (status) => nextPosition(tx, userId, status),
  });
  if (!change) return current;
  const updated = await tx.task.update({ where: { id }, data: change.data });
  if (change.history) await writeHistory(tx, userId, id, change.history);
  if (change.notification) {
    await tx.notification.createMany({
      data: [{ userId, taskId: id, ...change.notification }],
      skipDuplicates: true,
    });
  }
  return updated;
}

async function nextPosition(tx: Tx, userId: string, status: TaskRecord['status']) {
  const { _max } = await tx.task.aggregate({
    where: { userId, status, deletedAt: null },
    _max: { position: true },
  });
  return (_max.position ?? 0) + POSITION_GAP;
}

async function writeHistory(tx: Tx, userId: string, taskId: string, entry: HistoryEntryData) {
  await tx.taskHistory.create({
    data: {
      userId,
      taskId,
      action: entry.action,
      source: entry.source,
      previousData: entry.previousData ?? Prisma.DbNull,
      newData: entry.newData ?? Prisma.DbNull,
    },
  });
}

function dueWhere(due: DueRange): Prisma.TaskWhereInput {
  return {
    OR: [
      { dueHasTime: true, dueDate: { not: null, ...due.timed } },
      { dueHasTime: false, dueDate: { not: null, ...due.allDay } },
    ],
  };
}

/** RF-TASK-07 em SQL. Mesma regra de `isOverdue` (domain/Task.ts). */
export function overdueWhere(now: Date, allDayBefore: Date): Prisma.TaskWhereInput {
  return {
    status: { in: [...OPEN_STATUSES] },
    OR: [
      { dueHasTime: true, dueDate: { lt: now } },
      { dueHasTime: false, dueDate: { lt: allDayBefore } },
    ],
  };
}

function orderBy(sort: TaskSort): Prisma.TaskOrderByWithRelationInput[] {
  const [field, direction] = sort.split(':') as [string, 'asc' | 'desc'];
  const tieBreak: Prisma.TaskOrderByWithRelationInput[] = [{ createdAt: 'desc' }, { id: 'asc' }];
  switch (field) {
    case 'dueDate':
      return [{ dueDate: { sort: direction, nulls: 'last' } }, ...tieBreak];
    case 'priority':
      return [{ priority: direction }, { dueDate: { sort: 'asc', nulls: 'last' } }, ...tieBreak];
    case 'position':
      return [{ position: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }];
    case 'createdAt':
      return [{ createdAt: direction }, { id: 'asc' }];
    default:
      return [{ updatedAt: direction }, { id: 'asc' }];
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** Só aliases curtos e fixos entram no SQL bruto. */
type SqlAlias = 't' | 'u';

/**
 * Prazo efetivo em SQL (RF-TASK-07, ADR-008): o instante, para tarefas com hora; a meia-noite
 * do dia seguinte no fuso do usuário, para tarefas de dia inteiro. Recebe os aliases da
 * tabela "Task" e da tabela "User" na consulta.
 */
export function deadlineSql(task: SqlAlias, user: SqlAlias): Prisma.Sql {
  if (!/^[a-z]+$/.test(task) || !/^[a-z]+$/.test(user)) throw new Error('Alias SQL inválido');
  const t = Prisma.raw(`"${task}"`);
  const u = Prisma.raw(`"${user}"`);
  return Prisma.sql`
    CASE WHEN ${t}."dueHasTime" THEN ${t}."dueDate"
         ELSE ((${t}."dueDate" AT TIME ZONE 'UTC')::date + 1)::timestamp AT TIME ZONE ${u}."timezone"
    END`;
}
