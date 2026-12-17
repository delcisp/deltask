import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/testApp.js';

describe('Infra HTTP', () => {
  it('serve o OpenAPI gerado dos schemas Zod', async () => {
    const res = await request(buildTestApp()).get('/api/docs.json').expect(200);
    expect(res.body.openapi).toBe('3.1.0');
    expect(Object.keys(res.body.paths)).toEqual(
      expect.arrayContaining(['/api/v1/auth/register', '/api/v1/users/me']),
    );
  });

  it('aplica cabeçalhos de segurança e esconde o X-Powered-By', async () => {
    const res = await request(buildTestApp()).get('/api/v1/health').expect(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});
