import { TaskPriority, type DashboardSummary } from '@deltask/shared';
import { PRIORITY_LABEL } from '@/features/tasks/labels';

/** Abertas por prioridade: barras horizontais de uma cor, com o rótulo e o valor sempre visíveis. */
export function PriorityBars({ data }: { data: DashboardSummary['byPriority'] }) {
  const max = Math.max(1, ...TaskPriority.map((p) => data[p]));
  return (
    <dl className="grid gap-3">
      {[...TaskPriority].reverse().map((priority) => (
        <div key={priority} className="grid grid-cols-[5.5rem_1fr_2rem] items-center gap-3 text-sm">
          <dt className="text-muted-foreground">{PRIORITY_LABEL[priority]}</dt>
          <div className="h-2 rounded-full bg-muted" aria-hidden>
            <div
              className="h-full rounded-full bg-accent"
              style={{ width: `${(data[priority] / max) * 100}%` }}
            />
          </div>
          <dd className="tabular text-right font-medium">{data[priority]}</dd>
        </div>
      ))}
    </dl>
  );
}
