import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { Logger } from 'pino';
import swaggerUi from 'swagger-ui-express';
import { buildOpenApiDocument } from './docs/openapi.js';
import { createAuthenticate } from './middleware/authenticate.js';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requireSameOrigin } from './middleware/originCheck.js';
import { createRateLimiters, type RateLimitConfig } from './middleware/rateLimit.js';
import { requestId } from './middleware/requestId.js';
import { createWebBundle } from './middleware/serveWeb.js';
import type { AccessTokenService } from './infrastructure/security/TokenService.js';
import {
  clearRefreshCookie,
  createAuthRouter,
  setRefreshCookie,
  type AuthService,
  type SessionService,
} from './modules/auth/index.js';
import { createDashboardRouter, type AnalyticsService } from './modules/analytics/index.js';
import { createHistoryRouter, type HistoryService } from './modules/history/index.js';
import {
  createNotificationsRouter,
  type NotificationService,
} from './modules/notifications/index.js';
import { createTasksRouter, type TaskService } from './modules/tasks/index.js';
import { createUsersRouter, type UserService } from './modules/users/index.js';
import {
  createAssistantRouter,
  type AssistantRateLimit,
  type AssistantService,
} from './modules/assistant/index.js';

export type AppDeps = {
  logger: Logger;
  webOrigin: string;
  trustProxy: number;
  secureCookies: boolean;
  enableSwagger: boolean;
  rateLimits: RateLimitConfig;
  accessTokens: AccessTokenService;
  authService: AuthService;
  sessionService: SessionService;
  userService: UserService;
  taskService: TaskService;
  analyticsService: AnalyticsService;
  notificationService: NotificationService;
  historyService: HistoryService;
  assistantService: AssistantService;
  assistantRateLimit: AssistantRateLimit;
  /** Pasta com o build do frontend. Se definida, a API também serve a SPA (ADR-017). */
  webDir?: string;
};

/** Monta o Express a partir das dependências. Os testes injetam as suas. */
export function createApp(deps: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', deps.trustProxy);

  const limiters = createRateLimiters(deps.rateLimits);
  const authenticate = createAuthenticate(deps.accessTokens);
  const cookies = { secure: deps.secureCookies };
  const web = deps.webDir ? createWebBundle(deps.webDir) : undefined;

  app.use(requestId);
  app.use(
    pinoHttp({
      logger: deps.logger,
      genReqId: (req) => (req as express.Request).requestId ?? 'unknown',
      autoLogging: { ignore: (req) => req.url === '/api/v1/health' },
    }),
  );
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", ...(web?.scriptHashes ?? [])],
          imgSrc: ["'self'", 'data:'],
          frameAncestors: ["'none'"],
        },
      },
    }),
  );
  app.use(cors({ origin: deps.webOrigin, credentials: true }));
  // Arquivos do frontend antes do limite global: carregar a página não gasta a cota da API.
  if (web) app.use(web.router);
  app.use(limiters.global);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/api/v1/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use(
    '/api/v1/auth',
    createAuthRouter({
      auth: deps.authService,
      cookies,
      limiters,
      sameOrigin: requireSameOrigin(deps.webOrigin),
    }),
  );
  app.use(
    '/api/v1/users',
    authenticate,
    createUsersRouter({
      users: deps.userService,
      reopenSession: async (userId, res) => {
        const session = await deps.sessionService.open(userId);
        setRefreshCookie(res, session.refreshToken, session.refreshExpiresAt, cookies);
        return session.accessToken;
      },
      endSession: (res) => clearRefreshCookie(res, cookies),
    }),
  );

  app.use('/api/v1', createTasksRouter({ tasks: deps.taskService, authenticate }));
  app.use(
    '/api/v1/dashboard',
    authenticate,
    createDashboardRouter({ analytics: deps.analyticsService }),
  );
  app.use(
    '/api/v1/notifications',
    authenticate,
    createNotificationsRouter({ notifications: deps.notificationService }),
  );
  app.use('/api/v1/history', authenticate, createHistoryRouter({ history: deps.historyService }));
  app.use(
    '/api/v1/assistant',
    authenticate,
    createAssistantRouter({
      assistant: deps.assistantService,
      messageRateLimit: deps.assistantRateLimit,
    }),
  );

  if (deps.enableSwagger) {
    const document = buildOpenApiDocument();
    app.get('/api/docs.json', (_req, res) => {
      res.json(document);
    });
    // O Swagger UI carrega scripts próprios (sem inline), então funciona com a CSP global.
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(document));
  }

  app.use(notFoundHandler);
  app.use(createErrorHandler(deps.logger));
  return app;
}
