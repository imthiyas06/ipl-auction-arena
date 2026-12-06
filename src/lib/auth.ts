import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import {
  getAuthSessionSecret,
  getStorageMode,
  getSupabasePublishableKey,
  getSupabaseUrl,
  isSupabaseConfigured,
} from './env';
import type { UserSession } from './types';

export const SESSION_COOKIE_NAME = 'ipl_arena_session';

function signPayload(data: string): string {
  const secret = getAuthSessionSecret();
  return crypto.createHmac('sha256', secret).update(data).digest('base64url');
}

export function encodeSessionToken(user: UserSession): string {
  const payload = Buffer.from(JSON.stringify(user), 'utf8').toString('base64url');
  const sig = signPayload(payload);
  return `${payload}.${sig}`;
}

export function decodeSessionToken(token: string | undefined | null): UserSession | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = signPayload(payload);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as UserSession;
    if (!decoded?.id || !decoded?.email) return null;
    return decoded;
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<UserSession | null> {
  if (getStorageMode() === 'unconfigured') {
    return null;
  }

  if (isSupabaseConfigured()) {
    const supabaseUrl = getSupabaseUrl();
    const supabaseKey = getSupabasePublishableKey();
    if (supabaseUrl && supabaseKey) {
      try {
        const cookieStore = await cookies();
        const supabase = createServerClient(supabaseUrl, supabaseKey, {
          cookies: {
            getAll() {
              return cookieStore.getAll();
            },
            setAll(cookiesToSet) {
              try {
                cookiesToSet.forEach(({ name, value, options }) =>
                  cookieStore.set(name, value, options)
                );
              } catch {
                // Server Component read-only context
              }
            },
          },
        });
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          return {
            id: user.id,
            email: user.email || `${user.id}@iplarena.app`,
            displayName:
              (user.user_metadata?.display_name as string) ||
              user.email?.split('@')[0] ||
              'Player',
            role: 'user',
            authMode: 'supabase',
          };
        }
      } catch {
        // Fall through to signed guest session cookie if present
      }
    }
  }

  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return decodeSessionToken(raw);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 32);
  const hashBuf = Buffer.from(hash, 'hex');
  if (derived.length !== hashBuf.length) return false;
  return crypto.timingSafeEqual(derived, hashBuf);
}
