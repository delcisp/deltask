import { TZDate } from '@date-fns/tz';

/**
 * Datas de dia inteiro (ADR-008): gravadas às 12:00 UTC do dia e sempre exibidas como esse
 * dia, sem conversão de fuso. Datas com hora são instantes comuns.
 */
const ALL_DAY_UTC_HOUR = 12;
const DAY_MS = 86_400_000;

/** `YYYY-MM-DD` → instante gravado para uma tarefa de dia inteiro. */
export function allDayToInstant(date: string): Date {
  return new Date(`${date}T${String(ALL_DAY_UTC_HOUR).padStart(2, '0')}:00:00.000Z`);
}

/** Dia (`YYYY-MM-DD`) de um instante no calendário UTC. */
export function utcDate(instant: Date): string {
  return instant.toISOString().slice(0, 10);
}

/**
 * Formatadores por fuso. Criar um `Intl.DateTimeFormat` é caro (dezenas de µs); o calendário
 * formata milhares de datas por requisição. Poucos fusos distintos, então o cache fica pequeno.
 */
const dayFormatters = new Map<string, Intl.DateTimeFormat>();

/** Dia (`YYYY-MM-DD`) de um instante no fuso informado. */
export function dateInTimeZone(instant: Date, timeZone: string): string {
  let formatter = dayFormatters.get(timeZone);
  if (!formatter) {
    // en-CA formata como AAAA-MM-DD.
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    dayFormatters.set(timeZone, formatter);
  }
  return formatter.format(instant);
}

/** Instante da meia-noite de `date` no fuso informado. */
export function startOfDayInTimeZone(date: string, timeZone: string): Date {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return new Date(new TZDate(year, month - 1, day, timeZone).getTime());
}

/** Soma dias a um `YYYY-MM-DD`, sem fuso. */
export function addDays(date: string, days: number): string {
  return utcDate(new Date(Date.parse(`${date}T00:00:00.000Z`) + days * DAY_MS));
}

/** Meia-noite UTC de `date`: limite usado para comparar datas de dia inteiro. */
export function utcMidnight(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}
