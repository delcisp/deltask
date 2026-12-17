import type {
  AuthResponse,
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
  UpdatePreferencesInput,
  UpdateProfileInput,
  User,
} from '@deltask/shared';
import { api } from '@/lib/apiClient';

export const authApi = {
  register: (input: RegisterInput) => api.post<AuthResponse>('/auth/register', input),
  login: (input: LoginInput) => api.post<AuthResponse>('/auth/login', input),
  logout: () => api.post<void>('/auth/logout'),
  me: () => api.get<User>('/users/me'),
};

export const usersApi = {
  updateProfile: (input: UpdateProfileInput) => api.patch<User>('/users/me', input),
  updatePreferences: (input: UpdatePreferencesInput) =>
    api.patch<User>('/users/me/preferences', input),
  changePassword: (input: ChangePasswordInput) =>
    api.patch<{ accessToken: string }>('/users/me/password', input),
};
