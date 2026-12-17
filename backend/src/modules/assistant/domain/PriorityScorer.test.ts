import { describe, expect, it } from 'vitest';
import { rankTasks, scoreTask, type ScorableTask } from './PriorityScorer.js';

const now = new Date('2026-12-17T15:00:00Z');
const tz = 'America/Sao_Paulo';
const base: ScorableTask = {
  id: 'a',
  title: 'Tarefa',
  priority: 'MEDIUM',
  status: 'PENDING',
  dueDay: null,
  isOverdue: false,
};

describe('PriorityScorer', () => {
  it('atrasada sobe para urgente com o motivo', () => {
    const s = scoreTask({ ...base, dueDay: '2026-12-14', isOverdue: true }, now, tz);
    expect(s.suggested).toBe('URGENT');
    expect(s.reason).toBe('Subir de média para urgente: está atrasada há 3 dias');
  });

  it('vence amanhã → pelo menos alta', () => {
    const s = scoreTask({ ...base, dueDay: '2026-12-18' }, now, tz);
    expect(s.suggested).toBe('HIGH');
    expect(s.reason).toContain('vence amanhã');
  });

  it('nunca baixa uma prioridade escolhida pelo usuário', () => {
    const s = scoreTask({ ...base, priority: 'URGENT', dueDay: '2027-02-01' }, now, tz);
    expect(s.suggested).toBe('URGENT');
    expect(s.reason).toMatch(/^Manter urgente/);
  });

  it('ordena por pontuação: atrasada antes de prazo próximo, antes de sem prazo', () => {
    const ranked = rankTasks(
      [
        { ...base, id: 'sem', title: 'Sem prazo', priority: 'HIGH' },
        { ...base, id: 'prox', title: 'Amanhã', dueDay: '2026-12-18' },
        {
          ...base,
          id: 'late',
          title: 'Atrasada',
          priority: 'LOW',
          dueDay: '2026-12-10',
          isOverdue: true,
        },
      ],
      now,
      tz,
    );
    expect(ranked.map((r) => r.taskId)).toEqual(['late', 'prox', 'sem']);
  });
});
