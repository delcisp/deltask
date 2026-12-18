// API pública do módulo notifications.
export {
  NotificationService,
  type NewNotification,
  type NotificationRepository,
} from './application/NotificationService.js';
export { NotificationScheduler } from './application/NotificationScheduler.js';
export { PrismaNotificationRepository } from './infrastructure/PrismaNotificationRepository.js';
export { createNotificationsRouter } from './http/notifications.routes.js';
