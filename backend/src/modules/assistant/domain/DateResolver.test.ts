import { describe, expect, it } from 'vitest';
import { dayTable, resolveDate } from './DateResolver.js';

// Quinta-feira, 17/12/2026, 15:00 em São Paulo.
const ctx = { now: new Date('2026-12-17T18:00:00Z'), timeZone: 'America/Sao_Paulo' };

describe('resolveDate', () => {
  it.each([
    ['2026-12-18', '2026-12-18'],
    ['amanhã', '2026-12-18'],
    ['Amanha', '2026-12-18'],
    ['hoje', '2026-12-17'],
    ['depois de amanhã', '2026-12-19'],
    ['segunda-feira', '2026-12-21'],
    ['na segunda', '2026-12-21'],
    ['próxima sexta', '2026-12-18'],
    ['quinta', '2026-12-24'],
    ['21/12', '2026-12-21'],
    ['05/01', '2027-01-05'],
    ['05/01/2027', '2027-01-05'],
  ])('%s → %s', (input, expected) => {
    expect(resolveDate(input, ctx)).toEqual({ ok: true, value: expected });
  });

  it('interpreta data e hora sem fuso no fuso do usuário', () => {
    expect(resolveDate('2026-12-18T14:30', ctx)).toEqual({
      ok: true,
      value: '2026-12-18T17:30:00.000Z',
    });
  });

  it('mantém o instante de um ISO com fuso', () => {
    expect(resolveDate('2026-12-18T14:30:00-03:00', ctx)).toEqual({
      ok: true,
      value: '2026-12-18T17:30:00.000Z',
    });
  });

  it('expressões vagas pedem esclarecimento (RN-07)', () => {
    for (const input of ['semana que vem', 'logo', 'fim do mês']) {
      expect(resolveDate(input, ctx)).toMatchObject({ ok: false, code: 'AMBIGUOUS_DATE' });
    }
  });

  it('recusa datas inexistentes ou absurdas', () => {
    expect(resolveDate('2026-02-30', ctx)).toMatchObject({ ok: false, code: 'VALIDATION' });
    expect(resolveDate('2099-01-01', ctx)).toMatchObject({ ok: false, code: 'VALIDATION' });
    expect(resolveDate('2020-01-01', ctx)).toMatchObject({ ok: false, code: 'VALIDATION' });
  });
});

describe('dayTable', () => {
  it('lista hoje, amanhã e os dias seguintes com a data', () => {
    const table = dayTable(ctx.now, ctx.timeZone);
    expect(table[0]).toBe('hoje (quinta-feira) = 2026-12-17');
    expect(table[1]).toBe('amanhã (sexta-feira) = 2026-12-18');
    expect(table).toContain('segunda-feira = 2026-12-21');
  });

  it('usa o dia no fuso do usuário, não o UTC', () => {
    const late = new Date('2026-12-18T01:30:00Z'); // 22:30 do dia 17 em São Paulo
    expect(dayTable(late, 'America/Sao_Paulo')[0]).toContain('2026-12-17');
  });
});
