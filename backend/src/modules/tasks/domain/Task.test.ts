import { TaskStatus } from '@deltask/shared';
import { describe, expect, it } from 'vitest';
import { canTransition, changeStatus, diff, isOverdue, statusAction } from './Task.js';
import { InvalidStatusTransitionError } from './errors.js';

const now = new Date('2026-12-18T15:00:00Z');

describe('Task: transições de status', () => {
  // Tabela de requirements.md (RF-TASK). ❌ = proibida.
  const forbidden = new Set([
    'COMPLETED>CANCELLED',
    'CANCELLED>IN_PROGRESS',
    'CANCELLED>COMPLETED',
  ]);

  for (const from of TaskStatus) {
    for (const to of TaskStatus) {
      const allowed = !forbidden.has(`${from}>${to}`);
      it(`${from} → ${to}: ${allowed ? 'permitida' : 'bloqueada'}`, () => {
        expect(canTransition(from, to)).toBe(allowed);
      });
    }
  }

  it('concluir preenche completedAt; reabrir limpa', () => {
    expect(changeStatus({ status: 'PENDING', completedAt: null }, 'COMPLETED', now)).toEqual({
      status: 'COMPLETED',
      completedAt: now,
    });
    expect(changeStatus({ status: 'COMPLETED', completedAt: now }, 'IN_PROGRESS', now)).toEqual({
      status: 'IN_PROGRESS',
      completedAt: null,
    });
  });

  it('transição proibida lança erro 409', () => {
    expect(() =>
      changeStatus({ status: 'CANCELLED', completedAt: null }, 'COMPLETED', now),
    ).toThrow(InvalidStatusTransitionError);
  });

  it('classifica a ação do histórico', () => {
    expect(statusAction('PENDING', 'COMPLETED')).toBe('COMPLETED');
    expect(statusAction('COMPLETED', 'PENDING')).toBe('REOPENED');
    expect(statusAction('PENDING', 'CANCELLED')).toBe('STATUS_CHANGED');
  });
});

describe('Task: atraso', () => {
  const base = { deletedAt: null, status: 'PENDING' as const };

  it('dia inteiro vence só depois da meia-noite no fuso do usuário', () => {
    const dueDate = new Date('2026-12-17T12:00:00Z');
    // 18/12 01:00 em São Paulo, mas ainda 17/12 em Los Angeles.
    const at = new Date('2026-12-18T04:00:00Z');
    expect(isOverdue({ ...base, dueDate, dueHasTime: false }, at, 'America/Sao_Paulo')).toBe(true);
    expect(isOverdue({ ...base, dueDate, dueHasTime: false }, at, 'America/Los_Angeles')).toBe(
      false,
    );
  });

  it('ignora concluídas, canceladas, excluídas e sem prazo', () => {
    const dueDate = new Date('2026-01-01T00:00:00Z');
    const tz = 'UTC';
    expect(isOverdue({ ...base, status: 'COMPLETED', dueDate, dueHasTime: true }, now, tz)).toBe(
      false,
    );
    expect(isOverdue({ ...base, status: 'CANCELLED', dueDate, dueHasTime: true }, now, tz)).toBe(
      false,
    );
    expect(isOverdue({ ...base, deletedAt: now, dueDate, dueHasTime: true }, now, tz)).toBe(false);
    expect(isOverdue({ ...base, dueDate: null, dueHasTime: false }, now, tz)).toBe(false);
  });
});

describe('Task: diff', () => {
  it('devolve só os campos alterados ou null', () => {
    const a = {
      title: 'A',
      description: null,
      priority: 'LOW' as const,
      status: 'PENDING' as const,
      dueDate: null,
    };
    expect(diff(a, { ...a })).toBeNull();
    expect(diff(a, { ...a, title: 'B' })).toEqual({
      previousData: { title: 'A' },
      newData: { title: 'B' },
    });
  });
});
