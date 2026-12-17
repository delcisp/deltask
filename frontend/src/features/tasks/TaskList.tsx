import type { Task } from '@deltask/shared';
import { PriorityBadge, StatusBadge } from '@/components/common/TaskBadges';
import { cn } from '@/lib/cn';
import { CompleteCheckbox } from './CompleteCheckbox';
import { TaskActionsMenu } from './TaskActionsMenu';
import { TaskDue } from './TaskDue';

type Props = {
  tasks: Task[];
  onOpen: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
};

/** Tabela densa no desktop e cartões no mobile (design-system.md §3). */
export function TaskList({ tasks, onOpen, onEdit, onDelete }: Props) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
      {tasks.map((task) => {
        const closed = task.status === 'COMPLETED' || task.status === 'CANCELLED';
        return (
          <li
            key={task.id}
            className="grid grid-cols-[auto_1fr_auto] items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/50 md:grid-cols-[auto_1fr_9rem_8rem_10rem_auto] md:items-center"
          >
            <span className="pt-0.5 md:pt-0">
              <CompleteCheckbox task={task} />
            </span>
            <button
              type="button"
              onClick={() => onOpen(task)}
              className="grid min-w-0 gap-1 text-left focus-visible:outline-none focus-visible:underline"
            >
              <span
                className={cn(
                  'truncate font-medium',
                  closed && 'text-muted-foreground line-through',
                )}
              >
                {task.title}
              </span>
              {task.description && (
                <span className="truncate text-xs text-muted-foreground">{task.description}</span>
              )}
              {/* No mobile, metadados ficam embaixo do título. */}
              <span className="flex flex-wrap items-center gap-2 md:hidden">
                <StatusBadge status={task.status} />
                <PriorityBadge priority={task.priority} />
                <TaskDue task={task} className="text-xs" />
              </span>
            </button>
            <span className="hidden md:block">
              <StatusBadge status={task.status} />
            </span>
            <span className="hidden md:block">
              <PriorityBadge priority={task.priority} />
            </span>
            <span className="hidden md:block">
              <TaskDue task={task} />
            </span>
            <TaskActionsMenu task={task} onEdit={onEdit} onDelete={onDelete} />
          </li>
        );
      })}
    </ul>
  );
}
