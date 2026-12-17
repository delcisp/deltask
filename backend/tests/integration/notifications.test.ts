import { beforeEach, describe, expect, it } from 'vitest';
import { PrismaNotificationRepository } from '../../src/modules/notifications/index.js';
import { registerClient } from '../helpers/client.js';
import { buildTestApp, FakeClock, resetDb, testDb } from '../helpers/testApp.js';

const NOW = '2026-12-18T12:00:00Z'; // 09:00 em São Paulo

describe('notificações', () => {
  beforeEach(resetDb);

  async function setup() {
    const clock = new FakeClock();
    clock.set(NOW);
    const app = buildTestApp({ clock });
    const { client } = await registerClient(app);
    return { app, clock, client, job: new PrismaNotificationRepository(testDb()) };
  }

  it('concluir gera um aviso, sem duplicar no atalho idempotente', async () => {
    const { client } = await setup();
    const { body: task } = await client.create({ title: 'Relatório' }).expect(201);
    await client.post(`/tasks/${task.id}/complete`).expect(200);
    await client.post(`/tasks/${task.id}/complete`).expect(200);

    const res = await client.get('/notifications').expect(200);
    expect(res.body).toMatchObject({ total: 1, unreadCount: 1 });
    expect(res.body.items[0]).toMatchObject({
      type: 'COMPLETED',
      title: 'Tarefa concluída: Relatório',
      taskId: task.id,
      readAt: null,
    });
  });

  it('criar já concluída também avisa; avisos de tarefas excluídas somem da lista', async () => {
    const { client } = await setup();
    const { body: task } = await client.create({ title: 'Feita', status: 'COMPLETED' }).expect(201);
    let res = await client.get('/notifications').expect(200);
    expect(res.body).toMatchObject({ total: 1, unreadCount: 1 });
    await client.delete(`/tasks/${task.id}`).expect(204);
    res = await client.get('/notifications').expect(200);
    expect(res.body).toMatchObject({ total: 0, unreadCount: 0 });
  });

  it('job gera avisos de vencimento próximo e de atraso, uma vez só', async () => {
    const { client, job } = await setup();
    const make = async (title: string, dueDate: string, extra: object = {}) =>
      (await client.create({ title, dueDate, ...extra }).expect(201)).body;

    await make('Daqui a 2 h', '2026-12-18T14:00:00Z');
    await make('Daqui a 30 h', '2026-12-19T18:00:00Z');
    await make('Hoje (dia inteiro)', '2026-12-18');
    await make('Passou há 1 h', '2026-12-18T11:00:00Z');
    await make('Ontem (dia inteiro)', '2026-12-17');
    await make('Atrasada há 10 dias', '2026-12-08');
    await make('Ontem, mas concluída', '2026-12-17', { status: 'COMPLETED' });
    const gone = await make('Ontem, mas excluída', '2026-12-17');
    await client.delete(`/tasks/${gone.id}`).expect(204);

    const now = new Date(NOW);
    expect(await job.generateScheduled(now)).toEqual({ dueSoon: 2, overdue: 2 });
    expect(await job.generateScheduled(now)).toEqual({ dueSoon: 0, overdue: 0 });

    const res = await client.get('/notifications?pageSize=50').expect(200);
    const titles = res.body.items
      .filter((n: { type: string }) => n.type !== 'COMPLETED')
      .map((n: { title: string }) => n.title)
      .sort();
    expect(titles).toEqual([
      'Atrasada: Ontem (dia inteiro)',
      'Atrasada: Passou há 1 h',
      'Vence em breve: Daqui a 2 h',
      'Vence em breve: Hoje (dia inteiro)',
    ]);
  });

  it('duas instâncias ao mesmo tempo não duplicam avisos', async () => {
    const { client, job } = await setup();
    await client.create({ title: 'Atrasada', dueDate: '2026-12-17' }).expect(201);
    const results = await Promise.all([
      job.generateScheduled(new Date(NOW)),
      job.generateScheduled(new Date(NOW)),
    ]);
    const inserted = results.reduce((sum, r) => sum + (r ? r.overdue : 0), 0);
    expect(inserted).toBe(1);
    expect(await testDb().notification.count()).toBe(1);
  });

  it('marca como lida, marca todas e isola entre usuários', async () => {
    const { app, client } = await setup();
    for (const title of ['A', 'B', 'C']) {
      const { body } = await client.create({ title }).expect(201);
      await client.post(`/tasks/${body.id}/complete`).expect(200);
    }
    const { body: list } = await client.get('/notifications').expect(200);
    const [first] = list.items;

    const { client: other } = await registerClient(app, { email: 'bia@example.com' });
    await other.post(`/notifications/${first.id}/read`).expect(404);
    await other.post('/notifications/nao-e-uuid/read').expect(404);
    expect((await other.get('/notifications')).body.total).toBe(0);

    await client.post(`/notifications/${first.id}/read`).expect(204);
    await client.post(`/notifications/${first.id}/read`).expect(204);
    let res = await client.get('/notifications?unread=true').expect(200);
    expect(res.body).toMatchObject({ total: 2, unreadCount: 2 });

    await client.post('/notifications/read-all').expect(204);
    res = await client.get('/notifications').expect(200);
    expect(res.body).toMatchObject({ total: 3, unreadCount: 0 });
  });
});
