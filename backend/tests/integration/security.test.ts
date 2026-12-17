import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiClient } from '../helpers/client.js';
import { buildTestApp, registerUser, resetDb } from '../helpers/testApp.js';

/**
 * Checklist de segurança (security.md §8) num lugar só. Os itens com teste dedicado em outros
 * arquivos estão citados no relatório da Fase 5; aqui ficam a varredura de isolamento e os itens
 * transversais.
 */
describe('checklist de segurança', () => {
  beforeEach(resetDb);

  async function twoUsers() {
    const app = buildTestApp();
    const a = await registerUser(app, { email: 'ana@example.com' });
    const b = await registerUser(app, { email: 'bia@example.com' });
    return { app, ana: apiClient(app, a.accessToken), bia: apiClient(app, b.accessToken) };
  }

  it('usuário B recebe 404 em todos os endpoints com IDs do usuário A', async () => {
    const { ana, bia } = await twoUsers();
    const task = (await ana.create({ title: 'Segredo da Ana', dueDate: '2026-01-01' }).expect(201))
      .body as { id: string };
    const conversation = (await ana.post('/assistant/conversations').send({}).expect(201)).body as {
      id: string;
    };

    const attempts = [
      bia.get(`/tasks/${task.id}`),
      bia.patch(`/tasks/${task.id}`, { title: 'x' }),
      bia.patch(`/tasks/${task.id}/status`, { status: 'COMPLETED' }),
      bia.post(`/tasks/${task.id}/complete`),
      bia.delete(`/tasks/${task.id}`),
      bia.get(`/tasks/${task.id}/history`),
      bia.get(`/assistant/conversations/${conversation.id}/messages`),
      bia.patch(`/assistant/conversations/${conversation.id}`, { title: 'x' }),
      bia.delete(`/assistant/conversations/${conversation.id}`),
      bia.get(`/assistant/runs/${task.id}`),
      bia.post(`/assistant/pending-actions/${task.id}/confirm`),
      bia.post(`/assistant/pending-actions/${task.id}/reject`),
      bia.post(`/notifications/${task.id}/read`),
    ];
    for (const [i, attempt] of attempts.entries()) {
      expect((await attempt).status, `tentativa ${i}`).toBe(404);
    }

    // As listas de B não mostram nada de A, e nada de A mudou.
    expect((await bia.get('/tasks').expect(200)).body.total).toBe(0);
    expect((await bia.get('/assistant/conversations').expect(200)).body.total).toBe(0);
    expect((await bia.get('/history/tasks').expect(200)).body.items).toHaveLength(0);
    const still = await ana.get(`/tasks/${task.id}`).expect(200);
    expect(still.body).toMatchObject({ title: 'Segredo da Ana', status: 'PENDING' });
    await ana.get(`/assistant/conversations/${conversation.id}/messages`).expect(200);
  });

  it('campos extras no corpo são rejeitados (422)', async () => {
    const { ana } = await twoUsers();
    const task = (await ana.create({ title: 'Tarefa' }).expect(201)).body as { id: string };
    const attempts = [
      ana.create({ title: 'x', userId: '0193f0f0-0000-7000-8000-000000000001' }),
      ana.patch(`/tasks/${task.id}`, { deletedAt: null }),
      ana.patch(`/tasks/${task.id}/status`, { status: 'COMPLETED', ownerId: 'x' }),
      ana.patch('/users/me', { name: 'Ana', role: 'admin' }),
      ana.patch('/users/me/preferences', { theme: 'DARK', isAdmin: true }),
      ana.post('/assistant/conversations').send({ title: 'x', userId: 'y' }),
    ];
    for (const [i, attempt] of attempts.entries()) {
      expect((await attempt).status, `tentativa ${i}`).toBe(422);
    }
  });

  it("busca com '; DROP TABLE e % retorna resultados normais", async () => {
    const { ana } = await twoUsers();
    await ana.create({ title: 'Comprar pão' }).expect(201);
    for (const q of [`'; DROP TABLE "Task"; --`, '%', '_', '\\', "' OR '1'='1"]) {
      const res = await ana.get(`/tasks?q=${encodeURIComponent(q)}`).expect(200);
      expect(res.body.total, q).toBe(0);
    }
    expect((await ana.get('/tasks').expect(200)).body.total).toBe(1);
  });

  it('HTML no título volta como texto, sem alteração (o frontend renderiza como texto)', async () => {
    const { ana } = await twoUsers();
    const title = '<img src=x onerror=alert(1)>';
    const created = await ana.create({ title }).expect(201);
    expect(created.body.title).toBe(title);
    expect((await ana.get(`/tasks/${created.body.id}`).expect(200)).body.title).toBe(title);
  });

  it('respostas da API têm cabeçalhos de segurança e erros não vazam detalhes internos', async () => {
    const app = buildTestApp();
    const res = await request(app).get('/api/v1/rota-que-nao-existe').expect(404);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
    expect(JSON.stringify(res.body)).not.toMatch(/at \w+ \(|node_modules|prisma/i);
    // JSON malformado vira 400 sem stack.
    const bad = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":')
      .expect(400);
    expect(JSON.stringify(bad.body)).not.toMatch(/at \w+ \(|SyntaxError: Unexpected/);
  });
});
