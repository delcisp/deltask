import { canTransitionTask, TaskStatus, type Task, type TaskPage } from '@deltask/shared';
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type KeyboardCoordinateGetter,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { ErrorState } from '@/components/common/States';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { toast } from '@/components/ui/Toaster';
import { tasksApi, type TaskListParams } from '@/features/tasks/api';
import { STATUS_LABEL } from '@/features/tasks/labels';
import { taskKeys, useChangeStatus } from '@/features/tasks/queries';
import { cn } from '@/lib/cn';
import { COLUMN_LIMIT } from './constants';
import { KanbanCardView, SortableKanbanCard, type CardActions } from './KanbanCard';
import { dropPosition } from './positions';

const columnParams = (status: TaskStatus): TaskListParams => ({
  status,
  sort: 'position:asc',
  pageSize: String(COLUMN_LIMIT),
});

const COLUMN_PREFIX = 'column:';

type BoardActions = Omit<CardActions, 'onMove'> & { onCreate: (status: TaskStatus) => void };

export function KanbanBoard({ actions }: { actions: BoardActions }) {
  const queryClient = useQueryClient();
  const changeStatus = useChangeStatus();
  const [active, setActive] = useState<Task | null>(null);

  const queries = useQueries({
    queries: TaskStatus.map((status) => ({
      queryKey: taskKeys.list(columnParams(status)),
      queryFn: () => tasksApi.list(columnParams(status)),
    })),
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: boardKeyboardCoordinates }),
  );

  if (queries.some((q) => q.isError)) {
    return (
      <ErrorState
        message="Não foi possível carregar o quadro."
        onRetry={() => queries.forEach((q) => void q.refetch())}
      />
    );
  }

  const columns = Object.fromEntries(
    TaskStatus.map((status, i) => [status, queries[i]?.data]),
  ) as Record<TaskStatus, TaskPage | undefined>;
  const findTask = (id: string) =>
    TaskStatus.flatMap((s) => columns[s]?.items ?? []).find((t) => t.id === id);

  /** Atualiza o cache na hora (otimista); o servidor confirma ou o cache é refeito. */
  const move = (task: Task, to: TaskStatus, position: number) => {
    if (!canTransitionTask(task.status, to)) {
      toast.error(
        `Uma tarefa ${STATUS_LABEL[task.status].toLowerCase()} não pode ir para ${STATUS_LABEL[to]}.`,
      );
      return;
    }
    const moved: Task = { ...task, status: to, position };
    queryClient.setQueryData<TaskPage>(
      taskKeys.list(columnParams(task.status)),
      (page) =>
        page && {
          ...page,
          items: page.items.filter((t) => t.id !== task.id),
          total: page.total - (task.status === to ? 0 : 1),
        },
    );
    queryClient.setQueryData<TaskPage>(
      taskKeys.list(columnParams(to)),
      (page) =>
        page && {
          ...page,
          items: [...page.items.filter((t) => t.id !== task.id), moved].sort(
            (a, b) => a.position - b.position,
          ),
          total: page.total + (task.status === to ? 0 : 1),
        },
    );
    changeStatus.mutate({ id: task.id, input: { status: to, position } });
  };

  const onDragStart = ({ active: dragged }: DragStartEvent) => {
    setActive(findTask(String(dragged.id)) ?? null);
  };

  const onDragEnd = ({ active: dragged, over }: DragEndEvent) => {
    setActive(null);
    const task = findTask(String(dragged.id));
    if (!task || !over) return;
    const overId = String(over.id);
    const to = overId.startsWith(COLUMN_PREFIX)
      ? (overId.slice(COLUMN_PREFIX.length) as TaskStatus)
      : findTask(overId)?.status;
    if (!to) return;
    const target = columns[to]?.items ?? [];
    const overIndex = overId.startsWith(COLUMN_PREFIX)
      ? null
      : target.findIndex((t) => t.id === overId);
    if (to === task.status && target[overIndex ?? -1]?.id === task.id) return;
    move(task, to, dropPosition(target, task.id, overIndex, to === task.status));
  };

  const cardActions: CardActions = {
    ...actions,
    onMove: (task, to) => {
      const target = columns[to]?.items ?? [];
      move(task, to, dropPosition(target, task.id, null, false));
    },
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActive(null)}
      accessibility={{ announcements: announcements(findTask), screenReaderInstructions }}
    >
      <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-4 lg:overflow-visible">
        {TaskStatus.map((status) => (
          <KanbanColumn
            key={status}
            status={status}
            page={columns[status]}
            actions={cardActions}
            onCreate={() => actions.onCreate(status)}
            activeStatus={active?.status}
          />
        ))}
      </div>
      <DragOverlay>{active && <KanbanCardView task={active} dragging />}</DragOverlay>
    </DndContext>
  );
}

