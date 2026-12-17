import type { Conversation } from '@deltask/shared';
import { MessageSquare, MoreHorizontal, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/Dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/cn';
import { useConversations, useDeleteConversation, useRenameConversation } from './api';

type Props = {
  activeId: string | undefined;
  onSelect(id: string | undefined): void;
};

export function ConversationList({ activeId, onSelect }: Props) {
  const [q, setQ] = useState('');
  const list = useConversations(q.trim());
  const [renaming, setRenaming] = useState<Conversation | null>(null);
  const [deleting, setDeleting] = useState<Conversation | null>(null);

  return (
    <nav aria-label="Conversas" className="flex min-h-0 flex-col gap-3">
      <Button variant="outline" onClick={() => onSelect(undefined)} className="justify-start">
        <Plus /> Nova conversa
      </Button>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar conversas"
          aria-label="Buscar conversas por título"
          className="pl-9"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {list.isPending ? (
          <div className="grid gap-2">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-9" />
            ))}
          </div>
        ) : list.isError ? (
          <p className="px-2 text-sm text-danger">Não foi possível carregar as conversas.</p>
        ) : list.data.items.length === 0 ? (
          <p className="px-2 text-sm text-muted-foreground">
            {q ? 'Nenhuma conversa com esse título.' : 'Suas conversas aparecem aqui.'}
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-0.5">
            {list.data.items.map((conversation) => (
              <li key={conversation.id} className="group relative min-w-0">
                <button
                  type="button"
                  onClick={() => onSelect(conversation.id)}
                  aria-current={conversation.id === activeId ? 'page' : undefined}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-md py-2 pl-3 pr-9 text-left text-sm transition-colors',
                    conversation.id === activeId
                      ? 'bg-accent-soft text-accent'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <MessageSquare className="size-4 shrink-0" aria-hidden />
                  <span className="min-w-0 truncate">{conversation.title}</span>
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="absolute right-0.5 top-1/2 size-8 -translate-y-1/2 opacity-70 group-hover:opacity-100"
                      aria-label={`Opções de ${conversation.title}`}
                    >
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setRenaming(conversation)}>
                      <Pencil /> Renomear
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setDeleting(conversation)}>
                      <Trash2 /> Excluir
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
        )}
      </div>
      <RenameDialog conversation={renaming} onClose={() => setRenaming(null)} />
      <DeleteDialog
        conversation={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={(id) => id === activeId && onSelect(undefined)}
      />
    </nav>
  );
}

function RenameDialog({
  conversation,
  onClose,
}: {
  conversation: Conversation | null;
  onClose(): void;
}) {
  return (
    <Dialog open={Boolean(conversation)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent title="Renomear conversa">
        {conversation && (
          <RenameForm key={conversation.id} conversation={conversation} onClose={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function RenameForm({ conversation, onClose }: { conversation: Conversation; onClose(): void }) {
  const rename = useRenameConversation();
  const [title, setTitle] = useState(conversation.title);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        rename.mutate({ id: conversation.id, title: title.trim() }, { onSuccess: onClose });
      }}
    >
      <Input
        aria-label="Título"
        value={title}
        maxLength={120}
        onChange={(e) => setTitle(e.target.value)}
        autoFocus
      />
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={rename.isPending || !title.trim()}>
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}

function DeleteDialog({
  conversation,
  onClose,
  onDeleted,
}: {
  conversation: Conversation | null;
  onClose(): void;
  onDeleted(id: string): void;
}) {
  const remove = useDeleteConversation();
  return (
    <Dialog open={Boolean(conversation)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title="Excluir conversa?"
        description={
          <>
            <strong className="text-foreground">{conversation?.title}</strong> e as mensagens dela
            são apagadas. As tarefas e o histórico de alterações continuam.
          </>
        }
      >
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() =>
              conversation &&
              remove.mutate(conversation.id, {
                onSuccess: () => {
                  onDeleted(conversation.id);
                  onClose();
                },
              })
            }
          >
            Excluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
