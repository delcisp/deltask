import 'dotenv/config';
import type { Express } from 'express';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { loadEnv } from '../../src/config/env.js';
import { buildContainer, type ContainerOverrides } from '../../src/container.js';
import { createPrismaClient, type Database } from '../../src/infrastructure/prisma/client.js';
import { BcryptPasswordHasher } from '../../src/infrastructure/security/PasswordHasher.js';
import type { RateLimitConfig } from '../../src/middleware/rateLimit.js';
import type { Clock } from '../../src/shared/clock.js';

export const WEB_ORIGIN = 'http://localhost:5173';

/** Relógio controlável para testar expiração e janelas de tempo. */
export class FakeClock implements Clock {
  private current = Date.now();
  now(): Date {
    return new Date(this.current);
  }
  advance(ms: number): void {
    this.current += ms;
  }
  set(date: Date | string): void {
    this.current = new Date(date).getTime();
  }
}

let sharedDb: Database | undefined;

export function testDb(): Database {
  sharedDb ??= createPrismaClient(process.env.TEST_DATABASE_URL!);
  return sharedDb;
}

export async function resetDb(): Promise<void> {
  await testDb().$executeRaw`TRUNCATE TABLE "User" CASCADE`;
}

const relaxedLimits: RateLimitConfig = {
  global: { windowMs: 60_000, limit: 10_000 },
  login: { windowMs: 60_000, limit: 1_000 },
  loginPerIp: { windowMs: 60_000, limit: 1_000 },
  register: { windowMs: 60_000, limit: 1_000 },
};

type TestAppOptions = {
  clock?: Clock;
  rateLimits?: RateLimitConfig;
  ai?: ContainerOverrides['ai'];
  assistantRateLimit?: ContainerOverrides['assistantRateLimit'];
  env?: Record<string, string>;
};

/** Container completo sobre o banco de teste (para testar jobs, além das rotas). */
export function buildTestContainer(options: TestAppOptions = {}) {
  const env = loadEnv({
    ...process.env,
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: process.env.TEST_DATABASE_URL,
    WEB_ORIGIN,
    JWT_SECRET: 'test-secret-with-at-least-thirty-two-characters!!',
    ...options.env,
  });
  return buildContainer(env, {
    db: testDb(),
    hasher: new BcryptPasswordHasher(4),
    ...(options.clock && { clock: options.clock }),
    rateLimits: options.rateLimits ?? relaxedLimits,
    // Testes nunca chamam um provedor real: sem `ai`, nenhum provedor fica configurado.
    ai: options.ai ?? { providers: new Map() },
    assistantRateLimit: options.assistantRateLimit ?? { windowMs: 60_000, limit: 1_000 },
    sleep: async () => {},
  });
}

export function buildTestApp(options: TestAppOptions = {}): Express {
  return createApp(buildTestContainer(options).appDeps);
}

export const validUser = {
  name: 'Ana Souza',
  email: 'ana@example.com',
  password: 'senhaForte1',
  timezone: 'America/Sao_Paulo',
};

/** Cadastra um usuário e devolve o access token e o cookie de refresh. */
export async function registerUser(app: Express, overrides: Partial<typeof validUser> = {}) {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ ...validUser, ...overrides })
    .expect(201);
  return {
    accessToken: res.body.accessToken as string,
    refreshCookie: extractRefreshCookie(res.headers['set-cookie']),
    user: res.body.user as { id: string; email: string },
  };
}

export function extractRefreshCookie(setCookie: string | string[] | undefined): string {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const cookie = list.find((c) => c.startsWith('dt_refresh='));
  if (!cookie) throw new Error('Cookie de refresh ausente');
  return cookie.split(';')[0]!;
}
