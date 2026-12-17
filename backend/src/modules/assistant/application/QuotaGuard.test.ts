import { describe, expect, it } from 'vitest';
import { QuotaGuard } from './QuotaGuard.js';
import { CircuitBreaker } from './CircuitBreaker.js';

class Clock {
  constructor(public current = new Date('2026-12-17T20:00:00Z')) {}
  now() {
    return this.current;
  }
}

describe('QuotaGuard', () => {
  it('reserva as chamadas estimadas antes de começar', async () => {
    const usage = { providerUsageSince: async () => ({ requests: 449, tokens: 0 }) };
    const guard = new QuotaGuard(usage, { GEMINI: { rpd: 450 } }, new Clock());
    const check = await guard.check('GEMINI', { calls: 2, tokens: 100 });
    expect(check).toMatchObject({ ok: false, reason: 'rpd' });
    // A cota do Gemini zera à meia-noite do Pacífico (08:00 UTC no inverno).
    expect(!check.ok && check.resetAt.toISOString()).toBe('2026-12-18T08:00:00.000Z');
  });

  it('limita tokens por minuto (Groq)', async () => {
    const usage = { providerUsageSince: async () => ({ requests: 1, tokens: 6000 }) };
    const guard = new QuotaGuard(usage, { GROQ: { rpm: 8, tpm: 7000 } }, new Clock());
    expect(await guard.check('GROQ', { calls: 3, tokens: 2000 })).toMatchObject({
      ok: false,
      reason: 'tpm',
    });
  });

  it('sem limite configurado, sempre passa', async () => {
    const usage = { providerUsageSince: async () => ({ requests: 10_000, tokens: 1e9 }) };
    const guard = new QuotaGuard(usage, {}, new Clock());
    expect(await guard.check('OLLAMA', { calls: 3, tokens: 1 })).toEqual({ ok: true });
  });
});

describe('CircuitBreaker', () => {
  it('abre após 5 falhas em 60 s e fecha depois de 1 minuto', () => {
    const clock = new Clock();
    const breaker = new CircuitBreaker(clock);
    for (let i = 0; i < 4; i++) breaker.recordFailure('GEMINI');
    expect(breaker.isOpen('GEMINI')).toBe(false);
    breaker.recordFailure('GEMINI');
    expect(breaker.isOpen('GEMINI')).toBe(true);
    clock.current = new Date(clock.current.getTime() + 61_000);
    expect(breaker.isOpen('GEMINI')).toBe(false);
  });
});
