import { ipKeyGenerator, rateLimit, type RateLimitRequestHandler } from 'express-rate-limit';
import { AppError } from '../shared/errors/AppError.js';

export type RateLimitConfig = {
  global: { windowMs: number; limit: number };
  login: { windowMs: number; limit: number };
  /** Teto de falhas de login por IP, contra password spraying com vários e-mails. */
  loginPerIp: { windowMs: number; limit: number };
  register: { windowMs: number; limit: number };
};

export const defaultRateLimits: RateLimitConfig = {
  global: { windowMs: 15 * 60_000, limit: 300 },
  login: { windowMs: 15 * 60_000, limit: 5 },
  loginPerIp: { windowMs: 15 * 60_000, limit: 30 },
  register: { windowMs: 60 * 60_000, limit: 10 },
};

function tooMany(): AppError {
  return new AppError(
    429,
    'RATE_LIMITED',
    'Muitas requisições',
    'Aguarde um pouco e tente de novo.',
  );
}

function limiter(
  options: { windowMs: number; limit: number },
  extra: Partial<Parameters<typeof rateLimit>[0]> = {},
): RateLimitRequestHandler {
  return rateLimit({
    ...options,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(tooMany()),
    ...extra,
  });
}

export function createRateLimiters(config: RateLimitConfig) {
  return {
    global: limiter(config.global),
    register: limiter(config.register),
    loginPerIp: limiter(config.loginPerIp, { skipSuccessfulRequests: true }),
    /** Conta só falhas, por IP + e-mail (security.md §4). */
    login: limiter(config.login, {
      skipSuccessfulRequests: true,
      keyGenerator: (req) => {
        const email =
          typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        // ipKeyGenerator agrupa IPv6 por sub-rede, para não burlar o limite trocando de endereço.
        return `${ipKeyGenerator(req.ip ?? 'unknown')}|${email}`;
      },
    }),
  };
}