function KanbanColumn({
  status,
  page,
  actions,
  onCreate,
  activeStatus,
}: {
  status: TaskStatus;
  page: TaskPage | undefined;
  actions: CardActions;
  onCreate: () => void;
  activeStatus: TaskStatus | undefined;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `${COLUMN_PREFIX}${status}` });
  const blocked = activeStatus !== undefined && !canTransitionTask(activeStatus, status);
  const items = page?.items ?? [];
  return (
    <section
      aria-label={STATUS_LABEL[status]}
      className={cn(
        'flex w-[82vw] max-w-80 shrink-0 snap-start flex-col gap-3 rounded-lg border border-border bg-muted/40 p-3 transition-colors sm:w-72 lg:w-auto lg:max-w-none',
        isOver && !blocked && 'border-accent bg-accent-soft/40',
        blocked && 'opacity-50',
      )}
    >
      <header className="flex items-center justify-between px-1">
        <h2 className="flex items-center gap-2 text-sm font-medium">
          {STATUS_LABEL[status]}
          <span className="rounded-full bg-surface px-2 py-0.5 font-mono text-xs text-muted-foreground">
            {page ? page.total : '…'}
          </span>
        </h2>
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label={`Nova tarefa em ${STATUS_LABEL[status]}`}
          onClick={onCreate}
        >
          <Plus />
        </Button>
      </header>
      {!page ? (
        <div className="grid gap-2">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : (
        <SortableContext
          id={status}
          items={items.map((t) => t.id)}
          strategy={verticalListSortingStrategy}
        >
          <ul ref={setNodeRef} className="grid min-h-24 content-start gap-2">
            {items.map((task) => (
              <SortableKanbanCard key={task.id} task={task} actions={actions} />
            ))}
            {items.length === 0 && (
              <li className="rounded-md border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
                Arraste tarefas para cá
              </li>
            )}
          </ul>
          {page.total > items.length && (
            <p className="px-1 text-xs text-muted-foreground">
              Mostrando {items.length} de {page.total}. Use a lista para ver todas.
            </p>
          )}
        </SortableContext>
      )}
    </section>
  );
}

/**
 * Teclado: ↑/↓ reordenam dentro da coluna (padrão do dnd-kit); ←/→ pulam para o topo da
 * coluna vizinha. O padrão do dnd-kit não troca de coluna de forma confiável neste layout.
 */
const boardKeyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
  if (event.code !== 'ArrowRight' && event.code !== 'ArrowLeft') {
    return sortableKeyboardCoordinates(event, args);
  }
  const { collisionRect, droppableContainers } = args.context;
  if (!collisionRect) return undefined;
  const centerX = collisionRect.left + collisionRect.width / 2;
  const columns = droppableContainers
    .getEnabled()
    .filter((c) => String(c.id).startsWith(COLUMN_PREFIX) && c.rect.current)
    .map((c) => c.rect.current!)
    .sort((a, b) => a.left - b.left);
  const target =
    event.code === 'ArrowRight'
      ? columns.find((rect) => rect.left > centerX)
      : columns.findLast((rect) => rect.right < centerX);
  if (!target) return undefined;
  event.preventDefault();
  return { x: target.left + (target.width - collisionRect.width) / 2, y: target.top + 4 };
};

const screenReaderInstructions = {
  draggable:
    'Para mover, pressione espaço ou Enter. Setas para cima e para baixo mudam a ordem; para os lados, a coluna. Espaço ou Enter soltam e Esc cancela. O menu do cartão também tem a opção Mover para.',
};

function announcements(findTask: (id: string) => Task | undefined): Announcements {
  const title = (id: string | number) => findTask(String(id))?.title ?? 'Tarefa';
  const where = (id: string | number | undefined) => {
    if (id === undefined) return 'fora do quadro';
    const key = String(id);
    const status = key.startsWith(COLUMN_PREFIX)
      ? (key.slice(COLUMN_PREFIX.length) as TaskStatus)
      : findTask(key)?.status;
    return status ? `na coluna ${STATUS_LABEL[status]}` : 'no quadro';
  };
  return {
    onDragStart: ({ active }) => `${title(active.id)} selecionada.`,
    onDragOver: ({ active, over }) => `${title(active.id)} ${where(over?.id)}.`,
    onDragEnd: ({ active, over }) => `${title(active.id)} solta ${where(over?.id)}.`,
    onDragCancel: ({ active }) => `Movimento de ${title(active.id)} cancelado.`,
  };
}
