import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp, registerUser, resetDb, testDb, validUser } from '../helpers/testApp.js';

describe('Users', () => {
  beforeEach(resetDb);

  it('GET /users/me devolve só os dados do próprio usuário', async () => {
    const app = buildTestApp();
    const ana = await registerUser(app);
    const bruno = await registerUser(app, { email: 'bruno@example.com', name: 'Bruno' });

    const res = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${bruno.accessToken}`)
      .expect(200);
    expect(res.body.id).toBe(bruno.user.id);
    expect(res.body.id).not.toBe(ana.user.id);
  });

  it('PATCH /users/me altera nome e fuso sem pedir senha', async () => {
    const app = buildTestApp();
    const { accessToken } = await registerUser(app);
    const res = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Ana Maria', timezone: 'Asia/Tokyo' })
      .expect(200);
    expect(res.body).toMatchObject({ name: 'Ana Maria', timezone: 'Asia/Tokyo' });
  });

  it('trocar o e-mail exige a senha atual correta', async () => {
    const app = buildTestApp();
    const { accessToken } = await registerUser(app);
    const auth = { Authorization: `Bearer ${accessToken}` };

    await request(app)
      .patch('/api/v1/users/me')
      .set(auth)
      .send({ email: 'nova@example.com' })
      .expect(422);
    const wrong = await request(app)
      .patch('/api/v1/users/me')
      .set(auth)
      .send({ email: 'nova@example.com', currentPassword: 'erradaSenha1' })
      .expect(403);
    expect(wrong.body.code).toBe('INVALID_CURRENT_PASSWORD');

    const ok = await request(app)
      .patch('/api/v1/users/me')
      .set(auth)
      .send({ email: 'Nova@Example.com', currentPassword: validUser.password })
      .expect(200);
    expect(ok.body.email).toBe('nova@example.com');
  });

  it('não deixa usar o e-mail de outra pessoa', async () => {
    const app = buildTestApp();
    await registerUser(app, { email: 'bruno@example.com' });
    const { accessToken } = await registerUser(app);
    await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ email: 'bruno@example.com', currentPassword: validUser.password })
      .expect(409);
  });

  it('PATCH /users/me/preferences salva tema, provedor e antecedência', async () => {
    const app = buildTestApp();
    const { accessToken } = await registerUser(app);
    const res = await request(app)
      .patch('/api/v1/users/me/preferences')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ theme: 'DARK', aiProvider: 'OLLAMA', dueSoonHours: 48 })
      .expect(200);
    expect(res.body).toMatchObject({ theme: 'DARK', aiProvider: 'OLLAMA', dueSoonHours: 48 });

    await request(app)
      .patch('/api/v1/users/me/preferences')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ dueSoonHours: 500 })
      .expect(422);
  });

  it('trocar a senha revoga as sessões antigas e abre uma nova', async () => {
    const app = buildTestApp();
    const { accessToken, refreshCookie } = await registerUser(app);
    const res = await request(app)
      .patch('/api/v1/users/me/password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: validUser.password, newPassword: 'novaSenha2' })
      .expect(200);
    expect(res.body.accessToken).toEqual(expect.any(String));

    await request(app).post('/api/v1/auth/refresh').set('Cookie', refreshCookie).expect(401);
    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: validUser.email, password: 'novaSenha2' })
      .expect(200);
  });

  it('excluir a conta exige senha e apaga os dados', async () => {
    const app = buildTestApp();
    const { accessToken, user } = await registerUser(app);
    const auth = { Authorization: `Bearer ${accessToken}` };
    await request(app)
      .delete('/api/v1/users/me')
      .set(auth)
      .send({ currentPassword: 'erradaSenha1' })
      .expect(403);
    const deleted = await request(app)
      .delete('/api/v1/users/me')
      .set(auth)
      .send({ currentPassword: validUser.password })
      .expect(204);
    expect(([] as string[]).concat(deleted.headers['set-cookie'] ?? []).join(';')).toMatch(
      /dt_refresh=;/,
    );
    expect(await testDb().user.findUnique({ where: { id: user.id } })).toBeNull();
    expect(await testDb().refreshToken.count({ where: { userId: user.id } })).toBe(0);
  });
});
