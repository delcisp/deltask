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
import { PrismaUserRepository, UserService } from './modules/users/index.js';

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

  const appDeps: AppDeps = {
    logger,
    webOrigin: env.WEB_ORIGIN,
    trustProxy: env.TRUST_PROXY,
    secureCookies: env.NODE_ENV === 'production',
    enableSwagger: env.NODE_ENV !== 'production' || env.ENABLE_SWAGGER,
    rateLimits: overrides.rateLimits ?? defaultRateLimits,
    accessTokens,
    authService,
    sessionService,
    userService,
  };

  return { db, logger, appDeps };
}
