import { z } from 'zod';
import { NotificationType } from '../enums.js';

const booleanQuery = z.enum(['true', 'false']).transform((v) => v === 'true');

export const notificationSchema = z.object({
  id: z.uuid(),
  type: z.enum(NotificationType),
  title: z.string(),
  body: z.string().nullable(),
  taskId: z.uuid().nullable(),
  readAt: z.iso.datetime({ offset: true }).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type Notification = z.infer<typeof notificationSchema>;

export const listNotificationsQuerySchema = z.object({
  unread: booleanQuery.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type ListNotificationsQuery = z.output<typeof listNotificationsQuerySchema>;

export const notificationPageSchema = z.object({
  items: z.array(notificationSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
  unreadCount: z.number().int(),
});
export type NotificationPage = z.infer<typeof notificationPageSchema>;
