import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseEnabled, supabase } from '../lib/supabase';

export interface AuthSignInResult {
  ok: boolean;
  error?: string;
}

export interface AuthContextValue {
  isSupabaseEnabled: boolean;
  isLoading: boolean;
  session: Session | null;
  user: User | null;
  isAdmin: boolean;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<AuthSignInResult>;
  signOut: () => Promise<void>;
  refreshAdminStatus: () => Promise<boolean>;
}

interface AdminVerificationResult {
  verified: boolean;
  notFound: boolean;
  error?: string;
}

const UNAUTHORIZED_ADMIN_MESSAGE =
  'Access denied: this account is not registered as an authorized Admin.';

const AuthContext = createContext<AuthContextValue | null>(null);

async function verifyAdminRecord(userId: string): Promise<AdminVerificationResult> {
  if (!isSupabaseEnabled || !supabase) {
    return { verified: false, notFound: false };
  }

  try {
    const { data, error } = await supabase
      .from('admin_users')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      return { verified: false, notFound: false, error: error.message };
    }

    if (data?.user_id === userId) {
      return { verified: true, notFound: false };
    }

    return { verified: false, notFound: true };
  } catch (err) {
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Unable to verify Admin authorization.';
    return { verified: false, notFound: false, error: message };
  }
}

