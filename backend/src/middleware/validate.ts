import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

/** Valida e substitui req.body pelo resultado do schema (que remove/normaliza campos). */
export function validateBody(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    req.body = schema.parse(req.body ?? {});
    next();
  };
}
