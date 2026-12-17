import { Prisma } from '../../../generated/prisma/client.js';
import type { Database } from '../../../infrastructure/prisma/client.js';
import { deadlineSql } from '../../tasks/index.js';
import type {
  NewNotification,
  NotificationRecord,
  NotificationRepository,
} from '../application/NotificationService.js';

/** Chave do advisory lock do job de notificações (qualquer bigint fixo do projeto). */
const JOB_LOCK_KEY = 4_517_001;

/** Avisos de atraso só para prazos dos últimos 7 dias, para não inundar quem volta depois. */
const OVERDUE_LOOKBACK = Prisma.sql`interval '7 days'`;

/** Prazo efetivo de `Task t` com `User u`. */
const DEADLINE = deadlineSql('t', 'u');

export class PrismaNotificationRepository implements NotificationRepository {
  constructor(private readonly db: Database) {}

  async purgeRead(before: Date): Promise<number> {
    const { count } = await this.db.notification.deleteMany({ where: { readAt: { lt: before } } });
    return count;
  }

  async create(data: NewNotification): Promise<void> {
    await this.db.notification.createMany({ data: [data], skipDuplicates: true });
  }

  async list(
    userId: string,
    filter: { unreadOnly: boolean },
    page: { skip: number; take: number },
  ) {
    // Avisos de tarefas excluídas saem da lista (o link levaria a um 404).
    const visible: Prisma.NotificationWhereInput = {
      userId,
      OR: [{ taskId: null }, { task: { deletedAt: null } }],
    };
    const where: Prisma.NotificationWhereInput = {
      ...visible,
      ...(filter.unreadOnly && { readAt: null }),
    };
    const [items, total, unreadCount] = await Promise.all([
      this.db.notification.findMany({
        where,
        select: {
          id: true,
          type: true,
          title: true,
          body: true,
          taskId: true,
          readAt: true,
          createdAt: true,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: page.skip,
        take: page.take,
      }),
      this.db.notification.count({ where }),
      this.db.notification.count({ where: { ...visible, readAt: null } }),
    ]);
    return { items: items as NotificationRecord[], total, unreadCount };
  }

  async markRead(userId: string, id: string, now: Date): Promise<boolean> {
    const exists = await this.db.notification.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!exists) return false;
    await this.db.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: now },
    });
    return true;
  }

  async markAllRead(userId: string, now: Date): Promise<void> {
    await this.db.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: now },
    });
  }

  generateScheduled(now: Date) {
    return this.db.$transaction(async (tx) => {
      const [{ locked }] = await tx.$queryRaw<[{ locked: boolean }]>`
        SELECT pg_try_advisory_xact_lock(${JOB_LOCK_KEY}) AS locked`;
      if (!locked) return null;

      const dueSoon = await tx.$executeRaw`
        INSERT INTO "Notification" ("id", "userId", "taskId", "type", "title", "dedupeKey", "createdAt")
        SELECT gen_random_uuid(), t."userId", t."id", 'DUE_SOON', left('Vence em breve: ' || t."title", 200),
               'DUE_SOON:' || t."id" || ':' || to_char(t."dueDate" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
               ${now}::timestamptz
        FROM "Task" t
        JOIN "User" u ON u."id" = t."userId"
        WHERE t."deletedAt" IS NULL
          AND t."status" IN ('PENDING', 'IN_PROGRESS')
          AND t."dueDate" BETWEEN ${now}::timestamptz - interval '9 days' AND ${now}::timestamptz + interval '9 days'
          AND ${DEADLINE} > ${now}::timestamptz
          AND ${DEADLINE} <= ${now}::timestamptz + make_interval(hours => u."dueSoonHours")
        ON CONFLICT ("userId", "dedupeKey") DO NOTHING`;

      const overdue = await tx.$executeRaw`
        INSERT INTO "Notification" ("id", "userId", "taskId", "type", "title", "dedupeKey", "createdAt")
        SELECT gen_random_uuid(), t."userId", t."id", 'OVERDUE', left('Atrasada: ' || t."title", 200),
               'OVERDUE:' || t."id" || ':' || to_char(t."dueDate" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
               ${now}::timestamptz
        FROM "Task" t
        JOIN "User" u ON u."id" = t."userId"
        WHERE t."deletedAt" IS NULL
          AND t."status" IN ('PENDING', 'IN_PROGRESS')
          AND t."dueDate" BETWEEN ${now}::timestamptz - interval '9 days' AND ${now}::timestamptz + interval '1 day'
          AND ${DEADLINE} <= ${now}::timestamptz
          AND ${DEADLINE} > ${now}::timestamptz - ${OVERDUE_LOOKBACK}
        ON CONFLICT ("userId", "dedupeKey") DO NOTHING`;

      return { dueSoon, overdue };
    });
  }
}
