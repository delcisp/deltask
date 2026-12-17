import type { Task } from '@deltask/shared';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { ErrorState } from '@/components/common/States';
import { PriorityBadge, StatusBadge } from '@/components/common/TaskBadges';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useAuth } from '@/features/auth/AuthContext';
import { tasksApi } from '@/features/tasks/api';
import { dateInTimeZone, fromDueDate } from '@/features/tasks/dates';
import { taskKeys } from '@/features/tasks/queries';
import { cn } from '@/lib/cn';
import {
  addMonths,
  dayTitle,
  monthGrid,
  monthTitle,
  WEEKDAY_SHORT,
  weekDays,
  weekTitle,
} from './grid';
import { addDays } from '@/features/tasks/dates';

type Mode = 'month' | 'week';

const PRIORITY_DOT: Record<Task['priority'], string> = {
  LOW: 'bg-muted-foreground',
  MEDIUM: 'bg-info',
  HIGH: 'bg-warning',
  URGENT: 'bg-danger',
};

type Props = {
  onOpen: (task: Task) => void;
  onCreate: (date: string) => void;
};

export function CalendarView({ onOpen, onCreate }: Props) {
  const { user } = useAuth();
  const timeZone = user?.timezone ?? 'UTC';
  const today = dateInTimeZone(new Date(), timeZone);
  const [mode, setMode] = useState<Mode>('month');
  const [cursor, setCursor] = useState(today);
  const [selected, setSelected] = useState(today);

  const weeks = mode === 'month' ? monthGrid(cursor) : [weekDays(cursor)];
  const from = weeks[0]![0]!;
  const to = weeks.at(-1)!.at(-1)!;
  const calendar = useQuery({
    queryKey: taskKeys.calendar(from, to),
    queryFn: () => tasksApi.calendar(from, to),
  });
  const days = calendar.data?.days ?? {};

  const shift = (direction: 1 | -1) =>
    setCursor((c) => (mode === 'month' ? addMonths(c, direction) : addDays(c, 7 * direction)));

  const selectedTasks = days[selected] ?? [];
  const currentMonth = cursor.slice(0, 7);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <Card className="grid gap-4 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto font-display text-lg font-medium" aria-live="polite">
            {mode === 'month' ? monthTitle(cursor) : weekTitle(cursor)}
          </h2>
          <SegmentedControl<Mode>
            label="Visualização"
            value={mode}
            onValueChange={setMode}
            options={[
              { value: 'month', label: 'Mês' },
              { value: 'week', label: 'Semana' },
            ]}
          />
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="size-9"
              aria-label="Anterior"
              onClick={() => shift(-1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => {
                setCursor(today);
                setSelected(today);
              }}
            >
              Hoje
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="size-9"
              aria-label="Próximo"
              onClick={() => shift(1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>

        {calendar.isError ? (
          <ErrorState
            message="Não foi possível carregar o calendário."
            onRetry={() => void calendar.refetch()}
          />
        ) : (
          <div
            role="grid"
            aria-label="Calendário"
            aria-busy={calendar.isPending}
            className="grid gap-px overflow-hidden rounded-md border border-border bg-border"
          >
            <div role="row" className="grid grid-cols-7 gap-px">
              {WEEKDAY_SHORT.map((label) => (
                <div
                  role="columnheader"
                  key={label}
                  className="bg-surface px-2 py-1.5 text-center text-xs font-medium text-muted-foreground"
                >
                  {label}
                </div>
              ))}
            </div>
            {weeks.map((week) => (
              <div role="row" key={week[0]} className="grid grid-cols-7 gap-px">
                {week.map((day) => (
                  <DayCell
                    key={day}
                    day={day}
                    tasks={days[day] ?? []}
                    loading={calendar.isPending}
                    isToday={day === today}
                    isSelected={day === selected}
                    outside={mode === 'month' && day.slice(0, 7) !== currentMonth}
                    tall={mode === 'week'}
                    onSelect={() => setSelected(day)}
                    onOpen={onOpen}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="grid content-start gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-medium">{dayTitle(selected)}</h2>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label="Nova tarefa neste dia"
            onClick={() => onCreate(selected)}
          >
            <Plus />
          </Button>
        </div>
        {selectedTasks.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nada vence neste dia.</p>
        ) : (
          <ul className="grid gap-2">
            {selectedTasks.map((task) => (
              <li key={task.id}>
                <button
                  type="button"
                  onClick={() => onOpen(task)}
                  className="grid w-full gap-1.5 rounded-md border border-border p-3 text-left hover:bg-muted/50 focus-visible:shadow-glow focus-visible:outline-none"
                >
                  <span className="text-sm font-medium">{task.title}</span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={task.status} />
                    <PriorityBadge priority={task.priority} />
                    {task.dueHasTime && (
                      <span className="text-xs text-muted-foreground">
                        {fromDueDate(task, timeZone).time}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function DayCell({
  day,
  tasks,
  loading,
  isToday,
  isSelected,
  outside,
  tall,
  onSelect,
  onOpen,
}: {
  day: string;
  tasks: Task[];
  loading: boolean;
  isToday: boolean;
  isSelected: boolean;
  outside: boolean;
  tall: boolean;
  onSelect: () => void;
  onOpen: (task: Task) => void;
}) {
  const overdue = tasks.some((t) => t.isOverdue);
  const visible = tasks.slice(0, tall ? 8 : 3);
  return (
    <div
      role="gridcell"
      aria-selected={isSelected}
      className={cn(
        'flex flex-col gap-1 bg-surface p-1.5 text-left',
        tall ? 'min-h-64' : 'min-h-20 sm:min-h-24',
        outside && 'bg-surface/60 text-muted-foreground',
        isSelected && 'ring-2 ring-inset ring-accent',
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-label={`${dayTitle(day)}: ${tasks.length} ${tasks.length === 1 ? 'tarefa' : 'tarefas'}${overdue ? ', com atraso' : ''}`}
        className={cn(
          'flex size-7 items-center justify-center self-start rounded-full text-xs font-medium focus-visible:shadow-glow focus-visible:outline-none',
          isToday && 'bg-primary text-primary-foreground',
          !isToday && 'hover:bg-muted',
          overdue && !isToday && 'text-danger ring-1 ring-danger',
        )}
      >
        {Number(day.slice(8))}
      </button>
      {loading ? (
        <Skeleton className="h-3 w-3/4" />
      ) : (
        <>
          {/* No mobile, só os pontos; no desktop, os títulos. */}
          <span className="flex flex-wrap gap-1 sm:hidden" aria-hidden>
            {tasks.slice(0, 4).map((t) => (
              <span key={t.id} className={cn('size-1.5 rounded-full', PRIORITY_DOT[t.priority])} />
            ))}
          </span>
          <ul className="hidden gap-0.5 sm:grid">
            {visible.map((task) => (
              <li key={task.id}>
                <button
                  type="button"
                  onClick={() => onOpen(task)}
                  className={cn(
                    'flex w-full items-start gap-1 rounded-sm px-1 py-0.5 text-left text-xs hover:bg-muted',
                    !tall && 'truncate',
                    task.status === 'COMPLETED' && 'text-muted-foreground line-through',
                    task.isOverdue && 'text-danger',
                  )}
                >
                  <span
                    className={cn(
                      'mt-1 size-1.5 shrink-0 rounded-full',
                      PRIORITY_DOT[task.priority],
                    )}
                    aria-hidden
                  />
                  <span className={tall ? 'break-words' : 'truncate'}>{task.title}</span>
                </button>
              </li>
            ))}
            {tasks.length > visible.length && (
              <li>
                <button
                  type="button"
                  onClick={onSelect}
                  className="px-1 text-xs text-muted-foreground hover:underline"
                >
                  +{tasks.length - visible.length} mais
                </button>
              </li>
            )}
          </ul>
        </>
      )}
    </div>
  );
}
