import { z } from 'zod';
import { ChangeSource } from '../enums.js';
import { activityItemSchema } from './dashboard.js';
import { isoDateSchema } from './task.js';

export const listTaskHistoryQuerySchema = z
  .object({
    source: z.enum(ChangeSource).optional(),
    /** Dias no fuso do usuário, inclusivos. */
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    message: 'from deve ser anterior ou igual a to',
    path: ['to'],
  });
export type ListTaskHistoryQuery = z.output<typeof listTaskHistoryQuerySchema>;

export const taskHistoryPageSchema = z.object({
  items: z.array(activityItemSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
});
export type TaskHistoryPage = z.infer<typeof taskHistoryPageSchema>;
