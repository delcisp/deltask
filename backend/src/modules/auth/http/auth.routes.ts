import { loginInputSchema, registerInputSchema } from '@deltask/shared';
import { Router, type RequestHandler } from 'express';
import { UnauthorizedError } from '../../../shared/errors/AppError.js';
import { validateBody } from '../../../middleware/validate.js';
import type { AuthService } from '../application/AuthService.js';
import {
  clearRefreshCookie,
  readRefreshCookie,
  setRefreshCookie,
  type CookieSettings,
} from './sessionCookie.js';

type AuthRouterDeps = {
  auth: AuthService;
  cookies: CookieSettings;
  limiters: { login: RequestHandler; loginPerIp: RequestHandler; register: RequestHandler };
  sameOrigin: RequestHandler;
};

export function createAuthRouter({ auth, cookies, limiters, sameOrigin }: AuthRouterDeps): Router {
  const router = Router();

  router.post(
    '/register',
    limiters.register,
    validateBody(registerInputSchema),
    async (req, res) => {
      const { user, session } = await auth.register(req.body);
      setRefreshCookie(res, session.refreshToken, session.refreshExpiresAt, cookies);
      res.status(201).json({ user, accessToken: session.accessToken });
    },
  );

  router.post(
    '/login',
    limiters.loginPerIp,
    limiters.login,
    validateBody(loginInputSchema),
    async (req, res) => {
      const { user, session } = await auth.login(req.body);
      setRefreshCookie(res, session.refreshToken, session.refreshExpiresAt, cookies);
      res.json({ user, accessToken: session.accessToken });
    },
  );

  router.post('/refresh', sameOrigin, async (req, res) => {
    const token = readRefreshCookie(req);
    if (!token) throw new UnauthorizedError('MISSING_REFRESH_TOKEN', 'Sessão não encontrada');
    try {
      const session = await auth.refresh(token);
      setRefreshCookie(res, session.refreshToken, session.refreshExpiresAt, cookies);
      res.json({ accessToken: session.accessToken });
    } catch (error) {
      clearRefreshCookie(res, cookies);
      throw error;
    }
  });

  router.post('/logout', sameOrigin, async (req, res) => {
    const token = readRefreshCookie(req);
    if (token) await auth.logout(token);
    clearRefreshCookie(res, cookies);
    res.status(204).end();
  });

  return router;
}
