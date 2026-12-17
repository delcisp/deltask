import type {
  ActivityItem,
  ChangeSource,
  ListTaskHistoryQuery,
  TaskAction,
  TaskHistoryPage,
} from '@deltask/shared';
import { addDays, startOfDayInTimeZone } from '../../../shared/time.js';

export type HistoryRecord = {
  id: string;
  taskId: string;
  taskTitle: string;
  action: TaskAction;
  source: ChangeSource;
  previousData: Record<string, unknown> | null;
  newData: Record<string, unknown> | null;
  createdAt: Date;
};

export type HistoryFilter = { source?: ChangeSource; from?: Date; to?: Date };

export interface HistoryRepository {
  list(
    userId: string,
    filter: HistoryFilter,
    page: { skip: number; take: number },
  ): Promise<{ items: HistoryRecord[]; total: number }>;
}

/** Histórico de alterações em todas as tarefas do usuário (RF-HIST, aba Tarefas). */
export class HistoryService {
  constructor(
    private readonly history: HistoryRepository,
    private readonly timeZoneOf: (userId: string) => Promise<string>,
  ) {}

  async list(userId: string, query: ListTaskHistoryQuery): Promise<TaskHistoryPage> {
    const timeZone = await this.timeZoneOf(userId);
    const { items, total } = await this.history.list(
      userId,
      {
        source: query.source,
        from: query.from ? startOfDayInTimeZone(query.from, timeZone) : undefined,
        to: query.to ? startOfDayInTimeZone(addDays(query.to, 1), timeZone) : undefined,
      },
      { skip: (query.page - 1) * query.pageSize, take: query.pageSize },
    );
    return { items: items.map(toActivityItem), page: query.page, pageSize: query.pageSize, total };
  }

  /** Últimos eventos, para o dashboard (RF-DASH-03). */
  async recent(userId: string, limit = 10): Promise<ActivityItem[]> {
    const { items } = await this.history.list(userId, {}, { skip: 0, take: limit });
    return items.map(toActivityItem);
  }
}

function toActivityItem(record: HistoryRecord): ActivityItem {
  return { ...record, createdAt: record.createdAt.toISOString() };
}
