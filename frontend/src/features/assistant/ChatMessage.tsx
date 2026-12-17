import type {
  AssistantAction,
  ChatMessage as ChatMessageDto,
  PendingAction,
} from '@deltask/shared';
import { AlertTriangle, Check, ChevronDown, Clock, Pencil, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { DeltaMark } from '@/components/common/Logo';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/features/auth/AuthContext';
import { cn } from '@/lib/cn';
import { ActivityTrace } from './ActivityTrace';
import { useConfirmAction, useRejectAction, useRun } from './api';
import { PROVIDER_LABEL } from './labels';
import { Markdown } from './Markdown';

export function ChatMessageView({
  message,
  conversationId,
}: {
  message: ChatMessageDto;
  conversationId: string;
}) {
  if (message.role === 'USER') {
    return (
      <li className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground">
          {message.content}
        </div>
      </li>
    );
  }
  return (
    <li className="flex gap-3">
      <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft">
        <DeltaMark className="size-5" />
      </span>
      <div className="grid min-w-0 max-w-[90%] gap-2">
        <div className="rounded-2xl rounded-tl-sm border border-border bg-surface px-4 py-3 text-sm">
          <Markdown text={message.content} />
        </div>
        {message.actions.length > 0 && <ToolActionChips actions={message.actions} />}
        {message.pendingAction && (
          <ConfirmationCard action={message.pendingAction} conversationId={conversationId} />
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {message.provider?.fallbackUsed && (
            <span>Respondido por {PROVIDER_LABEL[message.provider.id]} (reserva)</span>
          )}
          {message.runId && <TraceDisclosure runId={message.runId} />}
        </div>
      </div>
    </li>
  );
}

const ACTION_TEXT: Record<AssistantAction['type'], string> = {
  TASK_CREATED: 'Tarefa criada',
  TASK_UPDATED: 'Tarefa atualizada',
  TASK_COMPLETED: 'Tarefa concluída',
  TASK_DELETED: 'Tarefa excluída',
};

/** Chips "✓ Tarefa criada: …" com link para a tarefa (RF-AI-08). */
export function ToolActionChips({ actions }: { actions: AssistantAction[] }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Ações executadas">
      {actions.map((action, i) => {
        const content = (
          <>
            {action.type === 'TASK_DELETED' ? (
              <Trash2 aria-hidden />
            ) : action.type === 'TASK_UPDATED' ? (
              <Pencil aria-hidden />
            ) : (
              <Check aria-hidden />
            )}
            <span className="truncate">
              {ACTION_TEXT[action.type]}: {action.label}
            </span>
          </>
        );
        const className =
          'inline-flex max-w-full items-center gap-1.5 rounded-full border border-success/30 bg-success-soft px-3 py-1 text-xs font-medium text-success [&_svg]:size-3.5 [&_svg]:shrink-0';
        return (
          <li key={`${action.taskId}-${i}`} className="max-w-full">
            {action.type === 'TASK_DELETED' ? (
              <span className={className}>{content}</span>
            ) : (
              <Link
                to={`/tasks?task=${action.taskId}`}
                className={cn(className, 'hover:underline')}
              >
                {content}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const CLOSED: Partial<
  Record<PendingAction['status'], { text: string; tone: 'success' | 'neutral' | 'danger' }>
> = {
  EXECUTED: { text: 'Aprovado e executado', tone: 'success' },
  CONFIRMED: { text: 'Aprovado', tone: 'success' },
  REJECTED: { text: 'Recusado', tone: 'neutral' },
  EXPIRED: { text: 'Expirado', tone: 'neutral' },
  FAILED: { text: 'Não executado', tone: 'danger' },
};

/** Cartão de confirmação (ADR-007): nada muda sem o clique, e a prévia vem do servidor. */
export function ConfirmationCard({
  action,
  conversationId,
}: {
  action: PendingAction;
  conversationId: string;
}) {
  const { user } = useAuth();
  const confirm = useConfirmAction(conversationId);
  const reject = useRejectAction(conversationId);
  const busy = confirm.isPending || reject.isPending;
  const closed = CLOSED[action.status];
  const destructive = action.tools.includes('deleteTask');

  return (
    <section
      aria-label="Confirmação necessária"
      className={cn(
        'grid gap-3 rounded-xl border p-4',
        closed
          ? 'border-border bg-surface/60'
          : destructive
            ? 'border-danger/40 bg-danger-soft/40'
            : 'border-warning/40 bg-warning-soft/40',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="grid gap-0.5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {closed ? 'Confirmação' : 'Precisa da sua aprovação'}
          </p>
          <h3 className="font-display text-base font-medium">{action.preview.summary}</h3>
        </div>
        {closed ? (
          <Badge tone={closed.tone}>{closed.text}</Badge>
        ) : (
          <Badge tone="warning">
            <Clock aria-hidden /> expira{' '}
            {new Intl.DateTimeFormat('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
              timeZone: user?.timezone,
            }).format(new Date(action.expiresAt))}
          </Badge>
        )}
      </div>
      <ul className="grid gap-1.5 text-sm">
        {action.preview.items.map((item, i) => (
          <li key={`${item.taskId ?? item.title}-${i}`} className="rounded-md bg-surface px-3 py-2">
            <p className="font-medium break-words">{item.title}</p>
            {item.detail && <p className="text-xs text-muted-foreground">{item.detail}</p>}
          </li>
        ))}
      </ul>
      {action.preview.warnings.map((warning) => (
        <p key={warning} className="flex gap-2 text-xs text-warning">
          <AlertTriangle className="size-4 shrink-0" aria-hidden /> {warning}
        </p>
      ))}
      {!closed && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => reject.mutate(action.id)}
          >
            <X /> Cancelar
          </Button>
          <Button
            size="sm"
            variant={destructive ? 'destructive' : 'primary'}
            disabled={busy}
            onClick={() => confirm.mutate(action.id)}
          >
            <Check /> {confirm.isPending ? 'Executando…' : destructive ? 'Excluir' : 'Aprovar'}
          </Button>
        </div>
      )}
    </section>
  );
}

/** "Ver como o Deltask trabalhou": o trace recolhido sob cada resposta. */
function TraceDisclosure({ runId }: { runId: string }) {
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  const run = useRun(open ? runId : null);
  return (
    <div className="grid w-full gap-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex w-fit items-center gap-1 rounded-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <ChevronDown
          className={cn('size-3.5 transition-transform', open && 'rotate-180')}
          aria-hidden
        />
        Ver como o Deltask trabalhou
      </button>
      {open && (
        <div className="rounded-lg border border-border bg-surface p-3">
          {run.isError ? (
            <p className="text-sm text-danger">Não foi possível carregar o trace.</p>
          ) : !run.data ? (
            <Skeleton className="h-24" />
          ) : (
            <ActivityTrace
              steps={run.data.steps}
              timeZone={user?.timezone ?? 'America/Sao_Paulo'}
            />
          )}
        </div>
      )}
    </div>
  );
}
