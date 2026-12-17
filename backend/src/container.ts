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
import { DEFAULT_TIMEZONE, PrismaUserRepository, UserService } from './modules/users/index.js';

export type ContainerOverrides = Partial<{
  db: Database;
  clock: Clock;
  hasher: PasswordHasher;
  rateLimits: RateLimitConfig;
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

  const appDeps: AppDeps = {
    logger,
    webOrigin: env.WEB_ORIGIN,
    trustProxy: env.TRUST_PROXY,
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
  };

  return { db, logger, appDeps, notificationScheduler };
}
