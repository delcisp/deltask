import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from './apiClient';

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('apiClient', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    api.setAccessToken(null);
  });

  it('envia o access token e converte erros RFC 9457 em ApiError', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json(422, {
        status: 422,
        code: 'VALIDATION_ERROR',
        title: 'Dados inválidos',
        type: 'x',
        errors: [{ path: 'title', message: 'Obrigatório' }],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    api.setAccessToken('token-1');

    const error = await api.post('/tasks', {}).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).fieldMessage('title')).toBe('Obrigatório');
    expect(fetchMock.mock.calls[0]![1].headers.Authorization).toBe('Bearer token-1');
  });

  it('em 401, renova a sessão uma única vez para requisições simultâneas e repete', async () => {
    let refreshCalls = 0;
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/auth/refresh')) {
        refreshCalls++;
        return json(200, { accessToken: 'novo' });
      }
      const auth = (init.headers as Record<string, string>).Authorization;
      return auth === 'Bearer novo'
        ? json(200, { ok: true })
        : json(401, { status: 401, code: 'INVALID_TOKEN' });
    });
    vi.stubGlobal('fetch', fetchMock);
    api.setAccessToken('expirado');

    const results = await Promise.all([
      api.get('/users/me'),
      api.get('/users/me'),
      api.get('/users/me'),
    ]);
    expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(refreshCalls).toBe(1);
  });

  it('erro transitório na renovação (503) não encerra a sessão', async () => {
    const listener = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('/auth/refresh')
          ? json(503, { status: 503, code: 'UNAVAILABLE' })
          : json(401, { status: 401, code: 'INVALID_TOKEN' }),
      ),
    );
    api.setAccessToken('expirado');
    const unsubscribe = api.onSessionChange(listener);
    await expect(api.get('/users/me')).rejects.toMatchObject({ status: 503 });
    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });

  it('se a renovação falhar, propaga o 401 e limpa a sessão', async () => {
    const listener = vi.fn();
    const unsubscribe = api.onSessionChange(listener);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('/auth/refresh')
          ? json(401, {})
          : json(401, { status: 401, code: 'INVALID_TOKEN' }),
      ),
    );
    api.setAccessToken('expirado');
    await expect(api.get('/users/me')).rejects.toMatchObject({ status: 401 });
    expect(listener).toHaveBeenLastCalledWith(null);
    unsubscribe();
  });
});
