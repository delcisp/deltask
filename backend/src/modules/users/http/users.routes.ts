import {
  changePasswordInputSchema,
  deleteAccountInputSchema,
  updatePreferencesInputSchema,
  updateProfileInputSchema,
} from '@deltask/shared';
import { Router, type Response } from 'express';
import { requireUserId } from '../../../middleware/authenticate.js';
import { validateBody } from '../../../middleware/validate.js';
import type { UserService } from '../application/UserService.js';

type UsersRouterDeps = {
  users: UserService;
  /** Abre uma sessão nova depois da troca de senha (as antigas são revogadas). */
  reopenSession: (userId: string, res: Response) => Promise<string>;
  /** Limpa o cookie de sessão depois de excluir a conta. */
  endSession: (res: Response) => void;
};

export function createUsersRouter({ users, reopenSession, endSession }: UsersRouterDeps): Router {
  const router = Router();

  router.get('/me', async (req, res) => {
    res.json(await users.getProfile(requireUserId(req)));
  });

  router.patch('/me', validateBody(updateProfileInputSchema), async (req, res) => {
    res.json(await users.updateProfile(requireUserId(req), req.body));
  });

  router.patch('/me/preferences', validateBody(updatePreferencesInputSchema), async (req, res) => {
    res.json(await users.updatePreferences(requireUserId(req), req.body));
  });

  router.patch('/me/password', validateBody(changePasswordInputSchema), async (req, res) => {
    const userId = requireUserId(req);
    await users.changePassword(userId, req.body);
    const accessToken = await reopenSession(userId, res);
    res.json({ accessToken });
  });

  router.delete('/me', validateBody(deleteAccountInputSchema), async (req, res) => {
    await users.deleteAccount(requireUserId(req), req.body);
    endSession(res);
    res.status(204).end();
  });

  return router;
}
