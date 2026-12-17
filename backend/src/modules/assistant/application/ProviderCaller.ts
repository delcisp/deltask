import type { AiProviderId } from '@deltask/shared';
import type { AssistantRepository } from './AssistantRepository.js';
import type { CircuitBreaker } from './CircuitBreaker.js';
import {
  LlmProviderError,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
} from './ports/LlmProvider.js';
import type { LlmPurpose } from './tools/types.js';

const MAX_RETRIES = 2;
const MAX_RETRY_AFTER_MS = 10_000;

export type CallStats = { calls: number; inputTokens: number; outputTokens: number };

export type Sleep = (ms: number, signal: AbortSignal) => Promise<void>;

export const realSleep: Sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });

/**
 * Chama o provedor com as políticas de ai-agents.md §8: 2 retentativas com backoff em falhas
 * temporárias, `retry-after` respeitado uma vez em 429, circuit breaker e uma linha de
 * `LlmUsage` por tentativa.
 */
export class ProviderCaller {
  readonly stats: CallStats = { calls: 0, inputTokens: 0, outputTokens: 0 };

  constructor(
    private readonly deps: {
      repo: Pick<AssistantRepository, 'recordUsage'>;
      breaker: CircuitBreaker;
      sleep: Sleep;
    },
    private readonly meta: { userId: string; runId: string; conversationId: string },
  ) {}

  async call(
    provider: LlmProvider,
    id: AiProviderId,
    purpose: LlmPurpose,
    req: LlmRequest,
    signal: AbortSignal,
  ): Promise<LlmResponse> {
    let waitedForRateLimit = false;
    for (let attempt = 0; ; attempt++) {
      const started = Date.now();
      try {
        const res = await provider.generate(req, signal);
        this.deps.breaker.recordSuccess(id);
        await this.record(id, provider.model, purpose, started, 'ok', res.usage);
        return res;
      } catch (error) {
        if (signal.aborted) {
          // A chamada pode ter chegado ao provedor: conta para a cota e para as estatísticas.
          await this.record(id, provider.model, purpose, started, 'error');
          throw error;
        }
        const err =
          error instanceof LlmProviderError
            ? error
            : new LlmProviderError('unavailable', 'Falha inesperada ao chamar o modelo');
        await this.record(
          id,
          provider.model,
          purpose,
          started,
          err.kind === 'rate_limited'
            ? 'rate_limited'
            : err.kind === 'timeout'
              ? 'timeout'
              : 'error',
        );
        if (err.kind === 'unavailable' || err.kind === 'timeout')
          this.deps.breaker.recordFailure(id);
        if (
          err.kind === 'rate_limited' &&
          !waitedForRateLimit &&
          err.retryAfterMs !== undefined &&
          err.retryAfterMs <= MAX_RETRY_AFTER_MS
        ) {
          waitedForRateLimit = true;
          await this.deps.sleep(err.retryAfterMs, signal);
          continue;
        }
        // Timeout não repete: uma chamada lenta repetida dobraria a espera do usuário.
        if (err.kind === 'unavailable' && attempt < MAX_RETRIES) {
          await this.deps.sleep(500 * 3 ** attempt, signal);
          continue;
        }
        throw err;
      }
    }
  }

  private async record(
    provider: AiProviderId,
    model: string,
    purpose: LlmPurpose,
    started: number,
    status: 'ok' | 'rate_limited' | 'error' | 'timeout',
    usage = { inputTokens: 0, outputTokens: 0 },
  ) {
    this.stats.calls++;
    this.stats.inputTokens += usage.inputTokens;
    this.stats.outputTokens += usage.outputTokens;
    await this.deps.repo.recordUsage({
      ...this.meta,
      provider,
      model,
      purpose,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      latencyMs: Date.now() - started,
      status,
    });
  }
}
