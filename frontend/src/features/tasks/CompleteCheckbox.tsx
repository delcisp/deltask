import type { Task } from '@deltask/shared';
import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useToggleComplete } from './queries';

/** Concluir/reabrir com um clique. Canceladas não podem ser concluídas direto. */
export function CompleteCheckbox({ task }: { task: Task }) {
  const toggle = useToggleComplete();
  const done = task.status === 'COMPLETED';
  const disabled = task.status === 'CANCELLED' || toggle.isPending;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={done ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        toggle.mutate(task);
      }}
      className={cn(
        'flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors focus-visible:shadow-glow focus-visible:outline-none disabled:opacity-40',
        done ? 'border-success bg-success text-white' : 'border-border hover:border-accent',
      )}
    >
      {done && <Check className="size-3" strokeWidth={3} />}
    </button>
  );
}
