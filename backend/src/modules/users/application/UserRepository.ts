import type { AiProviderId, ThemePreference } from '@deltask/shared';
import type { UserRecord } from '../domain/User.js';

export type CreateUserData = {
  name: string;
  email: string;
  passwordHash: string;
  timezone: string;
};

export type UpdateUserData = Partial<{
  name: string;
  email: string;
  timezone: string;
  theme: ThemePreference;
  aiProvider: AiProviderId | null;
  dueSoonHours: number;
  passwordHash: string;
}>;

export interface UserRepository {
  findById(id: string): Promise<UserRecord | null>;
  findByEmail(email: string): Promise<UserRecord | null>;
  /** Lança EmailInUseError se o e-mail já existir (inclusive em corrida). */
  create(data: CreateUserData): Promise<UserRecord>;
  update(id: string, data: UpdateUserData): Promise<UserRecord>;
  delete(id: string): Promise<void>;
}
