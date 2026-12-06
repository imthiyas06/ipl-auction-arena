'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import type { ActiveRoomSummary, UserSession } from '@/lib/types';

interface AuthContextValue {
  user: UserSession | null;
  activeRoom: ActiveRoomSummary | null;
  storageMode: 'local' | 'supabase';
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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSession | null>(null);
  const [activeRoom, setActiveRoom] = useState<ActiveRoomSummary | null>(null);
  const [storageMode, setStorageMode] = useState<'local' | 'supabase'>('local');
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/session', { cache: 'no-store' });
      const data = (await res.json()) as {
        user: UserSession | null;
        activeRoom: ActiveRoomSummary | null;
        storageMode: 'local' | 'supabase';
      };
      setUser(data.user);
      setActiveRoom(data.activeRoom || null);
      setStorageMode(data.storageMode);
    } catch {
      setUser(null);
      setActiveRoom(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/auth/session', { cache: 'no-store' });
        const data = (await res.json()) as {
          user: UserSession | null;
          activeRoom: ActiveRoomSummary | null;
          storageMode: 'local' | 'supabase';
        };
        if (!cancelled) {
          setUser(data.user);
          setActiveRoom(data.activeRoom || null);
          setStorageMode(data.storageMode);
        }
      } catch {
        if (!cancelled) {
          setUser(null);
          setActiveRoom(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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
      if (storageMode === 'supabase') {
        const supabase = createSupabaseBrowserClient();
        if (!supabase) throw new Error('Supabase client unavailable');
        if (params.action === 'guest') {
          const { error } = await supabase.auth.signInAnonymously({
            options: { data: { display_name: params.displayName || 'Guest Manager' } },
          });
          if (error) {
            // Fall back to server-signed guest session cookie so friends on phones can join
            // immediately even if Supabase Anonymous Sign-Ins is disabled.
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
              throw new Error(guestData.error || error.message);
            }
            setUser(guestData.user);
            await refreshSession();
            return guestData.user;
          }
        } else if (params.action === 'register') {
          const { error } = await supabase.auth.signUp({
            email: params.email,
            password: params.password || 'auction2027',
            options: { data: { display_name: params.displayName || params.email.split('@')[0] } },
          });
          if (error) throw new Error(error.message);
        } else {
          const { error } = await supabase.auth.signInWithPassword({
            email: params.email,
            password: params.password || 'auction2027',
          });
          if (error) throw new Error(error.message);
        }
        await refreshSession();
        const res = await fetch('/api/auth/session', { cache: 'no-store' });
        const d = (await res.json()) as { user: UserSession | null };
        if (!d.user) throw new Error('Check your email to confirm sign up, or try signing in');
        return d.user;
      }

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
    [refreshSession, storageMode]
  );

  const signOut = useCallback(async () => {
    if (storageMode === 'supabase') {
      const supabase = createSupabaseBrowserClient();
      await supabase?.auth.signOut();
    } else {
      await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      });
    }
    setUser(null);
    setActiveRoom(null);
  }, [storageMode]);

  return (
    <AuthContext.Provider
      value={{
        user,
        activeRoom,
        storageMode,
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
