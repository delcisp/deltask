import type { Productivity } from '@deltask/shared';

const DAY = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const WEEKDAY = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' });
const noon = (date: string) => new Date(`${date}T12:00:00Z`);

/**
 * Concluídas por dia: uma série, uma cor (accent), barras finas ancoradas na base com topo
 * arredondado, rótulo seletivo (só o máximo) e tooltip por barra. Tabela para leitores de tela.
 */
export function ProductivityChart({ data }: { data: Productivity['completedPerDay'] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const peak = data.reduce((best, d) => (d.count > best.count ? d : best), data[0]!);
  const dense = data.length > 10;
  return (
    <figure className="grid gap-2">
      <div
        className="grid h-40 items-end gap-[2px] border-b border-border"
        style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}
        aria-hidden
      >
        {data.map((day) => {
          const label = `${DAY.format(noon(day.date))}: ${day.count} ${day.count === 1 ? 'concluída' : 'concluídas'}`;
          return (
            <div
              key={day.date}
              className="group relative flex h-full items-end justify-center"
              title={label}
            >
              {day === peak && day.count > 0 && (
                <span
                  className="tabular absolute text-xs text-muted-foreground"
                  style={{ bottom: `calc(${(day.count / max) * 100}% + 4px)` }}
                >
                  {day.count}
                </span>
              )}
              <div
                className="w-full max-w-6 rounded-t-[4px] bg-accent transition-opacity group-hover:opacity-80"
                style={{ height: day.count === 0 ? 0 : `${Math.max(4, (day.count / max) * 100)}%` }}
              />
              <span className="pointer-events-none absolute bottom-full z-10 mb-6 hidden whitespace-nowrap rounded-md border border-border bg-surface-raised px-2 py-1 text-xs shadow-md group-hover:block">
                {label}
              </span>
            </div>
          );
        })}
      </div>
      <div
        className="grid gap-[2px] text-center text-[11px] text-muted-foreground"
        style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}
        aria-hidden
      >
        {data.map((day, i) => (
          <span key={day.date}>
            {dense
              ? i % 5 === 0 || i === data.length - 1
                ? DAY.format(noon(day.date))
                : ''
              : WEEKDAY.format(noon(day.date)).replace('.', '')}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Tarefas concluídas por dia</caption>
        <thead>
          <tr>
            <th>Dia</th>
            <th>Concluídas</th>
          </tr>
        </thead>
        <tbody>
          {data.map((day) => (
            <tr key={day.date}>
              <td>{DAY.format(noon(day.date))}</td>
              <td>{day.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
