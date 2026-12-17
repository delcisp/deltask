import type { ChangePasswordInput, ThemePreference, UpdateProfileInput } from '@deltask/shared';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { toast } from '@/components/ui/Toaster';
import { useAuth } from '@/features/auth/AuthContext';
import { usersApi } from '@/features/auth/api';
import { useTheme } from '@/features/theme/ThemeContext';
import { api, ApiError } from '@/lib/apiClient';

export function useUpdateProfile() {
  const { setUser } = useAuth();
  return useMutation({
    mutationFn: (input: UpdateProfileInput) => usersApi.updateProfile(input),
    onSuccess: (user) => {
      setUser(user);
      toast.success('Perfil atualizado');
    },
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (input: ChangePasswordInput) => usersApi.changePassword(input),
    onSuccess: ({ accessToken }) => {
      api.setAccessToken(accessToken);
      toast.success('Senha alterada. As outras sessões foram encerradas.');
    },
  });
}

/** Salva o tema no perfil, para valer em todos os dispositivos. */
export function useSaveTheme() {
  const { setUser } = useAuth();
  return useMutation({
    mutationFn: (theme: ThemePreference) => usersApi.updatePreferences({ theme }),
    onSuccess: setUser,
    onError: () => toast.error('Não foi possível salvar o tema no seu perfil.'),
  });
}

/** Na primeira carga do usuário, aplica o tema salvo no perfil. */
export function useSyncThemeWithProfile() {
  const { user } = useAuth();
  const { preference, setPreference } = useTheme();
  const synced = useRef(false);
  useEffect(() => {
    if (!user || synced.current) return;
    synced.current = true;
    if (user.theme !== preference) setPreference(user.theme);
  }, [user, preference, setPreference]);
}

export function errorMessage(
  error: unknown,
  fallback = 'Algo deu errado. Tente novamente.',
): string {
  return error instanceof ApiError ? error.message : fallback;
}
