import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { AuthMode, UserProfile } from '../types';
import { CONFIGURED_AUTH_MODE, api, configureApiAuth } from '../services/api';
import {
  cognitoConfirmForgotPassword,
  cognitoConfirmSignUp,
  cognitoForgotPassword,
  cognitoGlobalSignOut,
  cognitoRefresh,
  cognitoResendCode,
  cognitoSignIn,
  cognitoSignUp,
  cognitoUpdateName,
} from '../services/cognitoAuth';

const SESSION_KEY = 'secret_santa_sorted_session_v1';

interface StoredSession {
  mode: AuthMode;
  idToken: string;
  accessToken?: string;
  refreshToken?: string;
  user: UserProfile;
}

interface AuthContextValue {
  user: UserProfile | null;
  authMode: AuthMode;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (
    name: string,
    email: string,
    password: string,
  ) => Promise<{ needsConfirmation: boolean; email: string }>;
  confirmSignUp: (email: string, code: string) => Promise<void>;
  resendConfirmationCode: (email: string) => Promise<void>;
  forgotPassword: (email: string) => Promise<{ message: string; devResetCode?: string }>;
  resetPassword: (email: string, code: string, newPassword: string) => Promise<string>;
  updateProfileName: (name: string) => Promise<UserProfile>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed?.idToken || !parsed?.user || parsed.mode !== CONFIGURED_AUTH_MODE) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveStoredSession(session: StoredSession | null) {
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
    return;
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

function decodeJwtExp(token: string): number | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const padded = part.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (part.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    return typeof payload.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<StoredSession | null>(() => loadStoredSession());
  const [loading, setLoading] = useState(true);
  const sessionRef = useRef<StoredSession | null>(session);
  sessionRef.current = session;

  const setAndPersist = useCallback((next: StoredSession | null) => {
    sessionRef.current = next;
    setSession(next);
    saveStoredSession(next);
  }, []);

  const getValidToken = useCallback(async (): Promise<string | null> => {
    const current = sessionRef.current;
    if (!current?.idToken) return null;

    if (current.mode === 'cognito' && current.refreshToken) {
      const exp = decodeJwtExp(current.idToken);
      const nowSec = Math.floor(Date.now() / 1000);
      if (exp && exp - nowSec < 90) {
        try {
          const refreshed = await cognitoRefresh(current.refreshToken);
          const updated: StoredSession = {
            ...current,
            idToken: refreshed.idToken,
            accessToken: refreshed.accessToken,
            refreshToken: refreshed.refreshToken,
          };
          setAndPersist(updated);
          return updated.idToken;
        } catch {
          setAndPersist(null);
          return null;
        }
      }
    }

    return current.idToken;
  }, [setAndPersist]);

  useEffect(() => {
    configureApiAuth(getValidToken, () => {
      setAndPersist(null);
    });
  }, [getValidToken, setAndPersist]);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      const existing = sessionRef.current;
      if (!existing) {
        if (active) setLoading(false);
        return;
      }
      try {
        const res = await api.getMe();
        if (active) {
          setAndPersist({ ...existing, user: res.user });
        }
      } catch {
        if (active) setAndPersist(null);
      } finally {
        if (active) setLoading(false);
      }
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, [setAndPersist]);

  const login = useCallback(
    async (email: string, password: string) => {
      if (CONFIGURED_AUTH_MODE === 'cognito') {
        const tokens = await cognitoSignIn(email, password);
        const tempSession: StoredSession = {
          mode: 'cognito',
          idToken: tokens.idToken,
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          user: { userId: '', name: '', email: email.trim().toLowerCase() },
        };
        setAndPersist(tempSession);
        try {
          const me = await api.getMe();
          setAndPersist({ ...tempSession, user: me.user });
        } catch (err) {
          setAndPersist(null);
          throw err;
        }
        return;
      }

      const res = await api.localLogin(email, password);
      setAndPersist({
        mode: 'local',
        idToken: res.token,
        user: res.user,
      });
    },
    [setAndPersist],
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const normalizedEmail = email.trim().toLowerCase();
      if (CONFIGURED_AUTH_MODE === 'cognito') {
        const res = await cognitoSignUp(name, normalizedEmail, password);
        if (res.userConfirmed) {
          await login(normalizedEmail, password);
          return { needsConfirmation: false, email: normalizedEmail };
        }
        return { needsConfirmation: true, email: normalizedEmail };
      }

      const res = await api.localRegister(name, normalizedEmail, password);
      setAndPersist({
        mode: 'local',
        idToken: res.token,
        user: res.user,
      });
      return { needsConfirmation: false, email: normalizedEmail };
    },
    [login, setAndPersist],
  );

  const confirmSignUp = useCallback(async (email: string, code: string) => {
    if (CONFIGURED_AUTH_MODE === 'cognito') {
      await cognitoConfirmSignUp(email, code);
    }
  }, []);

  const resendConfirmationCode = useCallback(async (email: string) => {
    if (CONFIGURED_AUTH_MODE === 'cognito') {
      await cognitoResendCode(email);
    }
  }, []);

  const forgotPassword = useCallback(async (email: string) => {
    if (CONFIGURED_AUTH_MODE === 'cognito') {
      await cognitoForgotPassword(email);
      return {
        message: 'Check your email for the 6-digit password reset verification code from Amazon Cognito.',
      };
    }
    const res = await api.localForgotPassword(email);
    return { message: res.message, devResetCode: res.devResetCode };
  }, []);

  const resetPassword = useCallback(async (email: string, code: string, newPassword: string) => {
    if (CONFIGURED_AUTH_MODE === 'cognito') {
      await cognitoConfirmForgotPassword(email, code, newPassword);
      return 'Your password has been reset. You can now sign in.';
    }
    const res = await api.localResetPassword(email, code, newPassword);
    return res.message;
  }, []);

  const updateProfileName = useCallback(
    async (name: string) => {
      const current = sessionRef.current;
      if (current?.mode === 'cognito' && current.accessToken) {
        await cognitoUpdateName(current.accessToken, name);
      }
      const res = await api.updateMe(name);
      if (current) {
        setAndPersist({ ...current, user: res.user });
      }
      return res.user;
    },
    [setAndPersist],
  );

  const logout = useCallback(async () => {
    const current = sessionRef.current;
    if (current?.mode === 'cognito' && current.accessToken) {
      await cognitoGlobalSignOut(current.accessToken);
    }
    setAndPersist(null);
  }, [setAndPersist]);

  return (
    <AuthContext.Provider
      value={{
        user: session?.user || null,
        authMode: CONFIGURED_AUTH_MODE,
        loading,
        login,
        register,
        confirmSignUp,
        resendConfirmationCode,
        forgotPassword,
        resetPassword,
        updateProfileName,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
