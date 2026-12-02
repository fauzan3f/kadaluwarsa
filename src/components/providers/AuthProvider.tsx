'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  API_BASE_URL,
  authApi,
  clearAuthSession,
  getAccessToken,
  getStoredUser,
  onUnauthorized,
  setAccessToken,
  setStoredUser,
  type AuthUserSummary,
  type LoginPayload,
  type UserProfileResponse,
} from '@/lib/api';
import { isOwnerRole } from '@/lib/format';
import {
  decodeJwtClaims,
  evaluateAccess,
  isSecureTransportUrl,
  type AccessDecision,
  type AccessResource,
  type DecodedJwtClaims,
  type SecurityAction,
} from '@/lib/security';
import { useToast } from './ToastProvider';

export type AuthUser = AuthUserSummary & { is_active?: boolean };

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  tokenClaims: DecodedJwtClaims | null;
  isAuthenticated: boolean;
  isOwner: boolean;
  isHydrating: boolean;
  can: (action: SecurityAction, resource?: AccessResource) => AccessDecision;
  login: (payload: LoginPayload) => Promise<UserProfileResponse | AuthUserSummary>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<UserProfileResponse | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const emptySubscribe = () => () => {};

export function AuthProvider({ children }: { children: ReactNode }) {
  const { pushToast } = useToast();
  const isClientHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isHydrating, setIsHydrating] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function hydrate() {
      const savedToken = getAccessToken();
      const savedUser = getStoredUser();

      if (!savedToken) {
        if (active) setIsHydrating(false);
        return;
      }

      if (active) {
        setToken(savedToken);
        if (savedUser) setUser(savedUser);
      }

      try {
        const res = await authApi.me(controller.signal);
        if (!active) return;
        setUser(res.data);
        setStoredUser(res.data);
      } catch {
        if (!active) return;
        clearAuthSession();
        setToken(null);
        setUser(null);
      } finally {
        if (active) setIsHydrating(false);
      }
    }

    const timer = window.setTimeout(() => {
      void hydrate();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  useEffect(() => {
    return onUnauthorized((err) => {
      clearAuthSession();
      setToken(null);
      setUser(null);
      pushToast({
        kind: 'error',
        title: 'Sesi Berakhir (401)',
        detail: err.message,
      });
    });
  }, [pushToast]);

  const login = useCallback(async (payload: LoginPayload) => {
    const loginRes = await authApi.login(payload);
    setAccessToken(loginRes.access_token);
    setStoredUser(loginRes.user);
    setToken(loginRes.access_token);
    setUser(loginRes.user);

    try {
      const meRes = await authApi.me();
      setUser(meRes.data);
      setStoredUser(meRes.data);
      return meRes.data;
    } catch {
      return loginRes.user;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      if (getAccessToken()) {
        await authApi.logout();
      }
    } catch {
      // Logout is stateless; clear local token even if server unreachable
    } finally {
      clearAuthSession();
      setToken(null);
      setUser(null);
      pushToast({
        kind: 'info',
        title: 'Keluar dari Sistem',
        detail: 'Token akses telah dihapus dari sesi peramban ini.',
      });
    }
  }, [pushToast]);

  const refreshProfile = useCallback(async () => {
    if (!getAccessToken()) return null;
    const res = await authApi.me();
    setUser(res.data);
    setStoredUser(res.data);
    return res.data;
  }, []);

  const isAuthenticated = isClientHydrated && Boolean(token && user);
  const exposedUser = isClientHydrated ? user : null;
  const exposedToken = isClientHydrated ? token : null;
  const tokenClaims = useMemo(() => decodeJwtClaims(exposedToken), [exposedToken]);

  const can = useCallback(
    (action: SecurityAction, resource: AccessResource = {}) =>
      evaluateAccess(
        {
          role: exposedUser?.role,
          isAuthenticated,
          isActive: exposedUser?.is_active !== false,
        },
        action,
        resource,
        { transportSecure: isSecureTransportUrl(API_BASE_URL) }
      ),
    [exposedUser, isAuthenticated]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user: exposedUser,
      token: exposedToken,
      tokenClaims,
      isAuthenticated,
      isOwner: isOwnerRole(exposedUser?.role),
      isHydrating,
      can,
      login,
      logout,
      refreshProfile,
    }),
    [
      exposedUser,
      exposedToken,
      tokenClaims,
      isAuthenticated,
      isHydrating,
      can,
      login,
      logout,
      refreshProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
