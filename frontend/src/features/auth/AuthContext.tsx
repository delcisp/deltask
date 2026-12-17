import type { LoginInput, RegisterInput, User } from '@deltask/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api } from '@/lib/apiClient';
import { authApi } from './api';

type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

type AuthContextValue = {
  status: AuthStatus;
  user: User | null;
  login: (input: LoginInput) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
  setUser: (user: User) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUserState] = useState<User | null>(null);

  const setUser = useCallback((next: User) => {
    setUserState(next);
    setStatus('authenticated');
  }, []);

  const clear = useCallback(() => {
    api.setAccessToken(null);
    setUserState(null);
    setStatus('anonymous');
    queryClient.clear();
  }, [queryClient]);

  // Ao abrir o app, tenta recuperar a sessão pelo cookie de refresh.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await api.refreshSession();
        if (cancelled) return;
        if (!token) return clear();
        const me = await authApi.me();
        if (!cancelled) setUser(me);
      } catch {
        // API fora do ar ou erro inesperado: mostra o login em vez de carregar para sempre.
        if (!cancelled) clear();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clear, setUser]);

  // Se a renovação falhar no meio do uso, volta para o login e descarta os dados em cache.
  useEffect(
    () =>
      api.onSessionChange((token) => {
        if (!token) {
          setUserState(null);
          setStatus('anonymous');
          queryClient.clear();
        }
      }),
    [queryClient],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      setUser,
      login: async (input) => {
        const res = await authApi.login(input);
        api.setAccessToken(res.accessToken);
        setUser(res.user);
        return res.user;
      },
      register: async (input) => {
        const res = await authApi.register(input);
        api.setAccessToken(res.accessToken);
        setUser(res.user);
        return res.user;
      },
      logout: async () => {
        try {
          await authApi.logout();
        } finally {
          clear();
        }
      },
    }),
    [status, user, setUser, clear],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>');
  return ctx;
}
