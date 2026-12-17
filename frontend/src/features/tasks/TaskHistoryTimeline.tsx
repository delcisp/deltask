import type { TaskHistoryEntry } from '@deltask/shared';
import { Bot, User } from 'lucide-react';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/common/States';
import { ACTION_LABEL, FIELD_LABEL, describeValue } from './labels';
import { useTaskHistory } from './queries';

const DATE_TIME = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export function TaskHistoryTimeline({ taskId }: { taskId: string }) {
  const history = useTaskHistory(taskId);
  if (history.isPending) return <Skeleton className="h-24" />;
  if (history.isError) return <ErrorState onRetry={() => void history.refetch()} />;
  return (
    <ol className="grid gap-3 border-l border-border pl-4">
      {history.data.items.map((entry) => (
        <HistoryItem key={entry.id} entry={entry} />
      ))}
    </ol>
  );
}

export function HistoryItem({
  entry,
  title,
}: {
  entry: Omit<TaskHistoryEntry, 'taskId'>;
  title?: string;
}) {
  const Icon = entry.source === 'AGENT' ? Bot : User;
  const changes =
    entry.action === 'UPDATED' || entry.action === 'STATUS_CHANGED'
      ? Object.keys(entry.newData ?? {})
      : [];
  return (
    <li className="relative grid gap-1 text-sm">
      <span className="absolute -left-[25px] top-0.5 flex size-4 items-center justify-center rounded-full bg-surface text-muted-foreground">
        <Icon className="size-3.5" aria-hidden />
      </span>
      <p>
        <span className="font-medium">{ACTION_LABEL[entry.action]}</span>
        {title && <> · {title}</>}
        <span className="text-muted-foreground">
          {' '}
          · {entry.source === 'AGENT' ? 'Assistente' : 'Você'} ·{' '}
          <time dateTime={entry.createdAt}>{DATE_TIME.format(new Date(entry.createdAt))}</time>
        </span>
      </p>
      {changes.length > 0 && (
        <ul className="grid gap-0.5 text-xs text-muted-foreground">
          {changes.map((field) => (
            <li key={field}>
              {FIELD_LABEL[field] ?? field}:{' '}
              <s>{describeValue(field, entry.previousData?.[field])}</s> →{' '}
              <span className="text-foreground">
                {describeValue(field, entry.newData?.[field])}
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
