import { ConflictError, ForbiddenError, ValidationError } from '../../../shared/errors/AppError.js';

export class EmailInUseError extends ConflictError {
  constructor() {
    super('EMAIL_IN_USE', 'Este e-mail já está em uso');
  }
}

export class InvalidCurrentPasswordError extends ForbiddenError {
  constructor() {
    super('INVALID_CURRENT_PASSWORD', 'Senha atual incorreta');
  }
}

export class CurrentPasswordRequiredError extends ValidationError {
  constructor() {
    super(
      [{ path: 'currentPassword', message: 'Informe a senha atual para trocar o e-mail' }],
      'Senha atual obrigatória',
    );
  }
}
