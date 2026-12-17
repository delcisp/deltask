import type { Problem } from '@deltask/shared';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly problem: Problem | null,
  ) {
    super(problem?.detail ?? problem?.title ?? `Erro ${status}`);
    this.name = 'ApiError';
  }

  /** Mensagem do primeiro erro de campo, ou o detalhe geral. */
  fieldMessage(path: string): string | undefined {
    return this.problem?.errors?.find((e) => e.path === path)?.message;
  }
}

type RequestOptions = { signal?: AbortSignal };

type SessionListener = (token: string | null) => void;

const API_BASE = '/api/v1';

/**
 * Guarda o access token só em memória (ADR-005) e renova a sessão uma única vez
 * quando várias requisições recebem 401 ao mesmo tempo.
 */
class ApiClient {
  private accessToken: string | null = null;
  private refreshing: Promise<string | null> | null = null;
  private listeners = new Set<SessionListener>();

  setAccessToken(token: string | null): void {
    this.accessToken = token;
    this.listeners.forEach((listener) => listener(token));
  }

  onSessionChange(listener: SessionListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>('GET', path);
  }
  post<T>(path: string, body?: unknown, options: RequestOptions = {}): Promise<T> {
    return this.request<T>('POST', path, body, false, options);
  }
  patch<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('PATCH', path, body);
  }
  delete<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('DELETE', path, body);
  }

  /** Tenta renovar a sessão a partir do cookie httpOnly. Retorna o novo token ou null. */
  refreshSession(): Promise<string | null> {
    this.refreshing ??= this.doRefresh().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async doRefresh(): Promise<string | null> {
    const run = async () => {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (res.status === 401 || res.status === 403) {
        // Sessão realmente inválida: encerra.
        this.setAccessToken(null);
        return null;
      }
      if (!res.ok) {
        // Erro transitório (429, 5xx): mantém a sessão e deixa a chamada falhar.
        throw new ApiError(res.status, await res.json().catch(() => null));
      }
      const { accessToken } = (await res.json()) as { accessToken: string };
      this.setAccessToken(accessToken);
      return accessToken;
    };
    // Coordena abas diferentes, para não apresentar o mesmo refresh duas vezes.
    if (typeof navigator !== 'undefined' && navigator.locks) {
      return navigator.locks.request('deltask-refresh', run);
    }
    return run();
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    retried = false,
    options: RequestOptions = {},
  ): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const sentToken = this.accessToken;
    if (sentToken) headers.Authorization = `Bearer ${sentToken}`;

    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: options.signal,
    });

    if (res.status === 401 && !retried && !path.startsWith('/auth/')) {
      // Se outra requisição já renovou o token enquanto esta estava em voo, só repete.
      const token =
        this.accessToken && this.accessToken !== sentToken
          ? this.accessToken
          : await this.refreshSession();
      if (token) return this.request<T>(method, path, body, true, options);
    }

    if (!res.ok) {
      const problem = await res.json().catch(() => null);
      throw new ApiError(res.status, problem as Problem | null);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }
}

export const api = new ApiClient();
