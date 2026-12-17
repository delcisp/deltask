import type { AiProviderId } from '@deltask/shared';
import type { Clock } from '../../../shared/clock.js';
import { addDays, dateInTimeZone, startOfDayInTimeZone } from '../../../shared/time.js';
import type { AssistantRepository } from './AssistantRepository.js';

export type QuotaLimits = { rpm?: number; rpd?: number; tpm?: number };

export type QuotaCheck = { ok: true } | { ok: false; reason: 'rpm' | 'rpd' | 'tpm'; resetAt: Date };

/** O Gemini zera a cota diária à meia-noite do Pacífico; os demais, em UTC. */
const RESET_TIME_ZONE: Record<AiProviderId, string> = {
  GEMINI: 'America/Los_Angeles',
  GROQ: 'UTC',
  OLLAMA: 'UTC',
};

/**
 * Cotas locais por provedor (ai-agents.md §8), contadas a partir de `LlmUsage`: sobrevivem a
 * reinícios sem estado em memória. Reserva as chamadas estimadas da execução inteira antes de
 * começar, para não estourar a cota no meio de uma resposta. `0` ou ausente = sem limite.
 */
export class QuotaGuard {
  constructor(
    private readonly usage: Pick<AssistantRepository, 'providerUsageSince'>,
    private readonly limits: Partial<Record<AiProviderId, QuotaLimits>>,
    private readonly clock: Clock,
  ) {}

  limitsOf(provider: AiProviderId): QuotaLimits {
    return this.limits[provider] ?? {};
  }

  dayStart(provider: AiProviderId, now = this.clock.now()): Date {
    const zone = RESET_TIME_ZONE[provider];
    return startOfDayInTimeZone(dateInTimeZone(now, zone), zone);
  }

  async check(
    provider: AiProviderId,
    estimate: { calls: number; tokens: number },
  ): Promise<QuotaCheck> {
    const { rpm, rpd, tpm } = this.limitsOf(provider);
    const now = this.clock.now();
    if (rpd) {
      const start = this.dayStart(provider, now);
      const day = await this.usage.providerUsageSince(provider, start);
      if (day.requests + estimate.calls > rpd) {
        const zone = RESET_TIME_ZONE[provider];
        const next = startOfDayInTimeZone(addDays(dateInTimeZone(now, zone), 1), zone);
        return { ok: false, reason: 'rpd', resetAt: next };
      }
    }
    if (rpm || tpm) {
      const minute = await this.usage.providerUsageSince(
        provider,
        new Date(now.getTime() - 60_000),
      );
      const resetAt = new Date(now.getTime() + 60_000);
      if (rpm && minute.requests + estimate.calls > rpm)
        return { ok: false, reason: 'rpm', resetAt };
      if (tpm && minute.tokens + estimate.tokens > tpm)
        return { ok: false, reason: 'tpm', resetAt };
    }
    return { ok: true };
  }

  async usedToday(provider: AiProviderId): Promise<{ used: number; limit: number | null }> {
    const day = await this.usage.providerUsageSince(provider, this.dayStart(provider));
    return { used: day.requests, limit: this.limitsOf(provider).rpd || null };
  }
}
