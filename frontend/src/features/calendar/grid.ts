import { addDays } from '@/features/tasks/dates';

/** Dia da semana (0 = domingo) de um `YYYY-MM-DD`. */
export function weekday(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

export function startOfWeek(date: string): string {
  return addDays(date, -weekday(date));
}

export function startOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

export function addMonths(date: string, months: number): string {
  const [y, m] = date.split('-').map(Number) as [number, number];
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  return `${year}-${String(month).padStart(2, '0')}-01`;
}

/** Semanas (domingo a sábado) que cobrem o mês de `date`: 4 a 6 linhas de 7 dias. */
export function monthGrid(date: string): string[][] {
  const first = startOfMonth(date);
  const next = addMonths(first, 1);
  const weeks: string[][] = [];
  let cursor = startOfWeek(first);
  while (cursor < next) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(cursor, i)));
    cursor = addDays(cursor, 7);
  }
  return weeks;
}

export function weekDays(date: string): string[] {
  const start = startOfWeek(date);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

const MONTH_TITLE = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const DAY_TITLE = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const SHORT = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

const noon = (date: string) => new Date(`${date}T12:00:00Z`);

export function monthTitle(date: string): string {
  const text = MONTH_TITLE.format(noon(date));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function dayTitle(date: string): string {
  const text = DAY_TITLE.format(noon(date));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function weekTitle(date: string): string {
  const days = weekDays(date);
  return `${SHORT.format(noon(days[0]!))} – ${SHORT.format(noon(days[6]!))}`;
}

export const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
