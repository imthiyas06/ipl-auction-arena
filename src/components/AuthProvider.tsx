'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createSupabaseBrowserClient,
  getBrowserSupabaseConfig,
  type SupabasePublicConfig,
} from '@/lib/supabase/client';
import type { ActiveRoomSummary, UserSession } from '@/lib/types';

export type StorageMode = 'local' | 'supabase' | 'unconfigured';

interface AuthContextValue {
  user: UserSession | null;
  activeRoom: ActiveRoomSummary | null;
  storageMode: StorageMode | null;
  supabaseConfig: SupabasePublicConfig | null;
  configError: string | null;
  loading: boolean;
  refreshSession: () => Promise<void>;
  leaveActiveRoom: (code: string) => Promise<void>;
  signInLocal: (params: {
    action: 'signin' | 'register' | 'demo' | 'guest';
    email: string;
    password?: string;
    displayName?: string;
  }) => Promise<UserSession>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface SessionPayload {
  user: UserSession | null;
  activeRoom: ActiveRoomSummary | null;
  storageMode: StorageMode;
  supabaseConfig?: SupabasePublicConfig | null;
  configError?: string | null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const initialPublicConfig = getBrowserSupabaseConfig();
  const [user, setUser] = useState<UserSession | null>(null);
  const [activeRoom, setActiveRoom] = useState<ActiveRoomSummary | null>(null);
  const [storageMode, setStorageMode] = useState<StorageMode | null>(
    initialPublicConfig ? 'supabase' : null
  );
  const [supabaseConfig, setSupabaseConfig] = useState<SupabasePublicConfig | null>(
    initialPublicConfig
  );
  const [configError, setConfigError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchSessionPayload = useCallback(async (): Promise<SessionPayload> => {
    const res = await fetch('/api/auth/session', { cache: 'no-store' });
    const data = (await res.json()) as SessionPayload;
    if (!res.ok) {
      throw new Error(data.configError || 'Failed to read session');
    }
    return data;
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const data = await fetchSessionPayload();
      setUser(data.user);
      setActiveRoom(data.activeRoom || null);
      setStorageMode(data.storageMode);
      if (data.supabaseConfig !== undefined) {
        setSupabaseConfig(data.supabaseConfig);
      }
      setConfigError(data.configError || null);
    } catch (err) {
      setUser(null);
      setActiveRoom(null);
      setConfigError(err instanceof Error ? err.message : 'Session error');
    } finally {
      setLoading(false);
    }
  }, [fetchSessionPayload]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchSessionPayload();
        if (!cancelled) {
          setUser(data.user);
          setActiveRoom(data.activeRoom || null);
          setStorageMode(data.storageMode);
          if (data.supabaseConfig !== undefined) {
            setSupabaseConfig(data.supabaseConfig);
          }
          setConfigError(data.configError || null);
        }
      } catch (err) {
        if (!cancelled) {
          setUser(null);
          setActiveRoom(null);
          setConfigError(err instanceof Error ? err.message : 'Session check failed');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchSessionPayload]);

  const leaveActiveRoom = useCallback(
    async (code: string) => {
      const res = await fetch(`/api/rooms/${code}/leave`, { method: 'POST' });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not leave room');
      await refreshSession();
    },
    [refreshSession]
  );

  const signInLocal = useCallback(
    async (params: {
      action: 'signin' | 'register' | 'demo' | 'guest';
      email: string;
      password?: string;
      displayName?: string;
    }) => {
      let resolvedMode = storageMode;
      let resolvedPublicConfig = supabaseConfig;

      // Never submit authentication before knowing the server storage mode
      if (!resolvedMode) {
        const sessionData = await fetchSessionPayload();
        resolvedMode = sessionData.storageMode;
        resolvedPublicConfig = sessionData.supabaseConfig ?? resolvedPublicConfig;
        setStorageMode(resolvedMode);
        if (sessionData.supabaseConfig !== undefined) {
          setSupabaseConfig(sessionData.supabaseConfig);
        }
        setConfigError(sessionData.configError || null);
      }

      if (resolvedMode === 'unconfigured') {
        throw new Error(
          configError ||
            'Supabase configuration is missing in production. Add Supabase environment variables in Vercel and redeploy.'
        );
      }

      if (resolvedMode === 'supabase') {
        const supabase = createSupabaseBrowserClient(resolvedPublicConfig);

        if (params.action === 'guest') {
          if (supabase) {
            const { error } = await supabase.auth.signInAnonymously({
              options: { data: { display_name: params.displayName || 'Guest Manager' } },
            });
            if (!error) {
              await refreshSession();
              const check = await fetchSessionPayload();
              if (check.user) return check.user;
            }
          }
          // Fallback to server-signed guest session cookie (stored in Supabase public.users)
          const guestRes = await fetch('/api/auth/session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'guest',
              displayName: params.displayName || 'Guest Manager',
            }),
          });
          const guestData = (await guestRes.json()) as { user?: UserSession; error?: string };
          if (!guestRes.ok || !guestData.user) {
            throw new Error(guestData.error || 'Guest authentication failed');
          }
          setUser(guestData.user);
          await refreshSession();
          return guestData.user;
        }

        if (supabase) {
          if (params.action === 'register') {
            const { data, error } = await supabase.auth.signUp({
              email: params.email.trim(),
              password: params.password || '',
              options: {
                data: { display_name: params.displayName?.trim() || params.email.split('@')[0] },
              },
            });
            if (error) throw new Error(error.message);
            if (data.user && !data.session) {
              throw new Error(
                'Account created! Check your email to confirm your address (or disable Confirm Email in Supabase Auth settings), then sign in.'
              );
            }
          } else {
            const { error } = await supabase.auth.signInWithPassword({
              email: params.email.trim(),
              password: params.password || '',
            });
            if (error) throw new Error(error.message);
          }

          await refreshSession();
          const check = await fetchSessionPayload();
          if (!check.user) {
            throw new Error('Could not establish Supabase session. Please try signing in again.');
          }
          return check.user;
        }

        // Server-mediated Supabase Auth if browser client did not receive NEXT_PUBLIC_* vars
        const serverAuthRes = await fetch('/api/auth/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const serverAuthData = (await serverAuthRes.json()) as {
          user?: UserSession;
          error?: string;
        };
        if (!serverAuthRes.ok || !serverAuthData.user) {
          throw new Error(serverAuthData.error || 'Supabase authentication failed');
        }
        setUser(serverAuthData.user);
        await refreshSession();
        return serverAuthData.user;
      }

      // Explicit local SQLite development mode only
      const payload =
        params.action === 'guest'
          ? {
              action: 'demo' as const,
              email: `guest-${Date.now()}@iplarena.dev`,
              displayName: params.displayName || 'Guest Manager',
            }
          : params;

      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { user?: UserSession; error?: string };
      if (!res.ok || !data.user) {
        throw new Error(data.error || 'Authentication failed');
      }
      setUser(data.user);
      await refreshSession();
      return data.user;
    },
    [configError, fetchSessionPayload, refreshSession, storageMode, supabaseConfig]
  );

  const signOut = useCallback(async () => {
    if (storageMode === 'supabase') {
      const supabase = createSupabaseBrowserClient(supabaseConfig);
      await supabase?.auth.signOut().catch(() => {});
    }
    await fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' }),
    }).catch(() => {});
    setUser(null);
    setActiveRoom(null);
  }, [storageMode, supabaseConfig]);

  return (
    <AuthContext.Provider
      value={{
        user,
        activeRoom,
        storageMode,
        supabaseConfig,
        configError,
        loading,
        refreshSession,
        leaveActiveRoom,
        signInLocal,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
