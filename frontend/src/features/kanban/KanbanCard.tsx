import { canTransitionTask, TaskStatus, type Task } from '@deltask/shared';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowRightLeft, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { PriorityBadge } from '@/components/common/TaskBadges';
import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { STATUS_LABEL } from '@/features/tasks/labels';
import { TaskDue } from '@/features/tasks/TaskDue';
import { cn } from '@/lib/cn';

export type CardActions = {
  onOpen: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onMove: (task: Task, status: TaskStatus) => void;
};

export function KanbanCardView({
  task,
  actions,
  dragging,
}: {
  task: Task;
  actions?: CardActions;
  dragging?: boolean;
}) {
  const closed = task.status === 'COMPLETED' || task.status === 'CANCELLED';
  return (
    <div
      className={cn(
        'grid gap-2 rounded-md border border-border bg-surface-raised p-3 text-left shadow-sm',
        dragging && 'rotate-1 shadow-lg ring-2 ring-accent',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          className={cn(
            'min-w-0 text-left text-sm font-medium focus-visible:underline focus-visible:outline-none',
            closed && 'text-muted-foreground line-through',
          )}
          onClick={() => actions?.onOpen(task)}
          // Clicar abre os detalhes; arrastar (mais de 6 px) move o cartão. Já as teclas deste
          // botão não devem iniciar o arrasto pelo teclado.
          onKeyDown={(event) => event.stopPropagation()}
        >
          {task.title}
        </button>
        {actions && <CardMenu task={task} actions={actions} />}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <PriorityBadge priority={task.priority} />
        {task.dueDate && <TaskDue task={task} className="text-xs" />}
      </div>
    </div>
  );
}

/** Alternativa ao arrasto (teclado e toque): "Mover para…". */
function CardMenu({ task, actions }: { task: Task; actions: CardActions }) {
  const targets = TaskStatus.filter((s) => s !== task.status && canTransitionTask(task.status, s));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="-mr-1 -mt-1 size-7 shrink-0"
          aria-label={`Ações de ${task.title}`}
          onPointerDown={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel className="flex items-center gap-2 text-xs text-muted-foreground">
          <ArrowRightLeft className="size-3.5" /> Mover para
        </DropdownMenuLabel>
        {targets.map((status) => (
          <DropdownMenuItem key={status} onSelect={() => actions.onMove(task, status)}>
            {STATUS_LABEL[status]}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => actions.onEdit(task)}>
          <Pencil /> Editar
        </DropdownMenuItem>
        <DropdownMenuItem className="text-danger" onSelect={() => actions.onDelete(task)}>
          <Trash2 /> Excluir
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SortableKanbanCard({ task, actions }: { task: Task; actions: CardActions }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { status: task.status },
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        'touch-manipulation rounded-md focus-visible:shadow-glow focus-visible:outline-none',
        isDragging && 'opacity-40',
      )}
      {...attributes}
      {...listeners}
      // O dnd-kit marca o item como "button", o que esconderia os botões internos dos
      // leitores de tela. Como item de lista ele continua focável e arrastável pelo teclado.
      role="listitem"
      aria-roledescription="cartão arrastável"
    >
      <KanbanCardView task={task} actions={actions} />
    </li>
  );
}
