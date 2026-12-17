import { beforeEach, describe, expect, it } from 'vitest';
import { registerClient } from '../helpers/client.js';
import { buildTestApp, resetDb, testDb } from '../helpers/testApp.js';

describe('histórico de tarefas', () => {
  beforeEach(resetDb);

  it('lista as alterações com título, filtros e paginação, isolado por usuário', async () => {
    const app = buildTestApp();
    const { client, user } = await registerClient(app);
    const { body: task } = await client.create({ title: 'Plano' }).expect(201);
    await client.patch(`/tasks/${task.id}`, { priority: 'HIGH' }).expect(200);
    await client.post(`/tasks/${task.id}/complete`).expect(200);
    await client.delete(`/tasks/${task.id}`).expect(204);

    // Simula uma ação do agente (Fase 4) para testar o filtro por origem.
    await testDb().taskHistory.create({
      data: { userId: user.id, taskId: task.id, action: 'UPDATED', source: 'AGENT' },
    });

    const all = await client.get('/history/tasks?pageSize=2').expect(200);
    expect(all.body).toMatchObject({ total: 5, page: 1, pageSize: 2 });
    expect(all.body.items[0]).toMatchObject({ taskTitle: 'Plano', source: 'AGENT' });

    const agent = await client.get('/history/tasks?source=AGENT').expect(200);
    expect(agent.body.total).toBe(1);

    const future = await client.get('/history/tasks?from=2999-01-01').expect(200);
    expect(future.body.total).toBe(0);
    await client.get('/history/tasks?source=BOT').expect(422);

    const { client: other } = await registerClient(app, { email: 'bia@example.com' });
    expect((await other.get('/history/tasks')).body.total).toBe(0);
  });
});
