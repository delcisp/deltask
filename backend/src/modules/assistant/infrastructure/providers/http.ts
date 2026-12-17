import { LlmProviderError } from '../../application/ports/LlmProvider.js';

export type FetchLike = typeof fetch;

/**
 * POST/GET JSON com timeout e classificação de erro. Junta o `signal` do chamador (cliente que
 * desistiu, prazo total da execução) com o timeout da chamada.
 */
export async function requestJson<T>(
  fetchImpl: FetchLike,
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: unknown },
  options: { timeoutMs: number; signal?: AbortSignal; provider: string },
): Promise<T> {
  const timeout = AbortSignal.timeout(options.timeoutMs);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: init.method ?? 'POST',
      headers: { 'content-type': 'application/json', ...init.headers },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal,
    });
  } catch (error) {
    if (timeout.aborted) {
      throw new LlmProviderError('timeout', `${options.provider} não respondeu a tempo`);
    }
    if (options.signal?.aborted) throw error;
    throw new LlmProviderError('unavailable', `${options.provider} está fora do ar ou inacessível`);
  }
  if (!res.ok) throw await classify(res, options.provider);
  try {
    return (await res.json()) as T;
  } catch {
    throw new LlmProviderError('unavailable', `${options.provider} devolveu uma resposta inválida`);
  }
}

async function classify(res: Response, provider: string): Promise<LlmProviderError> {
  // O corpo de erro pode ecoar parte da requisição; guardamos só um trecho curto.
  const detail = (await res.text().catch(() => '')).slice(0, 200).replace(/\s+/g, ' ');
  if (res.status === 429) {
    return new LlmProviderError(
      'rate_limited',
      `Cota do ${provider} esgotada`,
      retryAfter(res.headers.get('retry-after')),
    );
  }
  if (res.status === 401 || res.status === 403) {
    return new LlmProviderError('auth', `Chave do ${provider} recusada (${res.status})`);
  }
  if (res.status >= 500) {
    return new LlmProviderError('unavailable', `${provider} com erro ${res.status}`);
  }
  return new LlmProviderError(
    'bad_request',
    `${provider} recusou o pedido (${res.status}): ${detail}`,
  );
}

export function retryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(header);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

/** Alguns modelos devolvem os argumentos como string JSON; outros, como objeto. */
export function parseArgs(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw ?? {};
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return { __invalidJson: raw.slice(0, 200) };
  }
}

let counter = 0;
export function callId(prefix: string): string {
  counter = (counter + 1) % 1_000_000;
  return `${prefix}_${Date.now().toString(36)}_${counter}`;
}
