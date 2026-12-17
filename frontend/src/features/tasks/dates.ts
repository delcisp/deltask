import { TZDate } from '@date-fns/tz';
import type { Task } from '@deltask/shared';

/** `YYYY-MM-DD` de um instante no fuso informado. */
export function dateInTimeZone(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}

export function addDays(date: string, days: number): string {
  const ms = Date.parse(`${date}T00:00:00Z`) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Valor do formulário → `dueDate` da API (ADR-008): só a data vira dia inteiro; data e hora
 * viram ISO com o fuso do usuário.
 */
export function toDueDate(date: string, time: string, timeZone: string): string | null {
  if (!date) return null;
  if (!time) return date;
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const [h, min] = time.split(':').map(Number) as [number, number];
  return new TZDate(y, m - 1, d, h, min, timeZone).toISOString();
}

/** `dueDate` da API → campos do formulário, no fuso do usuário. */
export function fromDueDate(
  task: Pick<Task, 'dueDate' | 'dueHasTime'>,
  timeZone: string,
): { date: string; time: string } {
  if (!task.dueDate) return { date: '', time: '' };
  if (!task.dueHasTime) return { date: task.dueDate, time: '' };
  const instant = new Date(task.dueDate);
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(instant);
  return { date: dateInTimeZone(instant, timeZone), time };
}

/** Dia em que a tarefa vence, no calendário do usuário. */
export function dueDay(task: Pick<Task, 'dueDate' | 'dueHasTime'>, timeZone: string) {
  return fromDueDate(task, timeZone).date || null;
}

const MONTH_DAY = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const FULL_DATE = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** Texto curto do dia: "Hoje", "Amanhã", "Ontem" ou "18 de dez." (com ano se for outro). */
export function formatDay(date: string, today: string): string {
  if (date === today) return 'Hoje';
  if (date === addDays(today, 1)) return 'Amanhã';
  if (date === addDays(today, -1)) return 'Ontem';
  const instant = new Date(`${date}T12:00:00Z`);
  return date.slice(0, 4) === today.slice(0, 4)
    ? MONTH_DAY.format(instant)
    : FULL_DATE.format(instant);
}

/** Vencimento legível no fuso do usuário, ou `null` sem prazo. */
export function formatDue(
  task: Pick<Task, 'dueDate' | 'dueHasTime'>,
  timeZone: string,
  now: Date = new Date(),
): string | null {
  const { date, time } = fromDueDate(task, timeZone);
  if (!date) return null;
  const day = formatDay(date, dateInTimeZone(now, timeZone));
  return time ? `${day}, ${time}` : day;
}
