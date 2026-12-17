import { listNotificationsQuerySchema } from '@deltask/shared';
import { Router } from 'express';
import { z } from 'zod';
import { requireUserId } from '../../../middleware/authenticate.js';
import { NotFoundError } from '../../../shared/errors/AppError.js';
import type { NotificationService } from '../application/NotificationService.js';

const idSchema = z.uuid();

/** Montado em `/api/v1/notifications`, já autenticado. */
export function createNotificationsRouter({
  notifications,
}: {
  notifications: NotificationService;
}): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    res.json(
      await notifications.list(requireUserId(req), listNotificationsQuerySchema.parse(req.query)),
    );
  });

  router.post('/read-all', async (req, res) => {
    await notifications.markAllRead(requireUserId(req));
    res.status(204).end();
  });

  router.post('/:id/read', async (req, res) => {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) throw new NotFoundError('Notificação');
    await notifications.markRead(requireUserId(req), id.data);
    res.status(204).end();
  });

  return router;
}
