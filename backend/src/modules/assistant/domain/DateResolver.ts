import { TZDate } from '@date-fns/tz';
import { addDays, dateInTimeZone } from '../../../shared/time.js';

export type DateResolution =
  { ok: true; value: string } | { ok: false; code: 'AMBIGUOUS_DATE' | 'VALIDATION'; hint: string };

export const WEEKDAYS_PT = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
] as const;

const WEEKDAY_ALIASES: Record<string, number> = {
  domingo: 0,
  sunday: 0,
  segunda: 1,
  'segunda-feira': 1,
  monday: 1,
  terca: 2,
  'terca-feira': 2,
  tuesday: 2,
  quarta: 3,
  'quarta-feira': 3,
  wednesday: 3,
  quinta: 4,
  'quinta-feira': 4,
  thursday: 4,
  sexta: 5,
  'sexta-feira': 5,
  friday: 5,
  sabado: 6,
  saturday: 6,
};

const MAX_YEARS_AHEAD = 5;

/** Dia da semana (0 = domingo) de um `YYYY-MM-DD`. */
export function weekday(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

function normalizeWord(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/^(na|no|nesta|neste|esta|este|proxima|proximo|next|on)\s+/, '')
    .replace(/\s+/g, ' ');
}

/**
 * Resolve a data que o modelo mandou (RN-07). Aceita o formato da API, data e hora sem fuso
 * (interpretada no fuso do usuário), dd/mm/aaaa e as palavras mais comuns ("amanhã",
 * "segunda-feira"), para não depender do modelo fazer contas de calendário. Expressões sem
 * referência clara viram AMBIGUOUS_DATE, e o modelo pergunta ao usuário.
 */
export function resolveDate(
  input: string,
  context: { now: Date; timeZone: string },
): DateResolution {
  const raw = input.trim();
  const today = dateInTimeZone(context.now, context.timeZone);

  const result = parse(raw, today, context.timeZone);
  if (!result) {
    return {
      ok: false,
      code: 'AMBIGUOUS_DATE',
      hint: 'Data não reconhecida. Use AAAA-MM-DD (tabela de dias no início) ou pergunte ao usuário qual dia ele quer.',
    };
  }
  const day = result.slice(0, 10);
  const minDay = addDays(today, -366);
  const maxDay = addDays(today, 366 * MAX_YEARS_AHEAD);
  if (!isRealDate(day) || day < minDay || day > maxDay) {
    return {
      ok: false,
      code: 'VALIDATION',
      hint: `Data inválida ou fora do intervalo aceito (${minDay} a ${maxDay}).`,
    };
  }
  return { ok: true, value: result };
}

function parse(raw: string, today: string, timeZone: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  // ISO com fuso (Z ou ±hh:mm): já é um instante.
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i.test(raw)) {
    const instant = new Date(raw.replace(' ', 'T'));
    return Number.isNaN(instant.getTime()) ? null : instant.toISOString();
  }
  // Data e hora sem fuso: hora local do usuário.
  const local = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(raw);
  if (local) {
    const [, y, mo, d, h, mi] = local.map(Number) as number[];
    if (!isRealDate(raw.slice(0, 10)) || h! > 23 || mi! > 59) return null;
    return new Date(new TZDate(y!, mo! - 1, d!, h!, mi!, 0, timeZone).getTime()).toISOString();
  }
  const br = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(raw);
  if (br) {
    const day = br[1]!.padStart(2, '0');
    const month = br[2]!.padStart(2, '0');
    let year = br[3] ?? today.slice(0, 4);
    let date = `${year}-${month}-${day}`;
    // Sem ano e já passou: o próximo ano.
    if (!br[3] && date < today) {
      year = String(Number(year) + 1);
      date = `${year}-${month}-${day}`;
    }
    return date;
  }

  const word = normalizeWord(raw);
  if (word === 'hoje' || word === 'today') return today;
  if (word === 'amanha' || word === 'tomorrow') return addDays(today, 1);
  if (word === 'depois de amanha' || word === 'day after tomorrow') return addDays(today, 2);
  const target = WEEKDAY_ALIASES[word];
  if (target !== undefined) {
    // Sempre a próxima ocorrência; o próprio dia de hoje vira a semana seguinte.
    const delta = (target - weekday(today) + 7) % 7 || 7;
    return addDays(today, delta);
  }
  return null;
}

function isRealDate(date: string): boolean {
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
}

/**
 * Tabela dos próximos dias para o system prompt (ai-agents.md §4): o modelo copia a data em vez
 * de calcular.
 */
export function dayTable(now: Date, timeZone: string, days = 8): string[] {
  const today = dateInTimeZone(now, timeZone);
  const lines: string[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    const label = i === 0 ? 'hoje' : i === 1 ? 'amanhã' : WEEKDAYS_PT[weekday(date)]!;
    const suffix = i <= 1 ? ` (${WEEKDAYS_PT[weekday(date)]})` : '';
    lines.push(`${label}${suffix} = ${date}`);
  }
  return lines;
}
