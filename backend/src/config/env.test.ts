import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  JWT_SECRET: 'x'.repeat(32),
};

describe('loadEnv: WEB_ORIGIN', () => {
  it('usa o valor informado', () => {
    expect(loadEnv({ ...base, WEB_ORIGIN: 'http://localhost:8080' }).WEB_ORIGIN).toBe(
      'http://localhost:8080',
    );
  });

  it('cai para RENDER_EXTERNAL_URL quando vazio (deploy no Render)', () => {
    const env = loadEnv({
      ...base,
      WEB_ORIGIN: '',
      RENDER_EXTERNAL_URL: 'https://deltask.onrender.com',
    });
    expect(env.WEB_ORIGIN).toBe('https://deltask.onrender.com');
  });

  it('mantém o padrão de desenvolvimento sem nenhum dos dois', () => {
    expect(loadEnv(base).WEB_ORIGIN).toBe('http://localhost:5173');
  });

  it('WEB_DIST_DIR vazio equivale a não servir o frontend', () => {
    expect(loadEnv({ ...base, WEB_DIST_DIR: '' }).WEB_DIST_DIR).toBeUndefined();
  });
});
