import type { Prisma } from '../../../generated/prisma/client.js';
import type { Database } from '../../../infrastructure/prisma/client.js';
import type {
  HistoryFilter,
  HistoryRecord,
  HistoryRepository,
} from '../application/HistoryService.js';

export class PrismaHistoryRepository implements HistoryRepository {
  constructor(private readonly db: Database) {}

  async list(
    userId: string,
    filter: HistoryFilter,
    page: { skip: number; take: number },
  ): Promise<{ items: HistoryRecord[]; total: number }> {
    const where: Prisma.TaskHistoryWhereInput = {
      userId,
      ...(filter.source && { source: filter.source }),
      ...((filter.from || filter.to) && { createdAt: { gte: filter.from, lt: filter.to } }),
    };
    const [rows, total] = await Promise.all([
      this.db.taskHistory.findMany({
        where,
        include: { task: { select: { title: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: page.skip,
        take: page.take,
      }),
      this.db.taskHistory.count({ where }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        taskId: row.taskId,
        taskTitle: row.task.title,
        action: row.action,
        source: row.source,
        previousData: row.previousData as HistoryRecord['previousData'],
        newData: row.newData as HistoryRecord['newData'],
        createdAt: row.createdAt,
      })),
      total,
    };
  }
}
