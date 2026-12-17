import { describe, expect, it } from 'vitest';
import { formatDay, formatDue, fromDueDate, toDueDate } from './dates';

describe('datas de tarefas', () => {
  it('converte o formulário para a API no fuso do usuário', () => {
    expect(toDueDate('', '', 'America/Sao_Paulo')).toBeNull();
    expect(toDueDate('2026-12-18', '', 'America/Sao_Paulo')).toBe('2026-12-18');
    const iso = toDueDate('2026-12-18', '14:30', 'America/Sao_Paulo')!;
    expect(new Date(iso).toISOString()).toBe('2026-12-18T17:30:00.000Z');
  });

  it('volta da API para o formulário sem mudar o dia', () => {
    expect(fromDueDate({ dueDate: '2026-12-18', dueHasTime: false }, 'Asia/Tokyo')).toEqual({
      date: '2026-12-18',
      time: '',
    });
    expect(
      fromDueDate({ dueDate: '2026-12-18T02:30:00.000Z', dueHasTime: true }, 'America/Sao_Paulo'),
    ).toEqual({ date: '2026-12-17', time: '23:30' });
  });

  it('formata dias relativos', () => {
    const today = '2026-12-18';
    expect(formatDay('2026-12-18', today)).toBe('Hoje');
    expect(formatDay('2026-12-19', today)).toBe('Amanhã');
    expect(formatDay('2026-12-17', today)).toBe('Ontem');
    expect(formatDay('2026-12-25', today)).toMatch(/25 de dez/);
    expect(formatDay('2027-01-05', today)).toMatch(/2027/);
    expect(
      formatDue(
        { dueDate: '2026-12-18T17:30:00.000Z', dueHasTime: true },
        'America/Sao_Paulo',
        new Date('2026-12-18T12:00:00Z'),
      ),
    ).toBe('Hoje, 14:30');
  });
});
