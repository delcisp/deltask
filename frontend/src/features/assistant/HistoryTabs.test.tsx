import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/apiClient';
import { json, mockApi, renderPage } from '@/tests/renderApp';
import { AgentRunsTab, ConversationsTab } from './HistoryTabs';

const RUN = '0193f0f0-0000-7000-8000-0000000000a1';
const CONVERSATION = '0193f0f0-0000-7000-8000-0000000000c1';
const run = {
  id: RUN,
  conversationId: CONVERSATION,
  status: 'COMPLETED',
  provider: 'GEMINI',
  model: 'gemini-3.1-flash-lite',
  llmCalls: 2,
  inputTokens: 1200,
  outputTokens: 80,
  errorCode: null,
  firstUserMessage: 'Crie uma tarefa para estudar Node.js amanhã',
  startedAt: '2026-12-17T15:00:00.000Z',
  finishedAt: '2026-12-17T15:00:03.000Z',
};

describe('Histórico do assistente', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    api.setAccessToken(null);
  });

  it('lista as execuções, filtra por status e abre o trace', async () => {
    const fetchMock = mockApi((url) => {
      if (url.includes('/assistant/runs?'))
        return json(200, { items: [run], page: 1, pageSize: 20, total: 1 });
      if (url.endsWith(`/assistant/runs/${RUN}`)) {
        return json(200, {
          run,
          steps: [
            {
              id: crypto.randomUUID(),
              stepIndex: 0,
              agent: 'TASK',
              stepType: 'TOOL_CALL',
              toolName: 'createTask',
              status: 'SUCCESS',
              summary: 'Criou "Estudar Node.js"',
              errorCode: null,
              durationMs: 40,
              createdAt: '2026-12-17T15:00:01.000Z',
            },
          ],
        });
      }
      return undefined;
    });
    renderPage(<AgentRunsTab />);
    const user = userEvent.setup();

    const row = await screen.findByRole('button', {
      name: /Crie uma tarefa para estudar Node.js amanhã/,
    });
    expect(within(row).getByText('Concluída')).toBeInTheDocument();
    await user.click(row);
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Criou "Estudar Node.js"')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Abrir a conversa' })).toHaveAttribute(
      'href',
      `/assistant/${CONVERSATION}`,
    );
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/assistant/runs?page=1'),
      expect.anything(),
    );
  });

  it('busca conversas pelo título', async () => {
    const fetchMock = mockApi((url) =>
      url.includes('/assistant/conversations')
        ? json(200, {
            items: [
              {
                id: CONVERSATION,
                title: 'Plano de estudos',
                createdAt: run.startedAt,
                updatedAt: run.startedAt,
              },
            ],
            page: 1,
            pageSize: 20,
            total: 1,
          })
        : undefined,
    );
    renderPage(<ConversationsTab />);
    const user = userEvent.setup();
    expect(await screen.findByRole('link', { name: /Plano de estudos/ })).toHaveAttribute(
      'href',
      `/assistant/${CONVERSATION}`,
    );
    await user.type(screen.getByLabelText('Buscar conversas'), 'plano');
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('q=plano'), expect.anything());
  });
});
