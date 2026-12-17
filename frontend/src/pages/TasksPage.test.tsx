import type { Task } from '@deltask/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/apiClient';
import { json, mockApi, renderPage } from '@/tests/renderApp';
import { TasksPage } from './TasksPage';

function task(overrides: Partial<Task>): Task {
  return {
    id: crypto.randomUUID(),
    title: 'Tarefa',
    description: null,
    priority: 'MEDIUM',
    status: 'PENDING',
    dueDate: null,
    dueHasTime: false,
    isOverdue: false,
    position: 1024,
    completedAt: null,
    createdAt: '2026-12-17T12:00:00.000Z',
    updatedAt: '2026-12-17T12:00:00.000Z',
    ...overrides,
  };
}

describe('TasksPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    api.setAccessToken(null);
  });

  it('lista as tarefas e destaca as atrasadas', async () => {
    mockApi((url) =>
      url.includes('/tasks?')
        ? json(200, {
            items: [
              task({
                title: 'Pagar conta',
                isOverdue: true,
                dueDate: '2026-01-10',
                priority: 'URGENT',
              }),
              task({ title: 'Ler livro' }),
            ],
            page: 1,
            pageSize: 20,
            total: 2,
          })
        : undefined,
    );
    renderPage(<TasksPage />, '/tasks');
    expect(await screen.findByText('Pagar conta')).toBeInTheDocument();
    expect(screen.getByText('Ler livro')).toBeInTheDocument();
    // O vencimento aparece duas vezes por linha (layout mobile e desktop); só uma tarefa está atrasada.
    expect(screen.getAllByText('(atrasada)')).toHaveLength(2);
  });

  it('mostra o estado vazio e cria uma tarefa de dia inteiro', async () => {
    const created: unknown[] = [];
    const fetchMock = mockApi((url, init) => {
      if (init.method === 'POST' && url.endsWith('/tasks')) {
        created.push(JSON.parse(String(init.body)));
        return json(201, task({ title: 'Estudar Node.js' }));
      }
      if (url.includes('/tasks?')) return json(200, { items: [], page: 1, pageSize: 20, total: 0 });
      return undefined;
    });
    renderPage(<TasksPage />, '/tasks');
    await userEvent.click(await screen.findByRole('button', { name: /criar tarefa/i }));

    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText('Título'), 'Estudar Node.js');
    await userEvent.type(within(dialog).getByLabelText('Vencimento'), '2026-12-20');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar tarefa' }));

    await waitFor(() => expect(created).toHaveLength(1));
    expect(created[0]).toEqual({
      title: 'Estudar Node.js',
      description: null,
      priority: 'MEDIUM',
      status: 'PENDING',
      dueDate: '2026-12-20',
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalled();
  });

  it('valida o título no próprio formulário', async () => {
    mockApi((url) =>
      url.includes('/tasks?')
        ? json(200, { items: [], page: 1, pageSize: 20, total: 0 })
        : undefined,
    );
    renderPage(<TasksPage />, '/tasks');
    await userEvent.click(await screen.findByRole('button', { name: /nova tarefa/i }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar tarefa' }));
    expect(await within(dialog).findByText('Informe um título')).toBeInTheDocument();
  });
});
