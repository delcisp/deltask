import type { AiProviderId, ThemePreference, User as UserDto } from '@deltask/shared';

export type UserRecord = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  timezone: string;
  theme: ThemePreference;
  aiProvider: AiProviderId | null;
  dueSoonHours: number;
  createdAt: Date;
  updatedAt: Date;
};

/** Converte o registro para o DTO público. Nunca expõe o hash da senha. */
export function toUserDto(user: UserRecord): UserDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    timezone: user.timezone,
    theme: user.theme,
    aiProvider: user.aiProvider,
    dueSoonHours: user.dueSoonHours,
    createdAt: user.createdAt.toISOString(),
  };
}

export const DEFAULT_TIMEZONE = 'America/Sao_Paulo';
