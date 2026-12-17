import {
  calendarQuerySchema,
  changeTaskStatusInputSchema,
  createTaskInputSchema,
  listTasksQuerySchema,
  updateTaskInputSchema,
} from '@deltask/shared';
import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import { requireUserId } from '../../../middleware/authenticate.js';
import { validateBody } from '../../../middleware/validate.js';
import { NotFoundError, ValidationError } from '../../../shared/errors/AppError.js';
import type { TaskService } from '../application/TaskService.js';

const idSchema = z.uuid();
const idempotencyKeySchema = z.string().regex(/^[\x21-\x7e]{1,100}$/);

/** ID malformado é tratado como inexistente (404), sem chegar ao banco. */
function taskId(req: Request): string {
  const parsed = idSchema.safeParse(req.params.id);
  if (!parsed.success) throw new NotFoundError('Tarefa');
  return parsed.data;
}

function idempotencyKey(req: Request): string | undefined {
  const header = req.get('Idempotency-Key');
  if (header === undefined) return undefined;
  const parsed = idempotencyKeySchema.safeParse(header);
  if (!parsed.success) {
    throw new ValidationError([
      { path: 'Idempotency-Key', message: 'Use de 1 a 100 caracteres ASCII visíveis' },
    ]);
  }
  return parsed.data;
}

/** Rotas de `/tasks` e `/calendar` (api.md §3), montadas em `/api/v1`. */
export function createTasksRouter({
  tasks,
  authenticate,
}: {
  tasks: TaskService;
  authenticate: RequestHandler;
}): Router {
  const router = Router();
  // Só estes caminhos exigem token; o resto de /api/v1 segue para o 404 normal.
  router.use(['/tasks', '/calendar'], authenticate);

  router.get('/tasks', async (req, res) => {
    res.json(await tasks.list(requireUserId(req), listTasksQuerySchema.parse(req.query)));
  });

  router.post('/tasks', validateBody(createTaskInputSchema), async (req, res) => {
    const { task, created } = await tasks.create(requireUserId(req), req.body, {
      idempotencyKey: idempotencyKey(req),
    });
    if (!created) res.setHeader('Idempotent-Replayed', 'true');
    res.status(created ? 201 : 200).json(task);
  });

  router.get('/tasks/:id', async (req, res) => {
    res.json(await tasks.get(requireUserId(req), taskId(req)));
  });

  router.patch('/tasks/:id', validateBody(updateTaskInputSchema), async (req, res) => {
    res.json(await tasks.update(requireUserId(req), taskId(req), req.body));
  });

  router.delete('/tasks/:id', async (req, res) => {
    await tasks.delete(requireUserId(req), taskId(req));
    res.status(204).end();
  });

  router.patch('/tasks/:id/status', validateBody(changeTaskStatusInputSchema), async (req, res) => {
    res.json(await tasks.changeStatus(requireUserId(req), taskId(req), req.body));
  });

  router.post('/tasks/:id/complete', async (req, res) => {
    res.json(await tasks.complete(requireUserId(req), taskId(req)));
  });

  router.get('/tasks/:id/history', async (req, res) => {
    res.json({ items: await tasks.history(requireUserId(req), taskId(req)) });
  });

  router.get('/calendar', async (req, res) => {
    res.json(await tasks.calendar(requireUserId(req), calendarQuerySchema.parse(req.query)));
  });

  return router;
}