async function safeSignOutSession(): Promise<void> {
  if (!isSupabaseEnabled || !supabase) {
    return;
  }

  try {
    const { error } = await supabase.auth.signOut();
    if (!error) {
      return;
    }
  } catch {
    // Fall back to local session cleanup below
  }

  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // Ignore local cleanup error so client state remains cleared
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseEnabled);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const syncEpochRef = useRef(0);
  const signingInRef = useRef(false);

  const syncSessionAndAdmin = useCallback(
    async (
      nextSession: Session | null,
      isEffectActive?: () => boolean
    ): Promise<boolean> => {
      const syncId = ++syncEpochRef.current;

      const isCurrent = () =>
        mountedRef.current &&
        (!isEffectActive || isEffectActive()) &&
        syncId === syncEpochRef.current;

      if (!isSupabaseEnabled || !supabase || !nextSession?.user) {
        if (isCurrent()) {
          setSession(null);
          setUser(null);
          setIsAdmin(false);
          setIsLoading(false);
        }
        return false;
      }

      const check = await verifyAdminRecord(nextSession.user.id);
      if (!isCurrent()) {
        return false;
      }

      if (check.verified) {
        setSession(nextSession);
        setUser(nextSession.user);
        setIsAdmin(true);
        setAuthError(null);
        setIsLoading(false);
        return true;
      }

      if (check.notFound) {
        setSession(null);
        setUser(null);
        setIsAdmin(false);
        setAuthError(UNAUTHORIZED_ADMIN_MESSAGE);
        setIsLoading(false);
        await safeSignOutSession();
        return false;
      }

      setSession(nextSession);
      setUser(nextSession.user);
      setIsAdmin(false);
      setAuthError(check.error ?? 'Unable to verify Admin authorization.');
      setIsLoading(false);
      return false;
    },
    []
  );

  useEffect(() => {
    mountedRef.current = true;

    // Keep zero network activity when Supabase is disabled
    if (!isSupabaseEnabled || !supabase) {
      setIsLoading(false);
      setSession(null);
      setUser(null);
      setIsAdmin(false);
      setAuthError(null);
      return () => {
        mountedRef.current = false;
      };
    }

    let effectActive = true;
    const isEffectActive = () => effectActive;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!effectActive || !mountedRef.current) {
        return;
      }

      // signIn() performs its own single verification, rejection cleanup, and state transition
      if (signingInRef.current && (event === 'SIGNED_IN' || event === 'SIGNED_OUT')) {
        return;
      }

      if (event === 'SIGNED_OUT') {
        syncEpochRef.current += 1;
        setSession(null);
        setUser(null);
        setIsAdmin(false);
        setIsLoading(false);
        return;
      }

      void syncSessionAndAdmin(nextSession, isEffectActive);
    });

    return () => {
      effectActive = false;
      mountedRef.current = false;
      subscription.unsubscribe();
    };
  }, [syncSessionAndAdmin]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthSignInResult> => {
      if (!isSupabaseEnabled || !supabase) {
        return {
          ok: false,
          error: 'Supabase integration is disabled.',
        };
      }

      const trimmedEmail = email.trim();
      if (!trimmedEmail || !password) {
        const msg = 'Email and password are required.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }

      const attemptId = ++syncEpochRef.current;
      signingInRef.current = true;
      setAuthError(null);
      setIsLoading(true);

      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (attemptId !== syncEpochRef.current || !mountedRef.current) {
          if (data?.session) {
            await safeSignOutSession();
          }
          return { ok: false, error: 'Sign-in was cancelled.' };
        }

        if (error || !data.user || !data.session) {
          const msg = error?.message ?? 'Unable to sign in.';
          setAuthError(msg);
          setSession(null);
          setUser(null);
          setIsAdmin(false);
          return { ok: false, error: msg };
        }

        const check = await verifyAdminRecord(data.user.id);

        if (attemptId !== syncEpochRef.current || !mountedRef.current) {
          await safeSignOutSession();
          return { ok: false, error: 'Sign-in was cancelled.' };
        }

        if (!check.verified) {
          const msg = check.error ?? UNAUTHORIZED_ADMIN_MESSAGE;
          setAuthError(msg);
          setSession(null);
          setUser(null);
          setIsAdmin(false);
          await safeSignOutSession();
          return { ok: false, error: msg };
        }

        setSession(data.session);
        setUser(data.user);
        setIsAdmin(true);
        setAuthError(null);
        return { ok: true };
      } catch (err) {
        const msg =
          err instanceof Error && err.message ? err.message : 'Unable to sign in.';
        if (attemptId === syncEpochRef.current && mountedRef.current) {
          setAuthError(msg);
          setSession(null);
          setUser(null);
          setIsAdmin(false);
        }
        return { ok: false, error: msg };
      } finally {
        signingInRef.current = false;
        if (attemptId === syncEpochRef.current && mountedRef.current) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  const signOut = useCallback(async () => {
    syncEpochRef.current += 1;
    signingInRef.current = false;
    setAuthError(null);
    setSession(null);
    setUser(null);
    setIsAdmin(false);
    setIsLoading(false);

    await safeSignOutSession();
  }, []);

  const refreshAdminStatus = useCallback(async (): Promise<boolean> => {
    if (!isSupabaseEnabled || !supabase) {
      setIsAdmin(false);
      return false;
    }

    const syncId = ++syncEpochRef.current;

    try {
      const { data, error } = await supabase.auth.getSession();
      if (!mountedRef.current || syncId !== syncEpochRef.current) {
        return false;
      }

      if (error) {
        setIsAdmin(false);
        setAuthError(error.message);
        return false;
      }

      const activeSession = data.session;
      const activeUser = activeSession?.user ?? null;

      if (!activeUser) {
        setSession(null);
        setUser(null);
        setIsAdmin(false);
        return false;
      }

      const check = await verifyAdminRecord(activeUser.id);
      if (!mountedRef.current || syncId !== syncEpochRef.current) {
        return false;
      }

      if (check.verified) {
        setSession(activeSession);
        setUser(activeUser);
        setIsAdmin(true);
        setAuthError(null);
        return true;
      }

      if (check.notFound) {
        setSession(null);
        setUser(null);
        setIsAdmin(false);
        setAuthError(UNAUTHORIZED_ADMIN_MESSAGE);
        await safeSignOutSession();
        return false;
      }

      setSession(activeSession);
      setUser(activeUser);
      setIsAdmin(false);
      setAuthError(check.error ?? 'Unable to verify Admin authorization.');
      return false;
    } catch (err) {
      if (mountedRef.current && syncId === syncEpochRef.current) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Unable to verify Admin authorization.';
        setIsAdmin(false);
        setAuthError(msg);
      }
      return false;
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      isSupabaseEnabled,
      isLoading,
      session,
      user,
      isAdmin,
      authError,
      signIn,
      signOut,
      refreshAdminStatus,
    }),
    [
      isLoading,
      session,
      user,
      isAdmin,
      authError,
      signIn,
      signOut,
      refreshAdminStatus,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
