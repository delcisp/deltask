import { ListTodo } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { ChatView } from '@/features/assistant/ChatView';
import { ConversationList } from '@/features/assistant/ConversationList';
import { cn } from '@/lib/cn';

export function AssistantPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const [showList, setShowList] = useState(false);
  // Link para uma conversa excluída: volta para uma conversa nova.
  const onMissing = useCallback(() => void navigate('/assistant', { replace: true }), [navigate]);
  const select = (id: string | undefined) => {
    setShowList(false);
    void navigate(id ? `/assistant/${id}` : '/assistant');
  };

  return (
    <div className="grid h-[calc(100dvh-8rem)] min-h-[480px] gap-4 lg:grid-cols-[260px_1fr]">
      <h1 className="sr-only">Assistente</h1>
      <aside
        className={cn(
          'min-h-0 rounded-xl border border-border bg-surface p-3 lg:flex lg:flex-col',
          showList ? 'flex flex-col' : 'hidden',
        )}
      >
        <ConversationList activeId={conversationId} onSelect={select} />
      </aside>
      <section
        className={cn(
          'min-h-0 flex-col rounded-xl border border-border bg-surface/40 p-3 sm:p-4',
          showList ? 'hidden lg:flex' : 'flex',
        )}
        aria-label="Chat"
      >
        <div className="mb-1 lg:hidden">
          <Button variant="ghost" size="sm" onClick={() => setShowList(true)}>
            <ListTodo /> Conversas
          </Button>
        </div>
        <div className="min-h-0 flex-1">
          <ChatView
            conversationId={conversationId}
            onConversationCreated={(id) => void navigate(`/assistant/${id}`, { replace: true })}
            onMissing={onMissing}
          />
        </div>
      </section>
    </div>
  );
}
