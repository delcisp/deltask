import { beforeEach, describe, expect, it } from 'vitest';
import { registerClient } from '../helpers/client.js';
import { buildTestApp, FakeClock, resetDb } from '../helpers/testApp.js';

describe('dashboard', () => {
  beforeEach(resetDb);

  async function setup(now = '2026-12-18T15:00:00Z') {
    const clock = new FakeClock();
    clock.set(now);
    const app = buildTestApp({ clock });
    const { client } = await registerClient(app);
    return { app, clock, client };
  }

  it('resume os totais, atrasadas e prioridades abertas', async () => {
    const { client } = await setup();
    await client.create({ title: 'P1', priority: 'URGENT', dueDate: '2026-12-10' });
    await client.create({ title: 'P2', priority: 'HIGH' });
    await client.create({ title: 'I1', status: 'IN_PROGRESS', priority: 'HIGH' });
    await client.create({ title: 'C1', status: 'COMPLETED', priority: 'LOW' });
    await client.create({ title: 'X1', status: 'CANCELLED' });
    const { body: gone } = await client.create({ title: 'Del' });
    await client.delete(`/tasks/${gone.id}`);

    const res = await client.get('/dashboard/summary').expect(200);
    expect(res.body).toEqual({
      total: 5,
      pending: 2,
      inProgress: 1,
      completed: 1,
      cancelled: 1,
      overdue: 1,
      byPriority: { LOW: 0, MEDIUM: 0, HIGH: 2, URGENT: 1 },
    });
  });

  it('mede produtividade por dia no fuso, taxa no prazo e sequência', async () => {
    const { client, clock } = await setup('2026-12-16T15:00:00Z');
    const onTime = (await client.create({ title: 'No prazo', dueDate: '2026-12-16' })).body;
    const late = (await client.create({ title: 'Atrasou', dueDate: '2026-12-15' })).body;
    const noDue = (await client.create({ title: 'Sem prazo' })).body;
    const tonight = (await client.create({ title: 'Noite' })).body;

    await client.post(`/tasks/${onTime.id}/complete`).expect(200); // 16/12
    clock.set('2026-12-17T15:00:00Z');
    await client.post(`/tasks/${late.id}/complete`).expect(200); // 17/12
    // 18/12 01:30 UTC = 17/12 22:30 em São Paulo: conta no dia 17.
    clock.set('2026-12-18T01:30:00Z');
    await client.post(`/tasks/${tonight.id}/complete`).expect(200);
    clock.set('2026-12-18T15:00:00Z');
    await client.post(`/tasks/${noDue.id}/complete`).expect(200); // 18/12

    const res = await client.get('/dashboard/productivity?range=7d').expect(200);
    expect(res.body.completedPerDay).toHaveLength(7);
    expect(res.body.completedPerDay.at(-1)).toEqual({ date: '2026-12-18', count: 1 });
    expect(res.body.completedPerDay.slice(-3).map((d: { count: number }) => d.count)).toEqual([
      1, 2, 1,
    ]);
    expect(res.body.onTimeRate).toBe(0.5);
    expect(res.body.streakDays).toBe(3);

    const month = await client.get('/dashboard/productivity?range=30d').expect(200);
    expect(month.body.completedPerDay).toHaveLength(30);
    await client.get('/dashboard/productivity?range=1y').expect(422);
  });

  it('sem conclusões: zeros, taxa nula e sequência zero', async () => {
    const { client } = await setup();
    const res = await client.get('/dashboard/productivity').expect(200);
    expect(res.body.onTimeRate).toBeNull();
    expect(res.body.streakDays).toBe(0);
    expect(res.body.completedPerDay.every((d: { count: number }) => d.count === 0)).toBe(true);
  });

  it('lista os próximos 7 dias (hoje incluído), sem atrasadas nem concluídas', async () => {
    const { client } = await setup();
    await client.create({ title: 'Hoje', dueDate: '2026-12-18' });
    await client.create({ title: 'Em 3 dias', dueDate: '2026-12-21T10:00:00-03:00' });
    await client.create({ title: 'Em 6 dias', dueDate: '2026-12-24' });
    await client.create({ title: 'Em 7 dias', dueDate: '2026-12-25' });
    await client.create({ title: 'Em 10 dias', dueDate: '2026-12-28' });
    await client.create({ title: 'Ontem', dueDate: '2026-12-17' });
    await client.create({ title: 'Concluída', dueDate: '2026-12-19', status: 'COMPLETED' });

    const res = await client.get('/dashboard/upcoming').expect(200);
    expect(res.body.items.map((t: { title: string }) => t.title)).toEqual([
      'Hoje',
      'Em 3 dias',
      'Em 6 dias',
    ]);
  });

  it('mostra a atividade recente com o título da tarefa', async () => {
    const { client } = await setup();
    const { body: task } = await client.create({ title: 'Ler' }).expect(201);
    await client.patch(`/tasks/${task.id}`, { title: 'Ler livro' });
    for (let i = 0; i < 10; i++) await client.create({ title: `T${i}` });

    const res = await client.get('/dashboard/activity').expect(200);
    expect(res.body.items).toHaveLength(10);
    expect(res.body.items[0]).toMatchObject({ action: 'CREATED', taskTitle: 'T9' });
  });
});
