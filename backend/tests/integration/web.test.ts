import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { inlineScriptHashes } from '../../src/middleware/serveWeb.js';
import { buildTestApp } from '../helpers/testApp.js';

const THEME_SCRIPT = "document.documentElement.classList.add('dark');";
const dir = mkdtempSync(join(tmpdir(), 'deltask-web-'));
mkdirSync(join(dir, 'assets'));
writeFileSync(
  join(dir, 'index.html'),
  `<!doctype html><html><head><script>${THEME_SCRIPT}</script>` +
    `<script type="module" src="/assets/app-abc.js"></script></head><body><div id="root"></div></body></html>`,
);
writeFileSync(join(dir, 'assets', 'app-abc.js'), 'console.log(1);');
writeFileSync(join(dir, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('frontend servido pela API (WEB_DIST_DIR, ADR-017)', () => {
  const app = buildTestApp({ env: { WEB_DIST_DIR: dir } });

  it('devolve o index.html em qualquer rota da SPA, sem cache', async () => {
    for (const path of ['/', '/tasks', '/assistant/123']) {
      const res = await request(app).get(path).set('Accept', 'text/html');
      expect(res.status, path).toBe(200);
      expect(res.text).toContain('<div id="root">');
      expect(res.headers['cache-control']).toBe('no-cache');
    }
  });

  it('libera na CSP só o script inline do index.html, por hash', async () => {
    const res = await request(app).get('/').set('Accept', 'text/html');
    const [hash] = inlineScriptHashes(`<script>${THEME_SCRIPT}</script>`);
    const scriptSrc = String(res.headers['content-security-policy'])
      .split(';')
      .find((d) => d.startsWith('script-src '));
    expect(scriptSrc).toBe(`script-src 'self' ${hash}`);
  });

  it('serve os assets com cache longo e dá 404 para asset inexistente', async () => {
    const ok = await request(app).get('/assets/app-abc.js');
    expect(ok.status).toBe(200);
    expect(ok.headers['cache-control']).toContain('immutable');
    expect((await request(app).get('/assets/nao-existe.js')).status).toBe(404);
    expect((await request(app).get('/favicon.svg')).status).toBe(200);
  });

  it('não engole as rotas da API', async () => {
    expect((await request(app).get('/api/v1/health')).body).toEqual({ status: 'ok' });
    const missing = await request(app).get('/api/v1/nao-existe').set('Accept', 'text/html');
    expect(missing.status).toBe(404);
    expect(missing.headers['content-type']).toContain('application/problem+json');
    expect((await request(app).get('/api/v1/tasks')).status).toBe(401);
  });
});

describe('sem WEB_DIST_DIR', () => {
  it('a API não serve a SPA', async () => {
    const res = await request(buildTestApp()).get('/tasks').set('Accept', 'text/html');
    expect(res.status).toBe(404);
  });
});
