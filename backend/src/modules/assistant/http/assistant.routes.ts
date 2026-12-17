import {
  createConversationInputSchema,
  listConversationsQuerySchema,
  listMessagesQuerySchema,
  listRunsQuerySchema,
  renameConversationInputSchema,
  sendMessageInputSchema,
} from '@deltask/shared';
import { rateLimit } from 'express-rate-limit';
import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import { requireUserId } from '../../../middleware/authenticate.js';
import { validateBody } from '../../../middleware/validate.js';
import { AppError, NotFoundError } from '../../../shared/errors/AppError.js';
import type { AssistantService } from '../application/AssistantService.js';

const idSchema = z.uuid();

function param(req: Request, resource: string): string {
  const parsed = idSchema.safeParse(req.params.id);
  if (!parsed.success) throw new NotFoundError(resource);
  return parsed.data;
}

export type AssistantRateLimit = { windowMs: number; limit: number };

/** 10 mensagens por minuto por usuário (ai-agents.md §8). */
function messageLimiter(config: AssistantRateLimit): RequestHandler {
  return rateLimit({
    ...config,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => `assistant:${requireUserId(req)}`,
    handler: (_req, _res, next) =>
      next(
        new AppError(
          429,
          'RATE_LIMITED',
          'Muitas mensagens',
          'Espere um minuto antes de mandar outra mensagem.',
        ),
      ),
  });
}

/** Montado em `/api/v1/assistant`, já autenticado (api.md §7). */
export function createAssistantRouter({
  assistant,
  messageRateLimit,
}: {
  assistant: AssistantService;
  messageRateLimit: AssistantRateLimit;
}): Router {
  const router = Router();

  router.get('/providers', async (req, res) => {
    res.json(await assistant.providers(requireUserId(req)));
  });

  router.get('/conversations', async (req, res) => {
    res.json(
      await assistant.listConversations(
        requireUserId(req),
        listConversationsQuerySchema.parse(req.query),
      ),
    );
  });

  router.post('/conversations', validateBody(createConversationInputSchema), async (req, res) => {
    res.status(201).json(await assistant.createConversation(requireUserId(req), req.body.title));
  });

  router.patch(
    '/conversations/:id',
    validateBody(renameConversationInputSchema),
    async (req, res) => {
      res.json(
        await assistant.renameConversation(
          requireUserId(req),
          param(req, 'Conversa'),
          req.body.title,
        ),
      );
    },
  );

  router.delete('/conversations/:id', async (req, res) => {
    await assistant.deleteConversation(requireUserId(req), param(req, 'Conversa'));
    res.status(204).end();
  });

  router.get('/conversations/:id/messages', async (req, res) => {
    res.json(
      await assistant.listMessages(
        requireUserId(req),
        param(req, 'Conversa'),
        listMessagesQuerySchema.parse(req.query),
      ),
    );
  });

  router.post(
    '/conversations/:id/messages',
    messageLimiter(messageRateLimit),
    validateBody(sendMessageInputSchema),
    async (req, res) => {
      // Cliente desistiu: interrompe a chamada ao provedor (ai-agents.md §8).
      const controller = new AbortController();
      res.on('close', () => {
        if (!res.writableFinished) controller.abort();
      });
      res.json(
        await assistant.sendMessage(
          requireUserId(req),
          param(req, 'Conversa'),
          req.body.content,
          controller.signal,
        ),
      );
    },
  );

  router.post('/pending-actions/:id/confirm', async (req, res) => {
    res.json(await assistant.confirm(requireUserId(req), param(req, 'Ação')));
  });

  router.post('/pending-actions/:id/reject', async (req, res) => {
    await assistant.reject(requireUserId(req), param(req, 'Ação'));
    res.status(204).end();
  });

  router.get('/runs', async (req, res) => {
    res.json(await assistant.listRuns(requireUserId(req), listRunsQuerySchema.parse(req.query)));
  });

  router.get('/runs/:id', async (req, res) => {
    res.json(await assistant.getRun(requireUserId(req), param(req, 'Execução')));
  });

  return router;
}
