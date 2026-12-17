import type {
  AgentRunDetail,
  AgentRunPage,
  AiProviderId,
  ChatMessage,
  ConfirmPendingActionResponse,
  Conversation,
  ConversationPage,
  MessagePage,
  ProvidersResponse,
  RunStatus,
  SendMessageResponse,
} from '@deltask/shared';
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { toast } from '@/components/ui/Toaster';
import { useAuth } from '@/features/auth/AuthContext';
import { usersApi } from '@/features/auth/api';
import { toQueryString } from '@/features/tasks/api';
import { api, ApiError } from '@/lib/apiClient';

const base = '/assistant';

export const assistantKeys = {
  providers: ['assistant', 'providers'] as const,
  conversations: (q = '', page = 1) => ['assistant', 'conversations', q, page] as const,
  allConversations: ['assistant', 'conversations'] as const,
  messages: (id: string) => ['assistant', 'messages', id] as const,
  runs: (params: object) => ['assistant', 'runs', params] as const,
  run: (id: string) => ['assistant', 'run', id] as const,
};

export function useProviders() {
  return useQuery({
    queryKey: assistantKeys.providers,
    queryFn: () => api.get<ProvidersResponse>(`${base}/providers`),
    staleTime: 30_000,
  });
}

export function useConversations(q = '', page = 1) {
  return useQuery({
    queryKey: assistantKeys.conversations(q, page),
    queryFn: () =>
      api.get<ConversationPage>(
        `${base}/conversations${toQueryString({ q: q || undefined, page: String(page), pageSize: '20' })}`,
      ),
    placeholderData: keepPreviousData,
  });
}

export function useCreateConversation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<Conversation>(`${base}/conversations`, {}),
    onSuccess: () => void client.invalidateQueries({ queryKey: assistantKeys.allConversations }),
  });
}

export function useRenameConversation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      api.patch<Conversation>(`${base}/conversations/${id}`, { title }),
    onSuccess: () => void client.invalidateQueries({ queryKey: assistantKeys.allConversations }),
    onError: () => toast.error('Não foi possível renomear a conversa.'),
  });
}

export function useDeleteConversation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<void>(`${base}/conversations/${id}`),
    onSuccess: () => void client.invalidateQueries({ queryKey: assistantKeys.allConversations }),
    onError: () => toast.error('Não foi possível excluir a conversa.'),
  });
}

type MessagesData = InfiniteData<MessagePage, string | undefined>;

/** Mensagens da conversa, da página mais recente para as anteriores ("carregar anteriores"). */
export function useMessages(conversationId: string | undefined) {
  return useInfiniteQuery({
    queryKey: assistantKeys.messages(conversationId ?? ''),
    queryFn: ({ pageParam }) =>
      api.get<MessagePage>(
        `${base}/conversations/${conversationId}/messages${toQueryString({ before: pageParam, limit: '30' })}`,
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.items[0]?.id : undefined),
    enabled: Boolean(conversationId),
  });
}

/** Mensagens em ordem cronológica, juntando as páginas carregadas. */
export function flattenMessages(data: { pages: MessagePage[] } | undefined): ChatMessage[] {
  if (!data) return [];
  return [...data.pages].reverse().flatMap((page) => page.items);
}

function appendMessages(client: QueryClient, conversationId: string, messages: ChatMessage[]) {
  client.setQueryData<MessagesData>(assistantKeys.messages(conversationId), (data) => {
    if (!data) return { pages: [{ items: messages, hasMore: false }], pageParams: [undefined] };
    const [first, ...rest] = data.pages;
    const known = new Set(first!.items.map((m) => m.id));
    return {
      ...data,
      pages: [
        { ...first!, items: [...first!.items, ...messages.filter((m) => !known.has(m.id))] },
        ...rest,
      ],
    };
  });
}

function updateMessage(
  client: QueryClient,
  conversationId: string,
  update: (m: ChatMessage) => ChatMessage,
) {
  client.setQueryData<MessagesData>(
    assistantKeys.messages(conversationId),
    (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({ ...page, items: page.items.map(update) })),
      },
  );
}

