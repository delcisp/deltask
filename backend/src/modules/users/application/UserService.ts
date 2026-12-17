import type {
  ChangePasswordInput,
  DeleteAccountInput,
  UpdatePreferencesInput,
  UpdateProfileInput,
  User,
} from '@deltask/shared';
import { NotFoundError } from '../../../shared/errors/AppError.js';
import type { PasswordHasher } from '../../../infrastructure/security/PasswordHasher.js';
import { toUserDto, type UserRecord } from '../domain/User.js';
import {
  CurrentPasswordRequiredError,
  EmailInUseError,
  InvalidCurrentPasswordError,
} from '../domain/errors.js';
import type { UserRepository } from './UserRepository.js';

/** Revoga todas as sessões de um usuário. Implementado pelo módulo auth. */
export interface SessionRevoker {
  revokeAllForUser(userId: string): Promise<void>;
}

export class UserService {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly sessions: SessionRevoker,
  ) {}

  async getProfile(userId: string): Promise<User> {
    return toUserDto(await this.requireUser(userId));
  }

  async updateProfile(userId: string, input: UpdateProfileInput): Promise<User> {
    const user = await this.requireUser(userId);
    const emailChanged = input.email !== undefined && input.email !== user.email;

    if (emailChanged) {
      await this.assertCurrentPassword(user, input.currentPassword);
      const owner = await this.users.findByEmail(input.email!);
      if (owner && owner.id !== user.id) throw new EmailInUseError();
    }

    const updated = await this.users.update(userId, {
      ...(input.name !== undefined && { name: input.name }),
      ...(emailChanged && { email: input.email }),
      ...(input.timezone !== undefined && { timezone: input.timezone }),
    });
    return toUserDto(updated);
  }

  async updatePreferences(userId: string, input: UpdatePreferencesInput): Promise<User> {
    await this.requireUser(userId);
    const updated = await this.users.update(userId, input);
    return toUserDto(updated);
  }

  /** Troca a senha e revoga todas as sessões. O controller abre uma sessão nova em seguida. */
  async changePassword(userId: string, input: ChangePasswordInput): Promise<void> {
    const user = await this.requireUser(userId);
    await this.assertCurrentPassword(user, input.currentPassword);
    const passwordHash = await this.hasher.hash(input.newPassword);
    await this.users.update(userId, { passwordHash });
    await this.sessions.revokeAllForUser(userId);
  }

  /** Exclui a conta e todos os dados em cascata (RF-AUTH-08). */
  async deleteAccount(userId: string, input: DeleteAccountInput): Promise<void> {
    const user = await this.requireUser(userId);
    await this.assertCurrentPassword(user, input.currentPassword);
    await this.users.delete(userId);
  }

  private async requireUser(userId: string): Promise<UserRecord> {
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundError('Usuário');
    return user;
  }

  private async assertCurrentPassword(user: UserRecord, password: string | undefined) {
    if (!password) throw new CurrentPasswordRequiredError();
    const ok = await this.hasher.verify(password, user.passwordHash);
    if (!ok) throw new InvalidCurrentPasswordError();
  }
}
