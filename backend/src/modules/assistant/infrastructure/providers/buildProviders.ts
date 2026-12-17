import type { AiProviderId } from '@deltask/shared';
import type { Env } from '../../../../config/env.js';
import type { LlmProvider } from '../../application/ports/LlmProvider.js';
import { GeminiProvider } from './GeminiProvider.js';
import { GroqProvider } from './GroqProvider.js';
import { OllamaProvider } from './OllamaProvider.js';

const ID: Record<'ollama' | 'gemini' | 'groq', AiProviderId> = {
  ollama: 'OLLAMA',
  gemini: 'GEMINI',
  groq: 'GROQ',
};

/**
 * Monta só os provedores configurados (ai-providers.md §3). O Ollama não precisa de chave:
 * entra quando é o padrão ou o fallback. Gemini e Groq entram quando têm chave.
 */
export function buildProviders(env: Env): {
  providers: Map<AiProviderId, LlmProvider>;
  defaultId?: AiProviderId;
  fallbackId?: AiProviderId;
} {
  const providers = new Map<AiProviderId, LlmProvider>();
  const wanted = new Set([env.AI_PROVIDER, env.AI_FALLBACK_PROVIDER]);
  if (wanted.has('ollama')) {
    providers.set(
      'OLLAMA',
      new OllamaProvider({
        baseUrl: env.OLLAMA_BASE_URL.replace(/\/$/, ''),
        model: env.OLLAMA_MODEL,
        numCtx: env.OLLAMA_NUM_CTX,
        keepAlive: env.OLLAMA_KEEP_ALIVE,
        timeoutMs: env.OLLAMA_TIMEOUT_MS,
      }),
    );
  }
  if (env.GEMINI_API_KEY) {
    providers.set(
      'GEMINI',
      new GeminiProvider({ apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL }),
    );
  }
  if (env.GROQ_API_KEY) {
    providers.set('GROQ', new GroqProvider({ apiKey: env.GROQ_API_KEY, model: env.GROQ_MODEL }));
  }
  return {
    providers,
    defaultId: env.AI_PROVIDER && ID[env.AI_PROVIDER],
    fallbackId: env.AI_FALLBACK_PROVIDER && ID[env.AI_FALLBACK_PROVIDER],
  };
}
