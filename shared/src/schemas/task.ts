import { z } from 'zod';
import { ChangeSource, TaskAction, TaskPriority, TaskStatus } from '../enums.js';

export const TASK_TITLE_MAX = 200;
export const TASK_DESCRIPTION_MAX = 5000;
export const CALENDAR_MAX_DAYS = 62;

/** Dia inteiro (`YYYY-MM-DD`). */
export const isoDateSchema = z.iso.date({ message: 'Use o formato AAAA-MM-DD' });

/**
 * Vencimento: só a data (dia inteiro, `YYYY-MM-DD`) ou data e hora ISO 8601 com fuso
 * (`2026-12-18T14:30:00-03:00`). Ver ADR-008.
 */
export const dueDateSchema = z.union([isoDateSchema, z.iso.datetime({ offset: true })], {
  message: 'Data inválida: use AAAA-MM-DD ou data e hora ISO 8601 com fuso',
});

const titleSchema = z
  .string()
  .trim()
  .min(1, { message: 'Informe um título' })
  .max(TASK_TITLE_MAX, { message: `Use até ${TASK_TITLE_MAX} caracteres` });

/** Texto vazio vira `null`, para não guardar descrições em branco. */
const descriptionSchema = z
  .string()
  .trim()
  .max(TASK_DESCRIPTION_MAX, { message: `Use até ${TASK_DESCRIPTION_MAX} caracteres` })
  .transform((v) => (v === '' ? null : v))
  .nullable();

export const taskSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  description: z.string().nullable(),
  priority: z.enum(TaskPriority),
  status: z.enum(TaskStatus),
  /** `YYYY-MM-DD` quando `dueHasTime` é falso; ISO 8601 em UTC quando é verdadeiro. */
  dueDate: z.string().nullable(),
  dueHasTime: z.boolean(),
  isOverdue: z.boolean(),
  position: z.number(),
  completedAt: z.iso.datetime({ offset: true }).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});
export type Task = z.infer<typeof taskSchema>;

export const createTaskInputSchema = z
  .object({
    title: titleSchema,
    description: descriptionSchema.optional(),
    priority: z.enum(TaskPriority).default('MEDIUM'),
    status: z.enum(TaskStatus).default('PENDING'),
    dueDate: dueDateSchema.nullable().optional(),
  })
  .strict();
export type CreateTaskInput = z.input<typeof createTaskInputSchema>;
export type CreateTaskData = z.output<typeof createTaskInputSchema>;

/** Campos parciais; `null` limpa `description` e `dueDate`. */
export const updateTaskInputSchema = z
  .object({
    title: titleSchema.optional(),
    description: descriptionSchema.optional(),
    priority: z.enum(TaskPriority).optional(),
    status: z.enum(TaskStatus).optional(),
    dueDate: dueDateSchema.nullable().optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((field) => field !== undefined), {
    message: 'Informe pelo menos um campo para alterar',
  });
export type UpdateTaskInput = z.input<typeof updateTaskInputSchema>;
export type UpdateTaskData = z.output<typeof updateTaskInputSchema>;

/** Kanban: muda a coluna e, opcionalmente, a posição dentro dela. */
export const changeTaskStatusInputSchema = z
  .object({
    status: z.enum(TaskStatus),
    position: z.number().finite().optional(),
  })
  .strict();
export type ChangeTaskStatusInput = z.infer<typeof changeTaskStatusInputSchema>;

export const TaskSort = [
  'dueDate:asc',
  'dueDate:desc',
  'priority:asc',
  'priority:desc',
  'createdAt:asc',
  'createdAt:desc',
  'updatedAt:asc',
  'updatedAt:desc',
  /** Ordem dos cartões no Kanban. */
  'position:asc',
] as const;
export type TaskSort = (typeof TaskSort)[number];

/** Aceita `?status=A,B` e `?status=A&status=B`. */
function listOf<T extends readonly [string, ...string[]]>(values: T) {
  return z.preprocess(
    (v) => {
      if (v === undefined || v === '') return undefined;
      const list = Array.isArray(v) ? v : [v];
      return list.flatMap((item) => String(item).split(',')).filter(Boolean);
    },
    z.array(z.enum(values)).max(values.length).optional(),
  );
}

const booleanQuery = z.enum(['true', 'false']).transform((v) => v === 'true');

export const listTasksQuerySchema = z
  .object({
    status: listOf(TaskStatus),
    priority: listOf(TaskPriority),
    dueFrom: isoDateSchema.optional(),
    dueTo: isoDateSchema.optional(),
    overdue: booleanQuery.optional(),
    q: z.string().trim().max(200).optional(),
    sort: z.enum(TaskSort).default('dueDate:asc'),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine((v) => !v.dueFrom || !v.dueTo || v.dueFrom <= v.dueTo, {
    message: 'dueFrom deve ser anterior ou igual a dueTo',
    path: ['dueTo'],
  });
export type ListTasksQuery = z.output<typeof listTasksQuerySchema>;

export const taskPageSchema = z.object({
  items: z.array(taskSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
});
export type TaskPage = z.infer<typeof taskPageSchema>;

export const taskHistoryEntrySchema = z.object({
  id: z.uuid(),
  taskId: z.uuid(),
  action: z.enum(TaskAction),
  source: z.enum(ChangeSource),
  previousData: z.record(z.string(), z.unknown()).nullable(),
  newData: z.record(z.string(), z.unknown()).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type TaskHistoryEntry = z.infer<typeof taskHistoryEntrySchema>;

function daysBetween(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
}

export const calendarQuerySchema = z
  .object({ from: isoDateSchema, to: isoDateSchema })
  .refine((v) => v.from <= v.to, { message: 'from deve ser anterior ou igual a to', path: ['to'] })
  .refine((v) => daysBetween(v.from, v.to) < CALENDAR_MAX_DAYS, {
    message: `O intervalo pode ter no máximo ${CALENDAR_MAX_DAYS} dias`,
    path: ['to'],
  });
export type CalendarQuery = z.infer<typeof calendarQuerySchema>;

export const calendarResponseSchema = z.object({
  days: z.record(z.string(), z.array(taskSchema)),
});
export type CalendarResponse = z.infer<typeof calendarResponseSchema>;
