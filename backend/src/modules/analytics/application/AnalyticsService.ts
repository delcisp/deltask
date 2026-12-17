import type {
  ActivityItem,
  DashboardSummary,
  Productivity,
  ProductivityQuery,
  Task,
  TaskPriority,
  TaskStatus,
} from '@deltask/shared';
import type { Clock } from '../../../shared/clock.js';
import {
  addDays,
  dateInTimeZone,
  startOfDayInTimeZone,
  utcMidnight,
} from '../../../shared/time.js';
import { dueRange, toTaskDto, type DueRange, type TaskRecord } from '../../tasks/index.js';

export interface AnalyticsRepository {
  countByStatus(userId: string): Promise<Partial<Record<TaskStatus, number>>>;
  countOpenByPriority(userId: string): Promise<Partial<Record<TaskPriority, number>>>;
  countOverdue(userId: string, now: Date, allDayBefore: Date): Promise<number>;
  /** Conclusões por dia (no fuso) a partir de `since`. */
  completedPerDay(userId: string, timeZone: string, since: Date): Promise<Map<string, number>>;
  /** Concluídas desde `since` que tinham prazo: total e quantas no prazo. */
  onTime(userId: string, since: Date): Promise<{ onTime: number; withDue: number }>;
  upcoming(
    userId: string,
    range: DueRange,
    overdue: { now: Date; allDayBefore: Date },
    limit: number,
  ): Promise<TaskRecord[]>;
}

const STREAK_LOOKBACK_DAYS = 400;
const UPCOMING_DAYS = 7;
const UPCOMING_LIMIT = 20;

/** Dashboard (RF-DASH): todos os números saem de consultas agregadas, nada é fictício. */
export class AnalyticsService {
  constructor(
    private readonly analytics: AnalyticsRepository,
    private readonly clock: Clock,
    private readonly timeZoneOf: (userId: string) => Promise<string>,
    private readonly recentActivity: (userId: string) => Promise<ActivityItem[]>,
  ) {}

  async summary(userId: string): Promise<DashboardSummary> {
    const timeZone = await this.timeZoneOf(userId);
    const now = this.clock.now();
    const [byStatus, byPriority, overdue] = await Promise.all([
      this.analytics.countByStatus(userId),
      this.analytics.countOpenByPriority(userId),
      this.analytics.countOverdue(userId, now, utcMidnight(dateInTimeZone(now, timeZone))),
    ]);
    const pending = byStatus.PENDING ?? 0;
    const inProgress = byStatus.IN_PROGRESS ?? 0;
    const completed = byStatus.COMPLETED ?? 0;
    const cancelled = byStatus.CANCELLED ?? 0;
    return {
      total: pending + inProgress + completed + cancelled,
      pending,
      inProgress,
      completed,
      cancelled,
      overdue,
      byPriority: {
        LOW: byPriority.LOW ?? 0,
        MEDIUM: byPriority.MEDIUM ?? 0,
        HIGH: byPriority.HIGH ?? 0,
        URGENT: byPriority.URGENT ?? 0,
      },
    };
  }

  async productivity(userId: string, query: ProductivityQuery): Promise<Productivity> {
    const timeZone = await this.timeZoneOf(userId);
    const today = dateInTimeZone(this.clock.now(), timeZone);
    const days = query.range === '30d' ? 30 : 7;
    const first = addDays(today, -(days - 1));
    const since = startOfDayInTimeZone(first, timeZone);
    const streakSince = startOfDayInTimeZone(addDays(today, -STREAK_LOOKBACK_DAYS), timeZone);

    const [perDay, onTime, streakDays] = await Promise.all([
      this.analytics.completedPerDay(userId, timeZone, since),
      this.analytics.onTime(userId, since),
      this.analytics.completedPerDay(userId, timeZone, streakSince),
    ]);

    const completedPerDay = Array.from({ length: days }, (_, i) => {
      const date = addDays(first, i);
      return { date, count: perDay.get(date) ?? 0 };
    });
    return {
      completedPerDay,
      onTimeRate: onTime.withDue === 0 ? null : onTime.onTime / onTime.withDue,
      streakDays: streak(new Set(streakDays.keys()), today),
    };
  }

  activity(userId: string): Promise<ActivityItem[]> {
    return this.recentActivity(userId);
  }

  /** RF-DASH-06: abertas que vencem nos próximos 7 dias (hoje incluído), sem as atrasadas. */
  async upcoming(userId: string): Promise<Task[]> {
    const timeZone = await this.timeZoneOf(userId);
    const now = this.clock.now();
    const today = dateInTimeZone(now, timeZone);
    const tasks = await this.analytics.upcoming(
      userId,
      dueRange(today, addDays(today, UPCOMING_DAYS - 1), timeZone),
      { now, allDayBefore: utcMidnight(today) },
      UPCOMING_LIMIT,
    );
    return tasks.map((task) => toTaskDto(task, now, timeZone));
  }
}

/** Dias seguidos com conclusão, terminando hoje, ou ontem se hoje ainda não teve nenhuma. */
export function streak(days: Set<string>, today: string): number {
  let cursor = days.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (days.has(cursor)) {
    count++;
    cursor = addDays(cursor, -1);
  }
  return count;
}
