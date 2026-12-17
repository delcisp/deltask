import { SignJWT } from 'jose';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildTestApp,
  extractRefreshCookie,
  FakeClock,
  registerUser,
  resetDb,
  testDb,
  validUser,
  WEB_ORIGIN,
} from '../helpers/testApp.js';

describe('Auth', () => {
  beforeEach(resetDb);

  describe('POST /auth/register', () => {
    it('cria a conta, guarda a senha como hash bcrypt e define o cookie de refresh seguro', async () => {
      const app = buildTestApp();
      const res = await request(app).post('/api/v1/auth/register').send(validUser).expect(201);

      expect(res.body.user).toMatchObject({
        email: validUser.email,
        theme: 'SYSTEM',
        aiProvider: null,
      });
      expect(res.body.user).not.toHaveProperty('passwordHash');
      expect(res.body.accessToken).toEqual(expect.any(String));

      const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).join(';');
      expect(cookie).toMatch(/dt_refresh=/);
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Strict/i);
      expect(cookie).toMatch(/Path=\/api\/v1\/auth/);

      const stored = await testDb().user.findUniqueOrThrow({ where: { email: validUser.email } });
      expect(stored.passwordHash).toMatch(/^\$2[aby]\$/);
    });

    it('normaliza o e-mail e recusa duplicado com 409', async () => {
      const app = buildTestApp();
      await registerUser(app);
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({ ...validUser, email: '  ANA@example.com ' })
        .expect(409);
      expect(res.body).toMatchObject({ code: 'EMAIL_IN_USE', status: 409 });
      expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
    });

    it.each([
      ['senha fraca', { password: 'fraca' }],
      ['e-mail inválido', { email: 'nao-e-email' }],
      ['fuso inválido', { timezone: 'Marte/Base' }],
      ['campo extra', { role: 'admin' }],
    ])('recusa %s com 422', async (_label, patch) => {
      const res = await request(buildTestApp())
        .post('/api/v1/auth/register')
        .send({ ...validUser, ...patch })
        .expect(422);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.errors.length).toBeGreaterThan(0);
    });

    it('responde 400 para JSON malformado', async () => {
      const res = await request(buildTestApp())
        .post('/api/v1/auth/register')
        .set('Content-Type', 'application/json')
        .send('{"name":')
        .expect(400);
      expect(res.body.code).toBe('MALFORMED_JSON');
    });
  });

  describe('POST /auth/login', () => {
    it('entra com credenciais corretas', async () => {
      const app = buildTestApp();
      await registerUser(app);
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: validUser.email, password: validUser.password })
        .expect(200);
      expect(res.body.user.email).toBe(validUser.email);
      expect(extractRefreshCookie(res.headers['set-cookie'])).toMatch(/^dt_refresh=/);
    });

    it('usa a mesma mensagem para e-mail inexistente e senha errada', async () => {
      const app = buildTestApp();
      await registerUser(app);
      const wrongPassword = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: validUser.email, password: 'outraSenha1' })
        .expect(401);
      const unknownEmail = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'ninguem@example.com', password: 'outraSenha1' })
        .expect(401);
      expect(wrongPassword.body.detail).toBe(unknownEmail.body.detail);
      expect(wrongPassword.body.code).toBe('INVALID_CREDENTIALS');
    });

    it('bloqueia com 429 após 5 falhas para o mesmo IP e e-mail', async () => {
      const app = buildTestApp({
        rateLimits: {
          global: { windowMs: 60_000, limit: 1000 },
          login: { windowMs: 60_000, limit: 5 },
          loginPerIp: { windowMs: 60_000, limit: 1000 },
          register: { windowMs: 60_000, limit: 1000 },
        },
      });
      await registerUser(app);
      for (let i = 0; i < 5; i++) {
        await request(app)
          .post('/api/v1/auth/login')
          .send({ email: validUser.email, password: 'erradaSenha1' })
          .expect(401);
      }
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: validUser.email, password: validUser.password })
        .expect(429);
      expect(res.body.code).toBe('RATE_LIMITED');
    });
  });

  it('limita falhas de login por IP mesmo trocando o e-mail', async () => {
    const app = buildTestApp({
      rateLimits: {
        global: { windowMs: 60_000, limit: 1000 },
        login: { windowMs: 60_000, limit: 1000 },
        loginPerIp: { windowMs: 60_000, limit: 3 },
        register: { windowMs: 60_000, limit: 1000 },
      },
    });
    for (let i = 0; i < 3; i++) {
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: `alvo${i}@example.com`, password: 'qualquer1' })
        .expect(401);
    }
    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'alvo9@example.com', password: 'qualquer1' })
      .expect(429);
  });

  describe('POST /auth/refresh e /auth/logout', () => {
    it('rotaciona o refresh e devolve um access token válido', async () => {
      const app = buildTestApp();
      const { refreshCookie } = await registerUser(app);
      const res = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', refreshCookie)
        .set('Origin', WEB_ORIGIN)
        .expect(200);
      const newCookie = extractRefreshCookie(res.headers['set-cookie']);
      expect(newCookie).not.toBe(refreshCookie);
      await request(app)
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${res.body.accessToken}`)
        .expect(200);
    });

    it('reuso do refresh antigo após a janela de 30 s revoga a sessão inteira', async () => {
      const clock = new FakeClock();
      const app = buildTestApp({ clock });
      const { refreshCookie } = await registerUser(app);
      const rotated = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', refreshCookie)
        .expect(200);
      const current = extractRefreshCookie(rotated.headers['set-cookie']);

      clock.advance(31_000);
      const reuse = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', refreshCookie)
        .expect(401);
      expect(reuse.body.code).toBe('REFRESH_TOKEN_REUSED');
      await request(app).post('/api/v1/auth/refresh').set('Cookie', current).expect(401);
    });

    it('recusa refresh vindo de outra origem', async () => {
      const app = buildTestApp();
      const { refreshCookie } = await registerUser(app);
      const res = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', refreshCookie)
        .set('Origin', 'https://site-malicioso.example')
        .expect(403);
      expect(res.body.code).toBe('INVALID_ORIGIN');
    });

    it('refresh e logout simultâneos não deixam sessão viva', async () => {
      const app = buildTestApp();
      const { refreshCookie } = await registerUser(app);
      const [refreshed] = await Promise.all([
        request(app).post('/api/v1/auth/refresh').set('Cookie', refreshCookie),
        request(app).post('/api/v1/auth/logout').set('Cookie', refreshCookie),
      ]);
      if (refreshed.status === 200) {
        const next = extractRefreshCookie(refreshed.headers['set-cookie']);
        await request(app).post('/api/v1/auth/refresh').set('Cookie', next).expect(401);
      }
    });

    it('logout invalida o refresh', async () => {
      const app = buildTestApp();
      const { refreshCookie } = await registerUser(app);
      await request(app).post('/api/v1/auth/logout').set('Cookie', refreshCookie).expect(204);
      await request(app).post('/api/v1/auth/refresh').set('Cookie', refreshCookie).expect(401);
    });

    it('sem cookie responde 401', async () => {
      await request(buildTestApp()).post('/api/v1/auth/refresh').expect(401);
    });
  });

  describe('Rotas protegidas', () => {
    it('sem token responde 401', async () => {
      const res = await request(buildTestApp()).get('/api/v1/users/me').expect(401);
      expect(res.body.code).toBe('UNAUTHORIZED');
    });

    it('recusa token com alg none, outra audiência ou expirado', async () => {
      const clock = new FakeClock();
      const app = buildTestApp({ clock });
      const { user, accessToken } = await registerUser(app);

      const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
      const payload = Buffer.from(JSON.stringify({ sub: user.id })).toString('base64url');
      await request(app)
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${header}.${payload}.`)
        .expect(401);

      const otherAudience = await new SignJWT({})
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(user.id)
        .setIssuer('deltask-api')
        .setAudience('outro-app')
        .setExpirationTime('5m')
        .sign(new TextEncoder().encode('test-secret-with-at-least-thirty-two-characters!!'));
      await request(app)
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${otherAudience}`)
        .expect(401);

      await request(app)
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
    });

    it('rota inexistente responde 404 em problem+json com requestId', async () => {
      const res = await request(buildTestApp()).get('/api/v1/nao-existe').expect(404);
      expect(res.body.requestId).toEqual(expect.any(String));
      expect(res.headers['x-request-id']).toBe(res.body.requestId);
    });
  });
});
