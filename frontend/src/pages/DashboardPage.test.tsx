import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/apiClient';
import { json, mockApi, renderPage } from '@/tests/renderApp';
import { DashboardPage } from './DashboardPage';

const summary = {
  total: 6,
  pending: 3,
  inProgress: 1,
  completed: 2,
  cancelled: 0,
  overdue: 2,
  byPriority: { LOW: 1, MEDIUM: 1, HIGH: 1, URGENT: 1 },
};

describe('DashboardPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    api.setAccessToken(null);
  });

  it('mostra os números do backend, sem valores inventados', async () => {
    mockApi((url) => {
      if (url.endsWith('/dashboard/summary')) return json(200, summary);
      if (url.includes('/dashboard/productivity'))
        return json(200, {
          completedPerDay: [
            { date: '2026-12-17', count: 1 },
            { date: '2026-12-18', count: 3 },
          ],
          onTimeRate: 0.75,
          streakDays: 2,
        });
      if (url.endsWith('/dashboard/upcoming')) return json(200, { items: [] });
      if (url.endsWith('/dashboard/activity')) return json(200, { items: [] });
      if (url.includes('/notifications')) return json(200, { items: [], unreadCount: 0 });
      return undefined;
    });
    renderPage(<DashboardPage />);
    expect(await screen.findByText('Atrasadas')).toBeInTheDocument();
    expect(await screen.findByText('75%')).toBeInTheDocument();
    expect(screen.getByText('2 dias')).toBeInTheDocument();
    expect(
      await screen.findByRole('table', { name: 'Tarefas concluídas por dia' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Nada vence nos próximos 7 dias.')).toBeInTheDocument();
  });

  it('sem tarefas, convida a criar a primeira', async () => {
    mockApi((url) =>
      url.endsWith('/dashboard/summary')
        ? json(200, { ...summary, total: 0, pending: 0, inProgress: 0, completed: 0, overdue: 0 })
        : undefined,
    );
    renderPage(<DashboardPage />);
    expect(await screen.findByText('Nenhuma tarefa ainda')).toBeInTheDocument();
  });
});
