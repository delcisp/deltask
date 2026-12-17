import { z } from 'zod';
import { ChangeSource, TaskAction } from '../enums.js';
import { taskSchema } from './task.js';

export const dashboardSummarySchema = z.object({
  total: z.number().int(),
  pending: z.number().int(),
  inProgress: z.number().int(),
  completed: z.number().int(),
  cancelled: z.number().int(),
  overdue: z.number().int(),
  /** Só tarefas abertas (PENDING e IN_PROGRESS). */
  byPriority: z.object({
    LOW: z.number().int(),
    MEDIUM: z.number().int(),
    HIGH: z.number().int(),
    URGENT: z.number().int(),
  }),
});
export type DashboardSummary = z.infer<typeof dashboardSummarySchema>;

export const productivityQuerySchema = z.object({
  range: z.enum(['7d', '30d']).default('7d'),
});
export type ProductivityQuery = z.infer<typeof productivityQuerySchema>;

export const productivitySchema = z.object({
  /** Um item por dia do período, no fuso do usuário, do mais antigo para hoje. */
  completedPerDay: z.array(z.object({ date: z.string(), count: z.number().int() })),
  /** Concluídas no prazo ÷ concluídas com prazo, no período. `null` sem dados. */
  onTimeRate: z.number().min(0).max(1).nullable(),
  /** Dias seguidos com pelo menos uma conclusão, terminando hoje (ou ontem). */
  streakDays: z.number().int(),
});
export type Productivity = z.infer<typeof productivitySchema>;

export const activityItemSchema = z.object({
  id: z.uuid(),
  taskId: z.uuid(),
  taskTitle: z.string(),
  action: z.enum(TaskAction),
  source: z.enum(ChangeSource),
  previousData: z.record(z.string(), z.unknown()).nullable(),
  newData: z.record(z.string(), z.unknown()).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type ActivityItem = z.infer<typeof activityItemSchema>;

export const activityListSchema = z.object({ items: z.array(activityItemSchema) });

export const upcomingSchema = z.object({ items: z.array(taskSchema) });
