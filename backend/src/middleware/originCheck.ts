import type { RequestHandler } from 'express';
import { ForbiddenError } from '../shared/errors/AppError.js';

/** Defesa extra de CSRF nas rotas que usam o cookie de refresh: Origin, se presente, precisa bater. */
export function requireSameOrigin(allowedOrigin: string): RequestHandler {
  return (req, _res, next) => {
    const origin = req.get('origin');
    if (origin && origin !== allowedOrigin) {
      throw new ForbiddenError('INVALID_ORIGIN', 'Origem não permitida');
    }
    next();
  };
}
