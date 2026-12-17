import { productivityQuerySchema } from '@deltask/shared';
import { Router } from 'express';
import { requireUserId } from '../../../middleware/authenticate.js';
import type { AnalyticsService } from '../application/AnalyticsService.js';

/** Montado em `/api/v1/dashboard`, já autenticado (api.md §4). */
export function createDashboardRouter({ analytics }: { analytics: AnalyticsService }): Router {
  const router = Router();

  router.get('/summary', async (req, res) => {
    res.json(await analytics.summary(requireUserId(req)));
  });

  router.get('/productivity', async (req, res) => {
    res.json(
      await analytics.productivity(requireUserId(req), productivityQuerySchema.parse(req.query)),
    );
  });

  router.get('/activity', async (req, res) => {
    res.json({ items: await analytics.activity(requireUserId(req)) });
  });

  router.get('/upcoming', async (req, res) => {
    res.json({ items: await analytics.upcoming(requireUserId(req)) });
  });

  return router;
}
