import { ASSISTANT_MESSAGE_MAX } from '@deltask/shared';
import { AlertTriangle, ArrowUp, Square } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { AIThinkingIndicator } from '@/components/common/AIThinkingIndicator';
import { DeltaMark } from '@/components/common/Logo';
import { ErrorState } from '@/components/common/States';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { ApiError } from '@/lib/apiClient';
import { cn } from '@/lib/cn';
import {
  flattenMessages,
  useCreateConversation,
  useMessages,
  useProviders,
  useSendMessage,
} from './api';
import { ChatMessageView } from './ChatMessage';
import { PROVIDER_LABEL } from './labels';

const SUGGESTIONS = [
  'Crie uma tarefa para estudar Node.js amanhã',
  'Quais são minhas tarefas atrasadas?',
  'Organize minhas tarefas desta semana',
  'Faça um resumo da minha produtividade',
];

/** Erros em que o chat mostra um estado próprio, não um erro genérico (design-system.md §3). */
const UNAVAILABLE = new Set([
  'AI_QUOTA_EXCEEDED',
  'AI_UNAVAILABLE',
  'AI_NOT_CONFIGURED',
  'AI_USER_QUOTA',
  'RATE_LIMITED',
  'AI_TIMEOUT',
]);

class CancelledError extends Error {
  constructor() {
    super('O que o assistente já tinha feito antes do cancelamento continua valendo.');
  }
}

type Props = {
  conversationId: string | undefined;
  onConversationCreated(id: string): void;
  /** A conversa não existe mais (excluída em outra aba ou guardada de outra sessão). */
  onMissing?(): void;
  compact?: boolean;
};

/**
 * Trocar de conversa zera rascunho, erro e envio (nova instância via `key`). A exceção é a
 * conversa que este chat acabou de criar: a instância continua, com a primeira mensagem em envio.
 */
export function ChatView(props: Props) {
  const id = props.conversationId;
  const [session, setSession] = useState({
    id,
    key: id ?? 'nova:0',
    created: null as string | null,
    n: 0,
  });
  if (id !== session.id) {
    const n = session.n + 1;
    setSession({
      id,
      key: id && id === session.created ? session.key : (id ?? `nova:${n}`),
      created: null,
      n,
    });
  }
  // Seleção atual, para não navegar para a conversa nova se o usuário já escolheu outra.
  const latest = useRef(id);
  useEffect(() => {
    latest.current = id;
  }, [id]);
  const onConversationCreated = (newId: string) => {
    if (latest.current !== undefined) return;
    setSession((s) => ({ ...s, created: newId }));
    props.onConversationCreated(newId);
  };
  return <ChatSession key={session.key} {...props} onConversationCreated={onConversationCreated} />;
}

function ChatSession({ conversationId, onConversationCreated, onMissing, compact = false }: Props) {
  const messages = useMessages(conversationId);
  const send = useSendMessage();
  const create = useCreateConversation();
  const providers = useProviders();
  const [draft, setDraft] = useState('');
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | Error | null>(null);
  const abort = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const [announcement, setAnnouncement] = useState('');

  const items = flattenMessages(messages.data);
  const busy = pendingText !== null;

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' });
  }, [items.length, pendingText]);

  const missing = messages.error instanceof ApiError && messages.error.status === 404;
  useEffect(() => {
    if (missing) onMissing?.();
  }, [missing, onMissing]);

  const submit = async (text: string) => {
    const content = text.trim();
    if (!content || busy) return;
    setError(null);
    setDraft('');
    setPendingText(content);
    let target = conversationId;
    if (!target) {
      // Primeira mensagem: cria a conversa e envia nela, no mesmo fluxo (sem depender de remontar).
      try {
        target = (await create.mutateAsync()).id;
        onConversationCreated(target);
      } catch (e) {
        setPendingText(null);
        setDraft(content);
        setError(e as Error);
        return;
      }
    }
    await dispatch(target, content);
  };

  const dispatch = async (target: string, content: string) => {
    const controller = new AbortController();
    abort.current = controller;
    setAnnouncement('O assistente está trabalhando…');
    try {
      const res = await send.mutateAsync({
        conversationId: target,
        content,
        signal: controller.signal,
      });
      setAnnouncement(`Resposta do assistente: ${res.message.content}`);
    } catch (e) {
      setAnnouncement('');
      // O pedido pode ter rodado em parte no servidor: o aviso diz isso e o texto volta.
      setError(controller.signal.aborted ? new CancelledError() : (e as Error));
      setDraft((current) => current || content);
    } finally {
      abort.current = null;
      setPendingText(null);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit(draft);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submit(draft);
    }
  };

  const active = providers.data?.providers.find((p) => p.id === providers.data?.active);
  const tooLong = draft.length > ASSISTANT_MESSAGE_MAX;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className={cn(
          'min-h-0 flex-1 overflow-y-auto',
          compact ? 'px-3 py-4' : 'px-1 py-4 sm:px-4',
        )}
      >
        {conversationId && messages.isPending ? (
          <div className="grid gap-4" aria-busy="true" aria-label="Carregando mensagens">
            <Skeleton className="ml-auto h-10 w-2/3" />
            <Skeleton className="h-20 w-3/4" />
          </div>
        ) : conversationId && messages.isError ? (
          <ErrorState
            message="Não foi possível carregar a conversa."
            onRetry={() => void messages.refetch()}
          />
        ) : items.length === 0 && !busy ? (
          <EmptyChat onPick={(text) => void submit(text)} compact={compact} />
        ) : (
          <>
            {messages.hasNextPage && (
              <div className="mb-4 flex justify-center">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={messages.isFetchingNextPage}
                  onClick={() => void messages.fetchNextPage()}
                >
                  Carregar mensagens anteriores
                </Button>
              </div>
            )}
            <ol className="grid gap-5" aria-label="Mensagens">
              {items.map((message) => (
                <ChatMessageView
                  key={message.id}
                  message={message}
                  conversationId={conversationId!}
                />
              ))}
              {pendingText && (
                <li className="flex justify-end">
                  <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-sm bg-primary/80 px-4 py-2.5 text-sm text-primary-foreground">
                    {pendingText}
                  </div>
                </li>
              )}
            </ol>
            {busy && (
              <div className="mt-5">
                <AIThinkingIndicator />
              </div>
            )}
          </>
        )}
        <div ref={bottom} />
        <p className="sr-only" role="status" aria-live="polite">
          {announcement}
        </p>
      </div>

      {error && <ChatError error={error} onDismiss={() => setError(null)} />}

      <form
        onSubmit={onSubmit}
        className={cn('border-t border-border pt-3', compact ? 'px-3 pb-3' : 'pb-1')}
      >
        <div className="flex items-end gap-2 rounded-xl border border-input bg-surface px-3 py-2 focus-within:ring-2 focus-within:ring-ring">
          <label htmlFor={compact ? 'chat-input-panel' : 'chat-input'} className="sr-only">
            Mensagem para o Deltask AI
          </label>
          <textarea
            id={compact ? 'chat-input-panel' : 'chat-input'}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            placeholder="Peça algo ao Deltask AI…"
            aria-invalid={tooLong}
            className="max-h-40 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-sm outline-none placeholder:text-muted-foreground [field-sizing:content]"
          />
          {busy ? (
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Cancelar"
              onClick={() => abort.current?.abort()}
            >
              <Square />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon"
              aria-label="Enviar"
              disabled={!draft.trim() || tooLong}
            >
              <ArrowUp />
            </Button>
          )}
        </div>
        <div className="mt-1.5 flex justify-between gap-2 px-1 text-xs text-muted-foreground">
          <span className="truncate">
            {active
              ? `${PROVIDER_LABEL[active.id]} · ${active.model}${active.available ? '' : ' · indisponível'}`
              : providers.isSuccess
                ? 'Nenhum provedor de IA configurado'
                : '\u00a0'}
          </span>
          <span className={cn(tooLong && 'text-danger')}>
            {draft.length > ASSISTANT_MESSAGE_MAX - 200 &&
              `${draft.length}/${ASSISTANT_MESSAGE_MAX}`}
          </span>
        </div>
      </form>
    </div>
  );
}

