import { describe, expect, it } from 'vitest';
import { calendarQuerySchema, createTaskInputSchema, listTasksQuerySchema } from './task.js';

describe('task schemas', () => {
  it('aplica padrões e normaliza a descrição vazia', () => {
    expect(createTaskInputSchema.parse({ title: ' A ', description: '  ' })).toEqual({
      title: 'A',
      description: null,
      priority: 'MEDIUM',
      status: 'PENDING',
    });
  });

  it('aceita vencimento só com data ou com data, hora e fuso', () => {
    for (const dueDate of ['2026-12-18', '2026-12-18T14:30:00-03:00', '2026-12-18T17:30:00Z']) {
      expect(createTaskInputSchema.safeParse({ title: 'A', dueDate }).success).toBe(true);
    }
    for (const dueDate of ['2026-12-18T14:30:00', '18/12/2026', '2026-02-30']) {
      expect(createTaskInputSchema.safeParse({ title: 'A', dueDate }).success).toBe(false);
    }
  });

  it('lê listas da query string nos dois formatos', () => {
    expect(listTasksQuerySchema.parse({ status: 'PENDING,COMPLETED' }).status).toEqual([
      'PENDING',
      'COMPLETED',
    ]);
    expect(listTasksQuerySchema.parse({ priority: ['LOW', 'HIGH'] }).priority).toEqual([
      'LOW',
      'HIGH',
    ]);
  });

  it('limita o calendário a 62 dias', () => {
    expect(calendarQuerySchema.safeParse({ from: '2026-01-01', to: '2026-03-03' }).success).toBe(
      true,
    );
    expect(calendarQuerySchema.safeParse({ from: '2026-01-01', to: '2026-03-04' }).success).toBe(
      false,
    );
  });
});