/**
 * RF-AI-09: depois de uma ação do agente, lista, Kanban, calendário, painel, histórico e
 * notificações refletem as mudanças.
 */
export function invalidateTaskViews(client: QueryClient) {
  for (const key of [['tasks'], ['dashboard'], ['history'], ['notifications']]) {
    void client.invalidateQueries({ queryKey: key });
  }
}

export function useSendMessage() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      conversationId,
      content,
      signal,
    }: {
      conversationId: string;
      content: string;
      signal?: AbortSignal;
    }) =>
      api.post<SendMessageResponse>(
        `${base}/conversations/${conversationId}/messages`,
        { content },
        { signal },
      ),
    onSuccess: (res, { conversationId }) => {
      appendMessages(client, conversationId, [res.userMessage, res.message]);
      if (res.actions.length) invalidateTaskViews(client);
    },
    // Erro, timeout ou cancelamento: o servidor já guardou a mensagem e pode ter feito uma
    // gravação antes de falhar. Recarrega a conversa e as telas de tarefas.
    onError: (_error, { conversationId }) => {
      void client.invalidateQueries({ queryKey: assistantKeys.messages(conversationId) });
      invalidateTaskViews(client);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: assistantKeys.allConversations });
      void client.invalidateQueries({ queryKey: assistantKeys.providers });
      void client.invalidateQueries({ queryKey: ['assistant', 'runs'] });
    },
  });
}

export function useConfirmAction(conversationId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.post<ConfirmPendingActionResponse>(`${base}/pending-actions/${id}/confirm`),
    onSuccess: (res, id) => {
      updateMessage(client, conversationId, (m) =>
        m.pendingAction?.id === id
          ? { ...m, pendingAction: { ...m.pendingAction, status: 'EXECUTED' } }
          : m,
      );
      appendMessages(client, conversationId, [res.message]);
      invalidateTaskViews(client);
      void client.invalidateQueries({ queryKey: ['assistant', 'runs'] });
      if (res.runId) void client.invalidateQueries({ queryKey: assistantKeys.run(res.runId) });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Não foi possível executar a ação.');
      // O status real (expirada, já resolvida) volta do servidor.
      void client.invalidateQueries({ queryKey: assistantKeys.messages(conversationId) });
    },
  });
}

export function useRejectAction(conversationId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<void>(`${base}/pending-actions/${id}/reject`),
    onSuccess: (_res, id) => {
      updateMessage(client, conversationId, (m) =>
        m.pendingAction?.id === id
          ? { ...m, pendingAction: { ...m.pendingAction, status: 'REJECTED' } }
          : m,
      );
      void client.invalidateQueries({ queryKey: ['assistant', 'runs'] });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Não foi possível recusar a ação.');
      void client.invalidateQueries({ queryKey: assistantKeys.messages(conversationId) });
    },
  });
}

export type RunParams = { status?: RunStatus; from?: string; to?: string; page: number };

export function useRuns(params: RunParams, enabled = true) {
  return useQuery({
    queryKey: assistantKeys.runs(params),
    queryFn: () =>
      api.get<AgentRunPage>(
        `${base}/runs${toQueryString({ ...params, page: String(params.page), pageSize: '20' })}`,
      ),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useRun(id: string | null) {
  return useQuery({
    queryKey: assistantKeys.run(id ?? ''),
    queryFn: () => api.get<AgentRunDetail>(`${base}/runs/${id}`),
    enabled: Boolean(id),
  });
}

/** Escolha do provedor em Configurações (RF-SET-04). `null` = padrão do servidor. */
export function useSaveProvider() {
  const { setUser } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (aiProvider: AiProviderId | null) => usersApi.updatePreferences({ aiProvider }),
    onSuccess: (user) => {
      setUser(user);
      void client.invalidateQueries({ queryKey: assistantKeys.providers });
      toast.success('Provedor do assistente salvo');
    },
    onError: () => toast.error('Não foi possível salvar o provedor.'),
  });
}
