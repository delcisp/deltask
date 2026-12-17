// API pública do módulo users. Outros módulos só importam daqui.
export type { UserRecord } from './domain/User.js';
export { toUserDto, DEFAULT_TIMEZONE } from './domain/User.js';
export { EmailInUseError } from './domain/errors.js';
export type { UserRepository } from './application/UserRepository.js';
export { UserService, type SessionRevoker } from './application/UserService.js';
export { PrismaUserRepository } from './infrastructure/PrismaUserRepository.js';
export { createUsersRouter } from './http/users.routes.js';