function EmptyChat({ onPick, compact }: { onPick(text: string): void; compact: boolean }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 py-8 text-center">
      <span className="rounded-full bg-accent-soft p-3">
        <DeltaMark className="size-9" />
      </span>
      <div className="grid gap-1">
        <h2 className="font-display text-lg font-medium">Como posso ajudar?</h2>
        <p className="max-w-sm text-sm text-muted-foreground">
          Crie, organize e planeje tarefas conversando. Exclusões e mudanças em lote sempre pedem
          sua aprovação.
        </p>
      </div>
      <ul className={cn('grid w-full max-w-lg gap-2', !compact && 'sm:grid-cols-2')}>
        {SUGGESTIONS.map((text) => (
          <li key={text}>
            <button
              type="button"
              onClick={() => onPick(text)}
              className="h-full w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-left text-sm transition-colors hover:border-accent hover:bg-accent-soft"
            >
              {text}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ChatError({ error, onDismiss }: { error: Error; onDismiss(): void }) {
  const code = error instanceof ApiError ? error.problem?.code : undefined;
  const cancelled = error instanceof CancelledError;
  const special = cancelled || (code && UNAVAILABLE.has(code));
  // Timeout ou cancelamento: o pedido pode ter rodado em parte.
  const partial = cancelled || code === 'AI_TIMEOUT';
  return (
    <div
      role="alert"
      className={cn(
        'mb-2 flex items-start gap-3 rounded-lg border px-3 py-2.5 text-sm',
        special ? 'border-warning/40 bg-warning-soft' : 'border-danger/30 bg-danger-soft',
      )}
    >
      <AlertTriangle
        className={cn('mt-0.5 size-4 shrink-0', special ? 'text-warning' : 'text-danger')}
        aria-hidden
      />
      <div className="grid flex-1 gap-1">
        <p className="font-medium">
          {cancelled
            ? 'Pedido cancelado'
            : special
              ? (error as ApiError).problem?.title
              : 'Não foi possível enviar a mensagem.'}
        </p>
        <p className="text-muted-foreground">
          {error.message}
          {special && !cancelled && code !== 'RATE_LIMITED' && code !== 'AI_USER_QUOTA' && (
            <>
              {' '}
              <Link to="/settings#assistente" className="text-accent underline">
                Ver provedores
              </Link>
            </>
          )}
        </p>
        <p className="text-xs text-muted-foreground">
          {partial
            ? 'Confira a conversa antes de reenviar: o que já foi feito aparece nela. Sua mensagem voltou para a caixa de texto.'
            : 'Sua mensagem voltou para a caixa de texto. O resto do app continua funcionando.'}
        </p>
      </div>
      <Button variant="ghost" size="sm" onClick={onDismiss}>
        Fechar
      </Button>
    </div>
  );
}
