import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/testApp.js';

describe('Infra HTTP', () => {
  it('serve o OpenAPI gerado dos schemas Zod', async () => {
    const res = await request(buildTestApp()).get('/api/docs.json').expect(200);
    expect(res.body.openapi).toBe('3.1.0');
    expect(Object.keys(res.body.paths)).toEqual(
      expect.arrayContaining([
        '/api/v1/auth/register',
        '/api/v1/users/me',
        '/api/v1/tasks',
        '/api/v1/tasks/{id}/status',
        '/api/v1/calendar',
        '/api/v1/dashboard/summary',
        '/api/v1/notifications',
        '/api/v1/history/tasks',
        '/api/v1/assistant/conversations/{id}/messages',
        '/api/v1/assistant/pending-actions/{id}/confirm',
        '/api/v1/assistant/runs/{id}',
      ]),
    );
  });

  it('o cookie de refresh sai com Secure por padrão', async () => {
    const res = await request(buildTestApp())
      .post('/api/v1/auth/register')
      .send({ name: 'Ana', email: `secure${Date.now()}@example.com`, password: 'senhaForte1' });
    expect(([] as string[]).concat(res.headers['set-cookie'] ?? []).join(';')).toMatch(/Secure/);
  });

  it('aplica cabeçalhos de segurança e esconde o X-Powered-By', async () => {
    const res = await request(buildTestApp()).get('/api/v1/health').expect(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});
