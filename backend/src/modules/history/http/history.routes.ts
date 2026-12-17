import { listTaskHistoryQuerySchema } from '@deltask/shared';
import { Router } from 'express';
import { requireUserId } from '../../../middleware/authenticate.js';
import type { HistoryService } from '../application/HistoryService.js';

/** Montado em `/api/v1/history`, já autenticado. */
export function createHistoryRouter({ history }: { history: HistoryService }): Router {
  const router = Router();
  router.get('/tasks', async (req, res) => {
    res.json(await history.list(requireUserId(req), listTaskHistoryQuerySchema.parse(req.query)));
  });
  return router;
}
