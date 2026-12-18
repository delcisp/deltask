import { describe, expect, it } from 'vitest';
import { createLogger } from './logger.js';

describe('logger', () => {
  it('nunca grava senhas, tokens, cookies nem chaves de API', () => {
    const lines: string[] = [];
    const logger = createLogger('info', { write: (line: string) => lines.push(line) });
    logger.info(
      {
        req: {
          headers: { authorization: 'Bearer abc.def.ghi', cookie: 'dt_refresh=segredo' },
          body: { password: 'senhaForte1', newPassword: 'outraSenha2' },
        },
        provider: { apiKey: 'AIzaSyFAKEFAKEFAKEFAKEFAKEFAKEFAKE00' },
        session: { accessToken: 'tok', refreshToken: 'ref' },
        user: { passwordHash: '$2b$12$hash' },
      },
      'pedido',
    );
    const out = lines.join('');
    for (const secret of [
      'abc.def.ghi',
      'dt_refresh=segredo',
      'senhaForte1',
      'outraSenha2',
      'AIzaSy',
      '"tok"',
      '"ref"',
      '$2b$12$hash',
    ]) {
      expect(out).not.toContain(secret);
    }
    expect(out).toContain('[redacted]');
  });
});
