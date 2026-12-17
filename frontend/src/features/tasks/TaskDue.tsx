import type { Task } from '@deltask/shared';
import { AlarmClock, CalendarDays } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { cn } from '@/lib/cn';
import { formatDue } from './dates';

/** Vencimento com destaque de atraso (cor + ícone + texto). */
export function TaskDue({ task, className }: { task: Task; className?: string }) {
  const { user } = useAuth();
  const label = formatDue(task, user?.timezone ?? 'UTC');
  if (!label)
    return <span className={cn('text-sm text-muted-foreground', className)}>Sem prazo</span>;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-sm [&_svg]:size-3.5',
        task.isOverdue ? 'font-medium text-danger' : 'text-muted-foreground',
        className,
      )}
    >
      {task.isOverdue ? <AlarmClock aria-hidden /> : <CalendarDays aria-hidden />}
      {label}
      {task.isOverdue && <span className="sr-only"> (atrasada)</span>}
    </span>
  );
}
