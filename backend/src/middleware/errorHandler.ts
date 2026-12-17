import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { Logger } from 'pino';
import { ZodError } from 'zod';
import { AppError } from '../shared/errors/AppError.js';

const ERROR_TYPE_BASE = 'https://deltask.dev/errors/';

type Problem = {
  type: string;
  title: string;
  status: number;
  code: string;
  detail?: string;
  requestId?: string;
  errors?: { path: string; message: string }[];
};

export const notFoundHandler: RequestHandler = (req, res) => {
  sendProblem(res, {
    type: `${ERROR_TYPE_BASE}not-found`,
    title: 'Não encontrado',
    status: 404,
    code: 'ROUTE_NOT_FOUND',
    detail: `Rota ${req.method} ${req.path} não existe`,
    requestId: req.requestId,
  });
};

/** Tratamento global: todo erro vira application/problem+json (RFC 9457). */
export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, req, res, _next) => {
    const problem = toProblem(error);
    problem.requestId = req.requestId;
    if (problem.status >= 500) {
      logger.error({ err: error, requestId: req.requestId }, 'Erro não tratado');
    }
    sendProblem(res, problem);
  };
}

function toProblem(error: unknown): Problem {
  if (error instanceof AppError) {
    return {
      type: `${ERROR_TYPE_BASE}${slug(error.code)}`,
      title: error.title,
      status: error.status,
      code: error.code,
      detail: error.detail,
      errors: error.errors,
    };
  }
  if (error instanceof ZodError) {
    return {
      type: `${ERROR_TYPE_BASE}validation`,
      title: 'Dados inválidos',
      status: 422,
      code: 'VALIDATION_ERROR',
      errors: error.issues.map((issue) => ({
        path: issue.path.join('.') || '(corpo)',
        message: issue.message,
      })),
    };
  }
  const bodyParserType = (error as { type?: string } | null)?.type;
  if (bodyParserType === 'entity.parse.failed') {
    return basic(
      400,
      'MALFORMED_JSON',
      'JSON inválido',
      'O corpo da requisição não é um JSON válido',
    );
  }
  if (bodyParserType === 'entity.too.large') {
    return basic(413, 'PAYLOAD_TOO_LARGE', 'Corpo grande demais', 'Limite de 100 KB');
  }
  // Outros erros do body-parser/Express (http-errors) com status 4xx público.
  const httpError = error as { status?: number; expose?: boolean; message?: string } | null;
  if (httpError?.expose && httpError.status && httpError.status >= 400 && httpError.status < 500) {
    return basic(
      httpError.status,
      'BAD_REQUEST',
      'Requisição inválida',
      httpError.message ?? 'Requisição inválida',
    );
  }
  return basic(500, 'INTERNAL_ERROR', 'Erro interno', 'Algo deu errado. Tente novamente.');
}

function basic(status: number, code: string, title: string, detail: string): Problem {
  return { type: `${ERROR_TYPE_BASE}${slug(code)}`, title, status, code, detail };
}

function slug(code: string): string {
  return code.toLowerCase().replaceAll('_', '-');
}

function sendProblem(res: Parameters<RequestHandler>[1], problem: Problem): void {
  res.status(problem.status).type('application/problem+json').json(problem);
}
