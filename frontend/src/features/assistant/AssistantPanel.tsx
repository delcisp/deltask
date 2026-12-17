import { Dialog as DialogPrimitive } from 'radix-ui';
import { Bot, Maximize2, Plus, X } from 'lucide-react';
import {
  Suspense,
  lazy,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router';
import { DeltaMark } from '@/components/common/Logo';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/features/auth/AuthContext';
// O chat só é baixado quando o painel abre: fica fora do bundle inicial de todas as páginas.
const ChatView = lazy(() => import('./ChatView').then((m) => ({ default: m.ChatView })));

const STORAGE_KEY = 'deltask:panel-conversation';

type PanelState = { open: boolean; setOpen(open: boolean): void; toggle(): void };
const PanelContext = createContext<PanelState | null>(null);

function useAssistantPanel(): PanelState {
  const value = useContext(PanelContext);
  if (!value) throw new Error('useAssistantPanel fora do AssistantPanelProvider');
  return value;
}

/** Painel flutuante do assistente (⌘J / Ctrl+J), acessível de qualquer página. */
export function AssistantPanelProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const toggle = useCallback(() => setOpen((v) => !v), []);
  const location = useLocation();
  const onAssistantPage = location.pathname.startsWith('/assistant');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        // Na página do assistente o chat já está na tela.
        if (!onAssistantPage) toggle();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, onAssistantPage]);

  const value = useMemo(
    () => ({ open: open && !onAssistantPage, setOpen, toggle }),
    [open, onAssistantPage, toggle],
  );
  return (
    <PanelContext.Provider value={value}>
      {children}
      <AssistantPanel open={value.open} onOpenChange={setOpen} />
    </PanelContext.Provider>
  );
}

function AssistantPanel({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
}) {
  const { user } = useAuth();
  // Por usuário: outra conta no mesmo navegador não herda a conversa do painel.
  const storageKey = `${STORAGE_KEY}:${user?.id ?? ''}`;
  const [conversationId, setConversationId] = useState<string | undefined>(
    () => localStorage.getItem(storageKey) ?? undefined,
  );
  const navigate = useNavigate();
  const select = useCallback(
    (id: string | undefined) => {
      setConversationId(id);
      if (id) localStorage.setItem(storageKey, id);
      else localStorage.removeItem(storageKey);
    },
    [storageKey],
  );
  const clear = useCallback(() => select(undefined), [select]);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange} modal={false}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          onInteractOutside={(e) => e.preventDefault()}
          // O foco vai para a caixa de mensagem quando o chat termina de carregar (FocusInput).
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="fixed inset-x-2 bottom-2 z-[90] flex h-[min(640px,calc(100dvh-1rem))] flex-col overflow-hidden rounded-xl border border-border bg-surface-raised shadow-lg animate-fade-in sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[420px]"
        >
          <header className="flex items-center gap-2 border-b border-border px-3 py-2">
            <DeltaMark className="size-6" />
            <DialogPrimitive.Title className="font-display text-sm font-medium">
              Deltask AI
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              Assistente de tarefas. Atalho: Ctrl ou Cmd + J.
            </DialogPrimitive.Description>
            <div className="ml-auto flex items-center">
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="Nova conversa"
                onClick={() => select(undefined)}
              >
                <Plus />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="Abrir em tela cheia"
                onClick={() => {
                  onOpenChange(false);
                  void navigate(conversationId ? `/assistant/${conversationId}` : '/assistant');
                }}
              >
                <Maximize2 />
              </Button>
              <DialogPrimitive.Close asChild>
                <Button variant="ghost" size="icon" className="size-8" aria-label="Fechar">
                  <X />
                </Button>
              </DialogPrimitive.Close>
            </div>
          </header>
          <div className="min-h-0 flex-1">
            <Suspense fallback={<Skeleton className="m-3 h-24" />}>
              <ChatView
                compact
                conversationId={conversationId}
                onConversationCreated={select}
                onMissing={clear}
              />
              <FocusInput id="chat-input-panel" />
            </Suspense>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Abre o painel já com o cursor na caixa de mensagem, depois que o chat (lazy) monta. */
function FocusInput({ id }: { id: string }) {
  useEffect(() => {
    document.getElementById(id)?.focus();
  }, [id]);
  return null;
}

/** Botão flutuante que abre o painel. */
export function AssistantLauncher() {
  const { open, toggle } = useAssistantPanel();
  const location = useLocation();
  if (open || location.pathname.startsWith('/assistant')) return null;
  return (
    <Button
      onClick={toggle}
      className="fixed bottom-4 right-4 z-[80] h-12 gap-2 rounded-full px-4 shadow-lg"
      aria-label="Abrir o assistente (Ctrl+J)"
      title="Abrir o assistente (Ctrl+J)"
    >
      <Bot /> <span className="hidden sm:inline">Assistente</span>
    </Button>
  );
}
