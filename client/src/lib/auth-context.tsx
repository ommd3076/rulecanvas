import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import type { User } from './types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  jwtToken: string | null;
  sessionId: string | null;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: { name: string; email: string; password: string; department?: string }) => Promise<User>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  mintToken: () => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [jwtToken, setJwtToken] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    try {
      const res = await api.auth.me();
      setUser(res.user);
      setSessionId(res.sessionId);
    } catch {
      setUser(null);
      setSessionId(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.auth.login(email, password);
    setUser(res.user);
    setJwtToken(res.jwtToken);
    setSessionId(res.sessionId);
    return res.user;
  }, []);

  const register = useCallback(
    async (payload: { name: string; email: string; password: string; department?: string }) => {
      const res = await api.auth.register(payload);
      setUser(res.user);
      setJwtToken(res.jwtToken);
      setSessionId(res.sessionId);
      return res.user;
    },
    []
  );

  const logout = useCallback(async () => {
    await api.auth.logout();
    setUser(null);
    setJwtToken(null);
    setSessionId(null);
  }, []);

  const mintToken = useCallback(async () => {
    const res = await api.auth.mintToken();
    setJwtToken(res.token);
    return res.token;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        jwtToken,
        sessionId,
        login,
        register,
        logout,
        refreshSession,
        mintToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
