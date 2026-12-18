import type { Env } from './config/env.js';
import type { AppDeps } from './app.js';
import { defaultRateLimits, type RateLimitConfig } from './middleware/rateLimit.js';
import { createPrismaClient, type Database } from './infrastructure/prisma/client.js';
import {
  BcryptPasswordHasher,
  type PasswordHasher,
} from './infrastructure/security/PasswordHasher.js';
import { JoseAccessTokenService } from './infrastructure/security/TokenService.js';
import { createLogger } from './shared/logger.js';
import { RETENTION_DAYS, RetentionJob } from './jobs/RetentionJob.js';
import { systemClock, type Clock } from './shared/clock.js';
import { AuthService, PrismaRefreshTokenRepository, SessionService } from './modules/auth/index.js';
import { AnalyticsService, PrismaAnalyticsRepository } from './modules/analytics/index.js';
import { HistoryService, PrismaHistoryRepository } from './modules/history/index.js';
import {
  NotificationScheduler,
  NotificationService,
  PrismaNotificationRepository,
} from './modules/notifications/index.js';
import { PrismaTaskRepository, TaskService } from './modules/tasks/index.js';
import {
  AssistantService,
  CircuitBreaker,
  PrismaAssistantRepository,
  ProviderRegistry,
  QuotaGuard,
  ToolRegistry,
  buildProviders,
  createToolDefinitions,
  type AssistantRateLimit,
  type LlmProvider,
} from './modules/assistant/index.js';
import type { AiProviderId } from '@deltask/shared';
import { DEFAULT_TIMEZONE, PrismaUserRepository, UserService } from './modules/users/index.js';

export type ContainerOverrides = Partial<{
  db: Database;
  clock: Clock;
  hasher: PasswordHasher;
  rateLimits: RateLimitConfig;
  /** Provedores de IA no lugar dos reais (testes usam o FakeLlmProvider). */
  ai: {
    providers: Map<AiProviderId, LlmProvider>;
    defaultId?: AiProviderId;
    fallbackId?: AiProviderId;
  };
  assistantRateLimit: AssistantRateLimit;
  sleep: (ms: number, signal: AbortSignal) => Promise<void>;
}>;

/** Composition root (ADR-002): o único lugar que conhece as implementações concretas. */
export function buildContainer(env: Env, overrides: ContainerOverrides = {}) {
  const logger = createLogger(env.LOG_LEVEL);
  const db = overrides.db ?? createPrismaClient(env.DATABASE_URL);
  const clock = overrides.clock ?? systemClock;
  const hasher = overrides.hasher ?? new BcryptPasswordHasher();

  const accessTokens = new JoseAccessTokenService({
    secret: env.JWT_SECRET,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    ttlSeconds: env.ACCESS_TOKEN_TTL_SECONDS,
  });

  const userRepository = new PrismaUserRepository(db);
  const sessionService = new SessionService(
    new PrismaRefreshTokenRepository(db),
    accessTokens,
    clock,
    { refreshTtlDays: env.REFRESH_TOKEN_TTL_DAYS },
  );
  const authService = new AuthService(userRepository, hasher, sessionService);
  const userService = new UserService(userRepository, hasher, sessionService);
  const timeZoneOf = async (userId: string) => {
    const user = await userRepository.findById(userId);
    return user?.timezone ?? DEFAULT_TIMEZONE;
  };
  const taskService = new TaskService(new PrismaTaskRepository(db), clock, timeZoneOf);
  const historyService = new HistoryService(new PrismaHistoryRepository(db), timeZoneOf);
  const analyticsService = new AnalyticsService(
    new PrismaAnalyticsRepository(db),
    clock,
    timeZoneOf,
    (userId) => historyService.recent(userId),
  );
  const notificationRepository = new PrismaNotificationRepository(db);
  const notificationService = new NotificationService(notificationRepository, clock);
  const notificationScheduler = new NotificationScheduler(notificationRepository, clock, logger);

  const assistantRepository = new PrismaAssistantRepository(db);
  const ai = overrides.ai ?? buildProviders(env);
  const quota = new QuotaGuard(
    assistantRepository,
    {
      GEMINI: { rpm: env.AI_GEMINI_RPM, rpd: env.AI_GEMINI_RPD },
      GROQ: { rpm: env.AI_GROQ_RPM, rpd: env.AI_GROQ_RPD, tpm: env.AI_GROQ_TPM },
    },
    clock,
  );
  const breaker = new CircuitBreaker(clock);
  const assistantService = new AssistantService({
    repo: assistantRepository,
    registry: new ProviderRegistry(
      ai.providers,
      { defaultId: ai.defaultId, fallbackId: ai.fallbackId },
      breaker,
      quota,
      clock,
    ),
    quota,
    breaker,
    tools: new ToolRegistry(
      createToolDefinitions({ tasks: taskService, analytics: analyticsService }),
    ),
    tasks: taskService,
    clock,
    logger,
    userSettings: async (userId) => {
      const user = await userRepository.findById(userId);
      return { timezone: user?.timezone ?? DEFAULT_TIMEZONE, aiProvider: user?.aiProvider ?? null };
    },
    notify: (data) => notificationService.notify(data),
    config: {
      userMessagesPerDay: env.AI_USER_MESSAGES_PER_DAY,
      toolStrategy: env.AI_TOOL_STRATEGY,
    },
    sleep: overrides.sleep,
  });

  const appDeps: AppDeps = {
    logger,
    webOrigin: env.WEB_ORIGIN,
    trustProxy: env.TRUST_PROXY,
    webDir: env.WEB_DIST_DIR,
    secureCookies: env.COOKIE_SECURE,
    enableSwagger: env.NODE_ENV !== 'production' || env.ENABLE_SWAGGER,
    rateLimits: overrides.rateLimits ?? defaultRateLimits,
    accessTokens,
    authService,
    sessionService,
    userService,
    taskService,
    analyticsService,
    notificationService,
    historyService,
    assistantService,
    assistantRateLimit: overrides.assistantRateLimit ?? { windowMs: 60_000, limit: 10 },
  };

  const retentionJob = new RetentionJob(
    [
      {
        name: 'tarefasExcluidas',
        run: () => taskService.purgeDeleted(RETENTION_DAYS.deletedTasks),
      },
      {
        name: 'notificacoesLidas',
        run: () => notificationService.purgeRead(RETENTION_DAYS.readNotifications),
      },
      {
        name: 'historicoDoAssistente',
        run: () => assistantService.purgeHistory(RETENTION_DAYS.agentHistory),
      },
    ],
    logger,
  );

  return { db, logger, appDeps, notificationScheduler, retentionJob };
}
