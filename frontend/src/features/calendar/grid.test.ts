import { describe, expect, it } from 'vitest';
import { addMonths, monthGrid, monthTitle, startOfWeek, weekDays } from './grid';

describe('grade do calendário', () => {
  it('cobre o mês inteiro em semanas de domingo a sábado', () => {
    const grid = monthGrid('2026-12-18');
    expect(grid[0]![0]).toBe('2026-11-29');
    expect(grid.at(-1)!.at(-1)).toBe('2027-01-02');
    expect(grid).toHaveLength(5);
    expect(grid.every((week) => week.length === 7)).toBe(true);
  });

  it('navega entre meses e semanas', () => {
    expect(addMonths('2026-12-18', 1)).toBe('2027-01-01');
    expect(addMonths('2026-01-31', -1)).toBe('2025-12-01');
    expect(startOfWeek('2026-12-18')).toBe('2026-12-13');
    expect(weekDays('2026-12-18')).toHaveLength(7);
    expect(monthTitle('2026-12-01')).toMatch(/^Dezembro de 2026$/);
  });
});
