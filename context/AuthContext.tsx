import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getStoredToken, setStoredToken, setUnauthorizedHandler } from '../lib/api';
import type { Role, User, UserSession } from '../types';

interface AuthContextValue {
  user: User | null;
  session: UserSession | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<{ user?: User; mfa_required?: boolean; challenge_token?: string }>;
  completeMfaLogin: (challengeToken: string, code: string) => Promise<User>;
  register: (payload: { full_name: string; email: string; password: string; role: Exclude<Role, 'admin'> }) => Promise<User>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<UserSession | null>(null);
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [loading, setLoading] = useState<boolean>(true);

  const clearAuth = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
    setSession(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const existing = getStoredToken();
    if (!existing) {
      clearAuth();
      setLoading(false);
      return;
    }
    try {
      const res = await apiRequest<{ user: User; session: UserSession }>('/api/v1/auth/me');
      setUser(res.data.user);
      setSession(res.data.session);
      setToken(existing);
    } catch {
      clearAuth();
    } finally {
      setLoading(false);
    }
  }, [clearAuth]);

  useEffect(() => {
    setUnauthorizedHandler(clearAuth);
    return () => setUnauthorizedHandler(null);
  }, [clearAuth]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  // Automatically log out when the current session expires.
  useEffect(() => {
    if (!session?.expires_at) return;
    const msLeft = new Date(session.expires_at).getTime() - Date.now();
    if (msLeft <= 0) {
      clearAuth();
      return;
    }
    const timer = window.setTimeout(() => {
      clearAuth();
    }, Math.min(msLeft, 2147483000));
    return () => window.clearTimeout(timer);
  }, [session?.expires_at, clearAuth]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiRequest<{ token?: string; expires_at?: string; user?: User; mfa_required?: boolean; challenge_token?: string }>('/api/v1/auth/login', {
      method: 'POST',
      auth: false,
      body: { email, password },
    });
    if (res.data.mfa_required) {
      return res.data;
    }
    if (!res.data.token || !res.data.user) {
      throw new Error('The server returned an incomplete login response.');
    }
    setStoredToken(res.data.token);
    setToken(res.data.token);
    setUser(res.data.user);
    // Load full session metadata
    try {
      const me = await apiRequest<{ user: User; session: UserSession }>('/api/v1/auth/me');
      setSession(me.data.session);
      setUser(me.data.user);
    } catch {
      // login succeeded even if /me fails transiently
    }
    return res.data.user;
  }, []);

  const completeMfaLogin = useCallback(async (challengeToken: string, code: string): Promise<User> => {
    const res = await apiRequest<{ token: string; user: User }>('/api/v1/auth/login/mfa', {
      method: 'POST',
      auth: false,
      body: { challenge_token: challengeToken, code },
    });
    setStoredToken(res.data.token);
    setToken(res.data.token);
    setUser(res.data.user);
    try {
      const me = await apiRequest<{ user: User; session: UserSession }>('/api/v1/auth/me');
      setSession(me.data.session);
      setUser(me.data.user);
    } catch {
      // The token is valid even if the optional profile refresh fails.
    }
    return res.data.user;
  }, []);

  const register = useCallback(
    async (payload: { full_name: string; email: string; password: string; role: Exclude<Role, 'admin'> }): Promise<User> => {
      const res = await apiRequest<User>('/api/v1/auth/register', {
        method: 'POST',
        auth: false,
        body: payload,
      });
      return res.data;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await apiRequest('/api/v1/auth/logout', { method: 'POST' });
      }
    } catch {
      // ignore errors on logout
    } finally {
      clearAuth();
    }
  }, [clearAuth]);

  return (
    <AuthContext.Provider value={{ user, session, token, loading, login, completeMfaLogin, register, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
