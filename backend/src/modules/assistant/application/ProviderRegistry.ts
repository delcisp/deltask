import type { AiProviderId, ProviderStatus } from '@deltask/shared';
import type { Clock } from '../../../shared/clock.js';
import type { CircuitBreaker } from './CircuitBreaker.js';
import type { LlmProvider, ProviderCapabilities } from './ports/LlmProvider.js';
import type { QuotaGuard } from './QuotaGuard.js';

const CAPS_TTL_MS = 60_000;

const PRIVACY: Partial<Record<AiProviderId, string>> = {
  GEMINI:
    'No plano gratuito do Gemini, o Google pode usar o conteúdo enviado para melhorar os produtos dele. Não use dados sensíveis reais.',
  GROQ: 'Confira os termos de uso de dados do Groq antes de usar com dados reais.',
};

export type RegistryConfig = { defaultId?: AiProviderId; fallbackId?: AiProviderId };

export type Candidate = { provider: LlmProvider; id: AiProviderId; isFallback: boolean };

/**
 * Provedores configurados no servidor (ai-providers.md §3). Escolha: preferência do usuário →
 * `AI_PROVIDER`; `AI_FALLBACK_PROVIDER` entra quando o principal não pode responder.
 */
export class ProviderRegistry {
  private readonly caps = new Map<AiProviderId, { value: ProviderCapabilities; at: number }>();

  constructor(
    private readonly providers: Map<AiProviderId, LlmProvider>,
    private readonly config: RegistryConfig,
    private readonly breaker: CircuitBreaker,
    private readonly quota: QuotaGuard,
    private readonly clock: Clock,
  ) {}

  get configured(): AiProviderId[] {
    return [...this.providers.keys()];
  }

  get(id: AiProviderId): LlmProvider | undefined {
    return this.providers.get(id);
  }

  /** Preferência válida do usuário ou o padrão do servidor. */
  primaryFor(preference: AiProviderId | null): AiProviderId | undefined {
    if (preference && this.providers.has(preference)) return preference;
    if (this.config.defaultId && this.providers.has(this.config.defaultId))
      return this.config.defaultId;
    return this.providers.keys().next().value;
  }

  candidates(preference: AiProviderId | null): Candidate[] {
    const primary = this.primaryFor(preference);
    const list: Candidate[] = [];
    if (primary)
      list.push({ provider: this.providers.get(primary)!, id: primary, isFallback: false });
    const fallback = this.config.fallbackId;
    if (fallback && fallback !== primary && this.providers.has(fallback)) {
      list.push({ provider: this.providers.get(fallback)!, id: fallback, isFallback: true });
    }
    return list;
  }

  async capabilities(id: AiProviderId, fresh = false): Promise<ProviderCapabilities> {
    const cached = this.caps.get(id);
    const now = this.clock.now().getTime();
    if (!fresh && cached && now - cached.at < CAPS_TTL_MS) return cached.value;
    const provider = this.providers.get(id);
    if (!provider) return { online: false, supportsTools: false, reason: 'Não configurado' };
    const value = await provider
      .capabilities(AbortSignal.timeout(8_000))
      .catch((): ProviderCapabilities => ({
        online: false,
        supportsTools: false,
        reason: 'Falha ao verificar',
      }));
    this.caps.set(id, { value, at: now });
    return value;
  }

  /** Esquece o cache depois de uma falha, para a próxima verificação ser real. */
  invalidate(id: AiProviderId): void {
    this.caps.delete(id);
  }

  isOpen(id: AiProviderId): boolean {
    return this.breaker.isOpen(id);
  }

  async status(preference: AiProviderId | null): Promise<ProviderStatus[]> {
    const primary = this.primaryFor(preference);
    return Promise.all(
      [...this.providers.entries()].map(async ([id, provider]) => {
        const caps = await this.capabilities(id);
        const open = this.breaker.isOpen(id);
        const available = caps.online && caps.supportsTools && !open;
        return {
          id,
          model: provider.model,
          available,
          supportsTools: caps.online ? caps.supportsTools : null,
          isDefault: id === primary,
          isFallback: id === this.config.fallbackId && id !== primary,
          reason: open
            ? 'Muitas falhas seguidas; nova tentativa em 1 minuto'
            : (caps.reason ?? null),
          privacyNote: PRIVACY[id] ?? null,
          quotaToday: await this.quota.usedToday(id),
        };
      }),
    );
  }
}
