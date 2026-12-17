import type { LoginInput, RegisterInput, User } from '@deltask/shared';
import { UnauthorizedError } from '../../../shared/errors/AppError.js';
import type { PasswordHasher } from '../../../infrastructure/security/PasswordHasher.js';
import {
  DEFAULT_TIMEZONE,
  EmailInUseError,
  toUserDto,
  type UserRepository,
} from '../../users/index.js';
import type { IssuedSession, SessionService } from './SessionService.js';

export type AuthResult = { user: User; session: IssuedSession };

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly sessions: SessionService,
  ) {}

  async register(input: RegisterInput): Promise<AuthResult> {
    if (await this.users.findByEmail(input.email)) throw new EmailInUseError();
    const passwordHash = await this.hasher.hash(input.password);
    const user = await this.users.create({
      name: input.name,
      email: input.email,
      passwordHash,
      timezone: input.timezone ?? DEFAULT_TIMEZONE,
    });
    return { user: toUserDto(user), session: await this.sessions.open(user.id) };
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const user = await this.users.findByEmail(input.email);
    if (!user) {
      await this.hasher.verifyDummy(input.password);
      throw invalidCredentials();
    }
    if (!(await this.hasher.verify(input.password, user.passwordHash))) throw invalidCredentials();
    return { user: toUserDto(user), session: await this.sessions.open(user.id) };
  }

  refresh(refreshToken: string): Promise<IssuedSession> {
    return this.sessions.rotate(refreshToken);
  }

  logout(refreshToken: string): Promise<void> {
    return this.sessions.revoke(refreshToken);
  }
}

function invalidCredentials() {
  return new UnauthorizedError('INVALID_CREDENTIALS', 'E-mail ou senha inválidos');
}
