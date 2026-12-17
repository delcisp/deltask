import { describe, expect, it } from 'vitest';
import { addDays, allDayToInstant, dateInTimeZone, startOfDayInTimeZone, utcDate } from './time.js';

describe('time', () => {
  it('grava dia inteiro ao meio-dia UTC e lê o mesmo dia de volta', () => {
    const instant = allDayToInstant('2026-12-18');
    expect(instant.toISOString()).toBe('2026-12-18T12:00:00.000Z');
    expect(utcDate(instant)).toBe('2026-12-18');
  });

  it('calcula o dia no fuso do usuário', () => {
    const instant = new Date('2026-12-18T02:00:00Z');
    expect(dateInTimeZone(instant, 'America/Sao_Paulo')).toBe('2026-12-17');
    expect(dateInTimeZone(instant, 'Asia/Tokyo')).toBe('2026-12-18');
  });

  it('calcula a meia-noite local, inclusive com horário de verão', () => {
    expect(startOfDayInTimeZone('2026-12-18', 'America/Sao_Paulo').toISOString()).toBe(
      '2026-12-18T03:00:00.000Z',
    );
    // Nova York: horário de verão começa em 8 de março de 2026.
    expect(startOfDayInTimeZone('2026-03-09', 'America/New_York').toISOString()).toBe(
      '2026-03-09T04:00:00.000Z',
    );
  });

  it('soma dias atravessando meses e anos', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
