import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp, FakeClock, registerUser, resetDb, testDb } from '../helpers/testApp.js';

type Auth = { token: string };

function api(app: Express, { token }: Auth) {
  const auth = { Authorization: `Bearer ${token}` };
  return {
    create: (body: object, headers: Record<string, string> = {}) =>
      request(app)
        .post('/api/v1/tasks')
        .set({ ...auth, ...headers })
        .send(body),
    get: (path: string) => request(app).get(`/api/v1${path}`).set(auth),
    patch: (path: string, body: object) =>
      request(app).patch(`/api/v1${path}`).set(auth).send(body),
    post: (path: string) => request(app).post(`/api/v1${path}`).set(auth),
    delete: (path: string) => request(app).delete(`/api/v1${path}`).set(auth),
  };
}

async function setup(clock?: FakeClock, timezone = 'America/Sao_Paulo') {
  const app = buildTestApp(clock ? { clock } : {});
  const { accessToken } = await registerUser(app, { timezone });
  return { app, client: api(app, { token: accessToken }) };
}

describe('tarefas', () => {
  beforeEach(resetDb);

  it('cria com valores padrão e registra o histórico', async () => {
    const { client } = await setup();
    const res = await client.create({ title: '  Estudar Node.js  ' }).expect(201);
    expect(res.body).toMatchObject({
      title: 'Estudar Node.js',
      description: null,
      priority: 'MEDIUM',
      status: 'PENDING',
      dueDate: null,
      dueHasTime: false,
      isOverdue: false,
      completedAt: null,
    });
    const history = await client.get(`/tasks/${res.body.id}/history`).expect(200);
    expect(history.body.items).toHaveLength(1);
    expect(history.body.items[0]).toMatchObject({ action: 'CREATED', source: 'USER' });
  });

  it('valida a entrada', async () => {
    const { client } = await setup();
    const blank = await client.create({ title: '   ' }).expect(422);
    expect(blank.body.errors[0].path).toBe('title');
    await client.create({ title: 'x', userId: crypto.randomUUID() }).expect(422);
    await client.create({ title: 'x', dueDate: '18/12/2026' }).expect(422);
    await client.create({ title: 'x', dueDate: '2026-12-18T10:00:00' }).expect(422);
    await client.create({ title: 'x', priority: 'ALTA' }).expect(422);
    await client.create({ title: 'x' }, { 'Idempotency-Key': 'tem espaço' }).expect(422);
  });

  it('exige autenticação só nas rotas de tarefas', async () => {
    const app = buildTestApp();
    await request(app).get('/api/v1/tasks').expect(401);
    await request(app).get('/api/v1/calendar?from=2026-12-01&to=2026-12-31').expect(401);
    await request(app).get('/api/v1/rota-inexistente').expect(404);
  });

  it('Idempotency-Key: repetir (inclusive em paralelo) devolve a mesma tarefa', async () => {
    const { client } = await setup();
    const headers = { 'Idempotency-Key': 'chave-123' };
    const [a, b] = await Promise.all([
      client.create({ title: 'Uma vez só' }, headers),
      client.create({ title: 'Uma vez só' }, headers),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(a.body.id).toBe(b.body.id);
    const replay = await client.create({ title: 'Uma vez só' }, headers).expect(200);
    expect(replay.headers['idempotent-replayed']).toBe('true');
    const list = await client.get('/tasks').expect(200);
    expect(list.body.total).toBe(1);
  });

  it('Idempotency-Key de uma tarefa excluída responde 409', async () => {
    const { client } = await setup();
    const headers = { 'Idempotency-Key': 'chave-apagada' };
    const { body } = await client.create({ title: 'Some' }, headers).expect(201);
    await client.delete(`/tasks/${body.id}`).expect(204);
    const res = await client.create({ title: 'Some' }, headers).expect(409);
    expect(res.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('isola tarefas entre usuários (404 em tudo)', async () => {
    const app = buildTestApp();
    const ana = api(app, { token: (await registerUser(app)).accessToken });
    const bia = api(app, {
      token: (await registerUser(app, { email: 'bia@example.com' })).accessToken,
    });
    const { body: task } = await ana.create({ title: 'Da Ana' }).expect(201);

    await bia.get(`/tasks/${task.id}`).expect(404);
    await bia.patch(`/tasks/${task.id}`, { title: 'Invadido' }).expect(404);
    await bia.patch(`/tasks/${task.id}/status`, { status: 'COMPLETED' }).expect(404);
    await bia.post(`/tasks/${task.id}/complete`).expect(404);
    await bia.get(`/tasks/${task.id}/history`).expect(404);
    await bia.delete(`/tasks/${task.id}`).expect(404);
    expect((await bia.get('/tasks').expect(200)).body.total).toBe(0);
    expect((await ana.get(`/tasks/${task.id}`).expect(200)).body.title).toBe('Da Ana');
  });

  it('ID malformado responde 404', async () => {
    const { client } = await setup();
    await client.get('/tasks/nao-e-uuid').expect(404);
  });

  it('edita campos, limpa com null e registra só o que mudou', async () => {
    const { client } = await setup();
    const { body: task } = await client
      .create({ title: 'A', description: 'desc', dueDate: '2026-12-20' })
      .expect(201);
    expect(task).toMatchObject({ dueDate: '2026-12-20', dueHasTime: false });

    const res = await client
      .patch(`/tasks/${task.id}`, { title: 'B', description: null, dueDate: null })
      .expect(200);
    expect(res.body).toMatchObject({ title: 'B', description: null, dueDate: null });

    // Sem mudança real: não grava histórico.
    await client.patch(`/tasks/${task.id}`, { title: 'B' }).expect(200);

    const history = await client.get(`/tasks/${task.id}/history`).expect(200);
    expect(history.body.items).toHaveLength(2);
    expect(history.body.items[0]).toMatchObject({
      action: 'UPDATED',
      previousData: { title: 'A', description: 'desc', dueDate: '2026-12-20' },
      newData: { title: 'B', description: null, dueDate: null },
    });
  });

  it('aceita vencimento com hora e devolve em UTC', async () => {
    const { client } = await setup();
    const { body } = await client
      .create({ title: 'Reunião', dueDate: '2026-12-18T14:30:00-03:00' })
      .expect(201);
    expect(body).toMatchObject({ dueDate: '2026-12-18T17:30:00.000Z', dueHasTime: true });
  });

  describe('status', () => {
    it('concluir preenche completedAt e reabrir limpa', async () => {
      const { client } = await setup();
      const { body: task } = await client.create({ title: 'T' }).expect(201);
      const done = await client.post(`/tasks/${task.id}/complete`).expect(200);
      expect(done.body.status).toBe('COMPLETED');
      expect(done.body.completedAt).not.toBeNull();

      // Atalho idempotente.
      const again = await client.post(`/tasks/${task.id}/complete`).expect(200);
      expect(again.body.completedAt).toBe(done.body.completedAt);

      const reopened = await client.patch(`/tasks/${task.id}`, { status: 'PENDING' }).expect(200);
      expect(reopened.body.completedAt).toBeNull();

      const actions = (await client.get(`/tasks/${task.id}/history`)).body.items.map(
        (i: { action: string }) => i.action,
      );
      expect(actions).toEqual(['REOPENED', 'COMPLETED', 'CREATED']);
    });

    it('bloqueia transições inválidas com 409', async () => {
      const { client } = await setup();
      const { body: task } = await client.create({ title: 'T', status: 'CANCELLED' }).expect(201);
      const res = await client.post(`/tasks/${task.id}/complete`).expect(409);
      expect(res.body.code).toBe('INVALID_STATUS_TRANSITION');
      await client.patch(`/tasks/${task.id}/status`, { status: 'IN_PROGRESS' }).expect(409);
      await client.patch(`/tasks/${task.id}`, { status: 'PENDING' }).expect(200);
    });

    it('criar já concluída preenche completedAt', async () => {
      const { client } = await setup();
      const { body } = await client.create({ title: 'T', status: 'COMPLETED' }).expect(201);
      expect(body.completedAt).not.toBeNull();
    });

    it('Kanban: muda de coluna no fim e move dentro da coluna sem histórico', async () => {
      const { client } = await setup();
      const { body: a } = await client.create({ title: 'A' }).expect(201);
      const { body: b } = await client.create({ title: 'B', status: 'IN_PROGRESS' }).expect(201);
      expect(b.position).toBe(a.position);

      const moved = await client.patch(`/tasks/${a.id}/status`, { status: 'IN_PROGRESS' });
      expect(moved.status).toBe(200);
      expect(moved.body.position).toBeGreaterThan(b.position);

      const reordered = await client
        .patch(`/tasks/${a.id}/status`, { status: 'IN_PROGRESS', position: b.position / 2 })
        .expect(200);
      expect(reordered.body.position).toBe(b.position / 2);

      const actions = (await client.get(`/tasks/${a.id}/history`)).body.items.map(
        (i: { action: string }) => i.action,
      );
      expect(actions).toEqual(['STATUS_CHANGED', 'CREATED']);

      const column = await client.get('/tasks?status=IN_PROGRESS&sort=position:asc').expect(200);
      expect(column.body.items.map((t: { title: string }) => t.title)).toEqual(['A', 'B']);
    });
  });

  it('exclusão é lógica, some das consultas e fica no histórico', async () => {
    const { client } = await setup();
    const { body: task } = await client.create({ title: 'Apagar' }).expect(201);
    await client.delete(`/tasks/${task.id}`).expect(204);
    await client.get(`/tasks/${task.id}`).expect(404);
    await client.delete(`/tasks/${task.id}`).expect(404);
    expect((await client.get('/tasks')).body.total).toBe(0);

    const row = await testDb().task.findUnique({ where: { id: task.id } });
    expect(row?.deletedAt).not.toBeNull();
    const history = await testDb().taskHistory.findMany({ where: { taskId: task.id } });
    expect(history.map((h) => h.action).sort()).toEqual(['CREATED', 'DELETED']);
  });

  describe('listagem', () => {
    it('filtra por status e prioridade, ordena e pagina', async () => {
      const { client } = await setup();
      await client.create({ title: 'Baixa', priority: 'LOW' });
      await client.create({ title: 'Urgente', priority: 'URGENT' });
      await client.create({ title: 'Alta feita', priority: 'HIGH', status: 'COMPLETED' });
      await client.create({ title: 'Média', status: 'IN_PROGRESS' });

      const open = await client.get('/tasks?status=PENDING,IN_PROGRESS&sort=priority:desc');
      expect(open.body.items.map((t: { title: string }) => t.title)).toEqual([
        'Urgente',
        'Média',
        'Baixa',
      ]);

      const urgent = await client.get('/tasks?priority=URGENT&priority=HIGH');
      expect(urgent.body.total).toBe(2);

      const page2 = await client.get('/tasks?sort=createdAt:asc&page=2&pageSize=3');
      expect(page2.body).toMatchObject({ page: 2, pageSize: 3, total: 4 });
      expect(page2.body.items.map((t: { title: string }) => t.title)).toEqual(['Média']);

      await client.get('/tasks?status=FEITO').expect(422);
      await client.get('/tasks?pageSize=500').expect(422);
    });

    it('busca sem diferenciar maiúsculas e acentos, e escapa curingas', async () => {
      const { client } = await setup();
      await client.create({ title: 'Revisar Ação', description: 'Relatório' });
      await client.create({ title: 'Meta 100%' });
      await client.create({ title: 'Outra coisa' });

      const titles = async (q: string) =>
        (await client.get(`/tasks?q=${encodeURIComponent(q)}`)).body.items.map(
          (t: { title: string }) => t.title,
        );
      expect(await titles('acao')).toEqual(['Revisar Ação']);
      expect(await titles('RELATORIO')).toEqual(['Revisar Ação']);
      expect(await titles('100%')).toEqual(['Meta 100%']);
      expect(await titles('%')).toEqual(['Meta 100%']);
      expect(await titles('inexistente')).toEqual([]);
    });

    it('marca atrasadas no fuso do usuário (dia inteiro só no dia seguinte)', async () => {
      const clock = new FakeClock();
      // 18/12 às 01:00 em São Paulo (04:00 UTC).
      clock.set('2026-12-18T04:00:00Z');
      const { client } = await setup(clock);
      await client.create({ title: 'Ontem', dueDate: '2026-12-17' });
      await client.create({ title: 'Hoje', dueDate: '2026-12-18' });
      await client.create({ title: 'Hora passada', dueDate: '2026-12-18T00:30:00-03:00' });
      await client.create({ title: 'Hora futura', dueDate: '2026-12-18T09:00:00-03:00' });
      await client.create({ title: 'Ontem concluída', dueDate: '2026-12-17', status: 'COMPLETED' });
      await client.create({ title: 'Sem prazo' });

      const all = await client.get('/tasks?pageSize=100');
      const overdue = Object.fromEntries(
        all.body.items.map((t: { title: string; isOverdue: boolean }) => [t.title, t.isOverdue]),
      );
      expect(overdue).toEqual({
        Ontem: true,
        Hoje: false,
        'Hora passada': true,
        'Hora futura': false,
        'Ontem concluída': false,
        'Sem prazo': false,
      });

      const filtered = await client.get('/tasks?overdue=true&sort=dueDate:asc');
      expect(filtered.body.items.map((t: { title: string }) => t.title)).toEqual([
        'Ontem',
        'Hora passada',
      ]);
      expect((await client.get('/tasks?overdue=false')).body.total).toBe(4);
    });

    it('filtra por intervalo de vencimento no fuso do usuário', async () => {
      const { client } = await setup();
      // 17/12 às 23:30 em São Paulo = 18/12 02:30 UTC: pertence ao dia 17 para a usuária.
      await client.create({ title: 'Noite do dia 17', dueDate: '2026-12-17T23:30:00-03:00' });
      await client.create({ title: 'Dia 18', dueDate: '2026-12-18' });
      await client.create({ title: 'Sem prazo' });

      const day17 = await client.get('/tasks?dueFrom=2026-12-17&dueTo=2026-12-17');
      expect(day17.body.items.map((t: { title: string }) => t.title)).toEqual(['Noite do dia 17']);
      const from18 = await client.get('/tasks?dueFrom=2026-12-18');
      expect(from18.body.items.map((t: { title: string }) => t.title)).toEqual(['Dia 18']);
      await client.get('/tasks?dueFrom=2026-12-20&dueTo=2026-12-18').expect(422);
    });
  });

  describe('calendário', () => {
    it('agrupa pelo dia no fuso do usuário', async () => {
      const { client } = await setup();
      await client.create({ title: 'Noite do dia 17', dueDate: '2026-12-17T23:30:00-03:00' });
      await client.create({ title: 'Dia 18', dueDate: '2026-12-18' });
      await client.create({ title: 'Fora', dueDate: '2027-01-05' });
      const { body: gone } = await client.create({ title: 'Excluída', dueDate: '2026-12-18' });
      await client.delete(`/tasks/${gone.id}`).expect(204);

      const res = await client.get('/calendar?from=2026-12-01&to=2026-12-31').expect(200);
      expect(Object.keys(res.body.days).sort()).toEqual(['2026-12-17', '2026-12-18']);
      expect(res.body.days['2026-12-17'][0].title).toBe('Noite do dia 17');
      expect(res.body.days['2026-12-18'].map((t: { title: string }) => t.title)).toEqual([
        'Dia 18',
      ]);
    });

    it('limita o intervalo a 62 dias', async () => {
      const { client } = await setup();
      await client.get('/calendar?from=2026-01-01&to=2026-03-15').expect(422);
      await client.get('/calendar?from=2026-01-01').expect(422);
    });
  });
});
