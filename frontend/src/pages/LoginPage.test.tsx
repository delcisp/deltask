import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/features/auth/AuthContext';
import { api } from '@/lib/apiClient';
import { LoginPage } from './LoginPage';

const user = {
  id: '0193f0f0-0000-7000-8000-000000000001',
  name: 'Ana Souza',
  email: 'ana@example.com',
  timezone: 'America/Sao_Paulo',
  theme: 'SYSTEM',
  aiProvider: null,
  dueSoonHours: 24,
  createdAt: '2026-12-17T12:00:00.000Z',
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderLogin() {
  const router = createMemoryRouter(
    [
      { path: '/login', element: <LoginPage /> },
      { path: '/', element: <p>Painel</p> },
    ],
    { initialEntries: ['/login'] },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('LoginPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(async (url: string) =>
      url.endsWith('/auth/refresh') ? json(401, {}) : json(500, {}),
    );
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    api.setAccessToken(null);
  });

  it('valida os campos antes de chamar a API', async () => {
    renderLogin();
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('E-mail inválido')).toBeInTheDocument();
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/auth/login'))).toBe(false);
  });

  it('mostra a mensagem da API quando as credenciais estão erradas', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('/auth/login')
        ? json(401, {
            status: 401,
            code: 'INVALID_CREDENTIALS',
            title: 'Não autenticado',
            detail: 'E-mail ou senha inválidos',
            type: 'x',
          })
        : json(401, {}),
    );
    renderLogin();
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@example.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'erradaSenha1');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha inválidos');
  });

  it('entra e vai para o painel', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('/auth/login') ? json(200, { user, accessToken: 'abc' }) : json(401, {}),
    );
    renderLogin();
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@example.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'senhaForte1');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Painel')).toBeInTheDocument();
  });
});
