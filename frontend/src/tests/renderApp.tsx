import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { AuthProvider } from '@/features/auth/AuthContext';

export const testUser = {
  id: '0193f0f0-0000-7000-8000-000000000001',
  name: 'Ana Souza',
  email: 'ana@example.com',
  timezone: 'America/Sao_Paulo',
  theme: 'SYSTEM',
  aiProvider: null,
  dueSoonHours: 24,
  createdAt: '2026-12-17T12:00:00.000Z',
};

export function json(status: number, body?: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

type Handler = (url: string, init: RequestInit) => Response | Promise<Response> | undefined;

/** Simula a API: sessão válida + as rotas do teste. Devolve o mock para inspecionar chamadas. */
export function mockApi(handler: Handler) {
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    if (url.endsWith('/auth/refresh')) return json(200, { accessToken: 'token' });
    if (url.endsWith('/users/me')) return json(200, testUser);
    return (await handler(url, init)) ?? json(404, { status: 404, title: 'Não encontrado' });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** Renderiza uma página autenticada com React Query e roteador em memória. */
export function renderPage(element: ReactNode, path = '/') {
  const router = createMemoryRouter([{ path: '*', element }], { initialEntries: [path] });
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
}
