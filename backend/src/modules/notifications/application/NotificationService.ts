import type {
  ListNotificationsQuery,
  Notification,
  NotificationPage,
  NotificationType,
} from '@deltask/shared';
import type { Clock } from '../../../shared/clock.js';
import { NotFoundError } from '../../../shared/errors/AppError.js';

export type NotificationRecord = {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  taskId: string | null;
  readAt: Date | null;
  createdAt: Date;
};

/** Aviso criado por outro módulo (ex.: ação do assistente). `dedupeKey` evita repetir. */
export type NewNotification = {
  userId: string;
  type: NotificationType;
  title: string;
  taskId: string | null;
  dedupeKey: string;
};

export interface NotificationRepository {
  /** Ignora em silêncio um aviso com a mesma `dedupeKey` do mesmo usuário. */
  create(data: NewNotification): Promise<void>;
  /** Apaga as notificações lidas antes de `before`. */
  purgeRead(before: Date): Promise<number>;
  list(
    userId: string,
    filter: { unreadOnly: boolean },
    page: { skip: number; take: number },
  ): Promise<{ items: NotificationRecord[]; total: number; unreadCount: number }>;
  /** `false` quando não existe ou é de outro usuário. */
  markRead(userId: string, id: string, now: Date): Promise<boolean>;
  markAllRead(userId: string, now: Date): Promise<void>;
  /**
   * Gera os avisos de vencimento próximo e de atraso de todos os usuários. Devolve `null`
   * quando outra instância está rodando o job (advisory lock).
   */
  generateScheduled(now: Date): Promise<{ dueSoon: number; overdue: number } | null>;
}

export class NotificationService {
  constructor(
    private readonly notifications: NotificationRepository,
    private readonly clock: Clock,
  ) {}

  async list(userId: string, query: ListNotificationsQuery): Promise<NotificationPage> {
    const { items, total, unreadCount } = await this.notifications.list(
      userId,
      { unreadOnly: query.unread === true },
      { skip: (query.page - 1) * query.pageSize, take: query.pageSize },
    );
    return {
      items: items.map(toNotificationDto),
      page: query.page,
      pageSize: query.pageSize,
      total,
      unreadCount,
    };
  }

  async markRead(userId: string, id: string): Promise<void> {
    if (!(await this.notifications.markRead(userId, id, this.clock.now()))) {
      throw new NotFoundError('Notificação');
    }
  }

  markAllRead(userId: string): Promise<void> {
    return this.notifications.markAllRead(userId, this.clock.now());
  }

  /** Retenção (database.md §6): notificações lidas ficam `days` dias. */
  purgeRead(days: number): Promise<number> {
    return this.notifications.purgeRead(new Date(this.clock.now().getTime() - days * 86_400_000));
  }

  notify(data: NewNotification): Promise<void> {
    return this.notifications.create({ ...data, title: data.title.slice(0, 200) });
  }
}

function toNotificationDto(record: NotificationRecord): Notification {
  return {
    ...record,
    readAt: record.readAt?.toISOString() ?? null,
    createdAt: record.createdAt.toISOString(),
  };
}
