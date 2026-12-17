import type { TaskPriority, TaskStatus } from '@deltask/shared';
import type { Database } from '../../../infrastructure/prisma/client.js';
import { deadlineSql, OPEN_STATUSES, overdueWhere, type DueRange } from '../../tasks/index.js';
import type { AnalyticsRepository } from '../application/AnalyticsService.js';

export class PrismaAnalyticsRepository implements AnalyticsRepository {
  constructor(private readonly db: Database) {}

  async countByStatus(userId: string) {
    const rows = await this.db.task.groupBy({
      by: ['status'],
      where: { userId, deletedAt: null },
      _count: { _all: true },
    });
    return Object.fromEntries(rows.map((r) => [r.status, r._count._all])) as Partial<
      Record<TaskStatus, number>
    >;
  }

  async countOpenByPriority(userId: string) {
    const rows = await this.db.task.groupBy({
      by: ['priority'],
      where: { userId, deletedAt: null, status: { in: [...OPEN_STATUSES] } },
      _count: { _all: true },
    });
    return Object.fromEntries(rows.map((r) => [r.priority, r._count._all])) as Partial<
      Record<TaskPriority, number>
    >;
  }

  countOverdue(userId: string, now: Date, allDayBefore: Date) {
    return this.db.task.count({
      where: { userId, deletedAt: null, ...overdueWhere(now, allDayBefore) },
    });
  }

  async completedPerDay(userId: string, timeZone: string, since: Date) {
    const rows = await this.db.$queryRaw<{ day: string; count: number }[]>`
      SELECT to_char("completedAt" AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS day,
             count(*)::int AS count
      FROM "Task"
      WHERE "userId" = ${userId}::uuid
        AND "deletedAt" IS NULL
        AND "status" = 'COMPLETED'
        AND "completedAt" >= ${since}::timestamptz
      GROUP BY 1`;
    return new Map(rows.map((r) => [r.day, r.count]));
  }

  async onTime(userId: string, since: Date) {
    const [row] = await this.db.$queryRaw<[{ onTime: number; withDue: number }]>`
      SELECT count(*) FILTER (WHERE t."completedAt" <= ${deadlineSql('t', 'u')})::int AS "onTime",
             count(*)::int AS "withDue"
      FROM "Task" t
      JOIN "User" u ON u."id" = t."userId"
      WHERE t."userId" = ${userId}::uuid
        AND t."deletedAt" IS NULL
        AND t."status" = 'COMPLETED'
        AND t."dueDate" IS NOT NULL
        AND t."completedAt" >= ${since}::timestamptz`;
    return row;
  }

  upcoming(
    userId: string,
    range: DueRange,
    overdue: { now: Date; allDayBefore: Date },
    limit: number,
  ) {
    return this.db.task.findMany({
      where: {
        userId,
        deletedAt: null,
        status: { in: [...OPEN_STATUSES] },
        AND: [
          {
            OR: [
              { dueHasTime: true, dueDate: { not: null, ...range.timed } },
              { dueHasTime: false, dueDate: { not: null, ...range.allDay } },
            ],
          },
          { NOT: overdueWhere(overdue.now, overdue.allDayBefore) },
        ],
      },
      orderBy: [{ dueDate: 'asc' }, { priority: 'desc' }, { id: 'asc' }],
      take: limit,
    });
  }
}
