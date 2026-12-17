import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dateInTimeZone } from '@/features/tasks/dates';
import { api } from '@/lib/apiClient';
import { json, mockApi, renderPage, testUser } from '@/tests/renderApp';
import { CalendarPage } from './CalendarPage';

describe('CalendarPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    api.setAccessToken(null);
  });

  it('busca o intervalo do mês, marca atrasos e mostra as tarefas do dia escolhido', async () => {
    const today = dateInTimeZone(new Date(), testUser.timezone);
    const calls: string[] = [];
    mockApi((url) => {
      if (!url.includes('/calendar?')) return undefined;
      calls.push(url);
      return json(200, {
        days: {
          [today]: [
            {
              id: crypto.randomUUID(),
              title: 'Entregar relatório',
              description: null,
              priority: 'HIGH',
              status: 'PENDING',
              dueDate: today,
              dueHasTime: false,
              isOverdue: true,
              position: 1024,
              completedAt: null,
              createdAt: '2026-12-01T12:00:00.000Z',
              updatedAt: '2026-12-01T12:00:00.000Z',
            },
          ],
        },
      });
    });
    renderPage(<CalendarPage />, '/calendar');

    const day = await screen.findByRole('button', { name: /1 tarefa, com atraso/ });
    expect(calls[0]).toMatch(/from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}/);
    await userEvent.click(day);
    // Aparece na célula do dia e no painel lateral do dia selecionado.
    expect(screen.getAllByText('Entregar relatório')).toHaveLength(2);

    await userEvent.click(screen.getByRole('radio', { name: 'Semana' }));
    expect(calls.length).toBeGreaterThanOrEqual(2);
  });
});
