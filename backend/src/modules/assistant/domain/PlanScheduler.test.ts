import { describe, expect, it } from 'vitest';
import { schedulePlan } from './PlanScheduler.js';

const items = [
  { title: 'A', estimateHours: 2 },
  { title: 'B', estimateHours: 3 },
  { title: 'C', estimateHours: 1 },
];

describe('PlanScheduler', () => {
  it('distribui pelos dias úteis respeitando as horas por dia', () => {
    // 2026-12-18 é sexta: B não cabe na sexta e vai para segunda (pula o fim de semana).
    const result = schedulePlan({
      items,
      start: '2026-12-18',
      hoursPerDay: 2,
      workDays: 'weekdays',
      existingPerDay: new Map(),
    });
    expect(result.items.map((i) => i.dueDate)).toEqual(['2026-12-18', '2026-12-22', '2026-12-22']);
    expect(result.totalHours).toBe(6);
    expect(result.warnings).toEqual([]);
  });

  it('conta as tarefas que já existem no dia', () => {
    const result = schedulePlan({
      items: [{ title: 'A', estimateHours: 2 }],
      start: '2026-12-21',
      hoursPerDay: 2,
      workDays: 'all',
      existingPerDay: new Map([['2026-12-21', 2]]),
    });
    expect(result.items[0]!.dueDate).toBe('2026-12-22');
  });

  it('comprime até o prazo e avisa quando não cabe', () => {
    const result = schedulePlan({
      items,
      start: '2026-12-21',
      deadline: '2026-12-22',
      hoursPerDay: 1,
      workDays: 'weekdays',
      existingPerDay: new Map(),
    });
    expect(result.items.every((i) => i.dueDate <= '2026-12-22')).toBe(true);
    expect(result.items.at(-1)!.dueDate).toBe('2026-12-22');
    expect(result.warnings[0]).toMatch(/As datas foram comprimidas/);
  });
});
