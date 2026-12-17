export type FieldError = { path: string; message: string };

/** Erro de aplicação com status HTTP e código estável, serializado como RFC 9457. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly title: string,
    readonly detail?: string,
    readonly errors?: FieldError[],
  ) {
    super(detail ?? title);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(errors: FieldError[], detail?: string) {
    super(422, 'VALIDATION_ERROR', 'Dados inválidos', detail, errors);
  }
}

export class UnauthorizedError extends AppError {
  constructor(code = 'UNAUTHORIZED', detail = 'Autenticação necessária') {
    super(401, code, 'Não autenticado', detail);
  }
}

export class ForbiddenError extends AppError {
  constructor(code = 'FORBIDDEN', detail = 'Operação não permitida') {
    super(403, code, 'Acesso negado', detail);
  }
}

/** Também usado para recursos de outro usuário, para não revelar que existem. */
export class NotFoundError extends AppError {
  constructor(resource = 'Recurso') {
    super(404, 'NOT_FOUND', 'Não encontrado', `${resource} não encontrado`);
  }
}

export class ConflictError extends AppError {
  constructor(code: string, detail: string) {
    super(409, code, 'Conflito', detail);
  }
}
