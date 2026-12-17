import type { RequestHandler } from 'express';
import { UnauthorizedError } from '../shared/errors/AppError.js';
import type { AccessTokenService } from '../infrastructure/security/TokenService.js';

export function createAuthenticate(tokens: AccessTokenService): RequestHandler {
  return async (req, _res, next) => {
    const header = req.get('authorization');
    const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : null;
    if (!token) throw new UnauthorizedError();

    const claims = await tokens.verify(token);
    if (!claims) throw new UnauthorizedError('INVALID_TOKEN', 'Token inválido ou expirado');

    req.auth = { userId: claims.userId };
    next();
  };
}

/** Lê o userId preenchido pelo middleware. Falha alto se a rota esqueceu a autenticação. */
export function requireUserId(req: { auth?: { userId: string } }): string {
  if (!req.auth) throw new UnauthorizedError();
  return req.auth.userId;
}
