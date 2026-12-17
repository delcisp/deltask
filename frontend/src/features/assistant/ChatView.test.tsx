import type { ChatMessage, PendingAction } from '@deltask/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/apiClient';
import { json, mockApi, renderPage } from '@/tests/renderApp';
import { ChatView } from './ChatView';

const CONVERSATION = '0193f0f0-0000-7000-8000-0000000000c1';
const RUN = '0193f0f0-0000-7000-8000-0000000000a1';
const now = '2026-12-17T15:00:00.000Z';

function message(overrides: Partial<ChatMessage>): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role: 'ASSISTANT',
    content: '',
    createdAt: now,
    actions: [],
    runId: null,
    pendingAction: null,
    provider: null,
    ...overrides,
  };
}

const pending: PendingAction = {
  id: '0193f0f0-0000-7000-8000-0000000000b1',
  status: 'PENDING',
  tools: ['deleteTask'],
  expiresAt: '2026-12-17T15:10:00.000Z',
  preview: {
    summary: 'Excluir 1 tarefa',
    items: [{ taskId: crypto.randomUUID(), title: 'Revisar relatório', detail: null }],
    warnings: [],
  },
};

const providers = {
  providers: [
    {
      id: 'OLLAMA',
      model: 'qwen3.5:9b',
      available: true,
      supportsTools: true,
      isDefault: true,
      isFallback: false,
      reason: null,
      privacyNote: null,
      quotaToday: { used: 0, limit: null },
    },
  ],
  active: 'OLLAMA',
  userMessagesToday: { used: 0, limit: 100 },
};

/** Como na página: a conversa criada pelo chat passa a ser a selecionada. */
function Harness() {
  const [id, setId] = useState<string | undefined>();
  return <ChatView conversationId={id} onConversationCreated={setId} />;
}

describe('ChatView', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    api.setAccessToken(null);
  });

  it('cria a conversa na primeira mensagem, envia e mostra o cartão de confirmação', async () => {
    const calls: string[] = [];
    const stored: ChatMessage[] = [];
    const fetchMock = mockApi((url, init) => {
      const method = init.method ?? 'GET';
      calls.push(`${method} ${url.replace(/^.*\/api\/v1/, '')}`);
      if (url.endsWith('/assistant/providers')) return json(200, providers);
      if (url.endsWith('/assistant/conversations') && method === 'POST') {
        return json(201, {
          id: CONVERSATION,
          title: 'Nova conversa',
          createdAt: now,
          updatedAt: now,
        });
      }
      if (url.includes(`/conversations/${CONVERSATION}/messages`) && method === 'POST') {
        const userMessage = message({ role: 'USER', content: 'Apague a tarefa do relatório' });
        const reply = message({
          content: 'Preciso da sua aprovação para **excluir**.',
          runId: RUN,
          pendingAction: pending,
        });
        stored.push(userMessage, reply);
        return json(200, {
          userMessage,
          message: reply,
          actions: [],
          pendingAction: pending,
          runId: RUN,
          provider: { id: 'OLLAMA', model: 'qwen3.5:9b', fallbackUsed: false },
        });
      }
      // O servidor devolve o que já foi guardado (a lista pode ser lida depois do envio).
      if (url.includes(`/conversations/${CONVERSATION}/messages`)) {
        return json(200, { items: stored, hasMore: false });
      }
      if (url.endsWith(`/pending-actions/${pending.id}/confirm`)) {
        return json(200, {
          message: message({ content: 'Pronto: 1 tarefa excluída.' }),
          actions: [],
          runId: RUN,
        });
      }
      return undefined;
    });

    renderPage(<Harness />, '/assistant');
    const user = userEvent.setup();
    expect(await screen.findByText('Como posso ajudar?')).toBeInTheDocument();
    await user.type(
      screen.getByLabelText('Mensagem para o Deltask AI'),
      'Apague a tarefa do relatório{Enter}',
    );

    const card = await screen.findByRole('region', { name: 'Confirmação necessária' });
    expect(within(card).getByText('Excluir 1 tarefa')).toBeInTheDocument();
    expect(within(card).getByText('Revisar relatório')).toBeInTheDocument();
    expect(screen.getByText('Apague a tarefa do relatório')).toBeInTheDocument();
    expect(calls).toContain('POST /assistant/conversations');
    expect(calls).toContain(`POST /assistant/conversations/${CONVERSATION}/messages`);
    // Nada foi excluído ainda: a exclusão só acontece no clique.
    expect(calls.some((c) => c.includes('/confirm'))).toBe(false);

    await user.click(within(card).getByRole('button', { name: /Excluir/ }));
    expect(await screen.findByText('Pronto: 1 tarefa excluída.')).toBeInTheDocument();
    expect(within(card).getByText('Aprovado e executado')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(`/pending-actions/${pending.id}/confirm`),
      expect.anything(),
    );
  });

  it('mostra um estado próprio quando a IA está indisponível e devolve o texto', async () => {
    mockApi((url, init) => {
      const method = init.method ?? 'GET';
      if (url.endsWith('/assistant/providers'))
        return json(200, { ...providers, active: null, providers: [] });
      if (url.endsWith('/assistant/conversations') && method === 'POST') {
        return json(201, {
          id: CONVERSATION,
          title: 'Nova conversa',
          createdAt: now,
          updatedAt: now,
        });
      }
      if (url.includes('/messages') && method === 'POST') {
        return json(503, {
          status: 503,
          code: 'AI_UNAVAILABLE',
          title: 'Assistente indisponível',
          detail: 'Ollama não está rodando nesta máquina.',
        });
      }
      if (url.includes('/messages')) return json(200, { items: [], hasMore: false });
      return undefined;
    });

    renderPage(<Harness />, '/assistant');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Mensagem para o Deltask AI'), 'Oi{Enter}');
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Assistente indisponível')).toBeInTheDocument();
    expect(within(alert).getByRole('link', { name: 'Ver provedores' })).toHaveAttribute(
      'href',
      '/settings#assistente',
    );
    expect(screen.getByLabelText('Mensagem para o Deltask AI')).toHaveValue('Oi');
  });
});
