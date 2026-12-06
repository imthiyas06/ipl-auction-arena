import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import {
  SESSION_COOKIE_NAME,
  encodeSessionToken,
  getCurrentUser,
} from '@/lib/auth';
import {
  getMissingSupabaseEnvVars,
  getPublicSupabaseConfig,
  getStorageMode,
  getSupabasePublishableKey,
  getSupabaseUrl,
} from '@/lib/env';
import { getAuctionStore } from '@/lib/store';
import type { UserSession } from '@/lib/types';

function isHttpsRequest(request: Request): boolean {
  const xfProto = request.headers.get('x-forwarded-proto');
  if (xfProto) return xfProto.split(',')[0].trim() === 'https';
  return request.url.startsWith('https://');
}

export async function GET() {
  const storageMode = getStorageMode();
  const supabaseConfig = storageMode === 'supabase' ? getPublicSupabaseConfig() : null;

  if (storageMode === 'unconfigured') {
    const missing = getMissingSupabaseEnvVars();
    return NextResponse.json({
      user: null,
      activeRoom: null,
      storageMode: 'unconfigured',
      supabaseConfig: null,
      configError: `Supabase environment variables missing: ${missing.join(', ')}`,
    });
  }

  try {
    const user = await getCurrentUser();
    const store = await getAuctionStore();
    if (user) {
      await store.syncUser(user);
    }
    const activeRoom = user ? await store.getActiveRoomForUser(user.id) : null;

    return NextResponse.json({
      user,
      activeRoom,
      storageMode,
      supabaseConfig,
      configError: null,
    });
  } catch (err) {
    return NextResponse.json({
      user: null,
      activeRoom: null,
      storageMode,
      supabaseConfig,
      configError: err instanceof Error ? err.message : 'Failed to inspect authentication session',
    });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: 'signin' | 'register' | 'demo' | 'guest' | 'logout';
      email?: string;
      password?: string;
      displayName?: string;
    };

    const secureCookie = isHttpsRequest(request);
    const storageMode = getStorageMode();

    if (body.action === 'logout') {
      if (storageMode === 'supabase') {
        const cookieStore = await cookies();
        const cookiesToSet: Array<{ name: string; value: string; options: Record<string, unknown> }> = [];
        const supabase = createServerClient(getSupabaseUrl(), getSupabasePublishableKey(), {
          cookies: {
            getAll() {
              return cookieStore.getAll();
            },
            setAll(list) {
              cookiesToSet.push(...(list as typeof cookiesToSet));
            },
          },
        });
        await supabase.auth.signOut().catch(() => {});
        const res = NextResponse.json({ ok: true, user: null });
        res.cookies.delete(SESSION_COOKIE_NAME);
        for (const c of cookiesToSet) {
          res.cookies.set(c.name, c.value, c.options as Parameters<typeof res.cookies.set>[2]);
        }
        return res;
      }

      const res = NextResponse.json({ ok: true, user: null });
      res.cookies.delete(SESSION_COOKIE_NAME);
      return res;
    }

    if (storageMode === 'unconfigured') {
      const missing = getMissingSupabaseEnvVars();
      return NextResponse.json(
        {
          error: `Production database is not configured. Set Supabase environment variables (${missing.join(
            ', '
          )}) in Vercel and redeploy.`,
        },
        { status: 503 }
      );
    }

    if (storageMode === 'supabase') {
      const store = await getAuctionStore();

      if (body.action === 'demo') {
        return NextResponse.json(
          { error: 'Demo accounts are disabled in Supabase production mode.' },
          { status: 400 }
        );
      }

      if (body.action === 'guest') {
        const guestId = crypto.randomUUID();
        const guestUser: UserSession = {
          id: guestId,
          email: `guest-${guestId.slice(0, 8)}@iplarena.app`,
          displayName: (body.displayName || 'Guest Manager').trim().slice(0, 40) || 'Guest Manager',
          role: 'user',
          authMode: 'local',
        };
        await store.syncUser(guestUser);
        const token = encodeSessionToken(guestUser);
        const res = NextResponse.json({ ok: true, user: guestUser });
        res.cookies.set(SESSION_COOKIE_NAME, token, {
          httpOnly: true,
          sameSite: 'lax',
          secure: secureCookie,
          path: '/',
          maxAge: 60 * 60 * 24 * 7,
        });
        return res;
      }

      // Support server-mediated Supabase Auth sign-in / registration as well as browser SDK
      const cleanEmail = (body.email || '').trim().toLowerCase();
      const password = body.password || '';
      if (!cleanEmail || !password) {
        return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
      }

      const cookieStore = await cookies();
      const cookiesToSet: Array<{ name: string; value: string; options: Record<string, unknown> }> = [];
      const supabase = createServerClient(getSupabaseUrl(), getSupabasePublishableKey(), {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(list) {
            cookiesToSet.push(...(list as typeof cookiesToSet));
          },
        },
      });

      const authRes =
        body.action === 'register'
          ? await supabase.auth.signUp({
              email: cleanEmail,
              password,
              options: {
                data: {
                  display_name: (body.displayName || '').trim() || cleanEmail.split('@')[0],
                },
              },
            })
          : await supabase.auth.signInWithPassword({ email: cleanEmail, password });

      if (authRes.error) {
        return NextResponse.json({ error: authRes.error.message }, { status: 400 });
      }

      const authUser = authRes.data.user;
      if (!authUser) {
        return NextResponse.json({ error: 'Authentication failed' }, { status: 400 });
      }

      const userSession: UserSession = {
        id: authUser.id,
        email: authUser.email || cleanEmail,
        displayName:
          (authUser.user_metadata?.display_name as string) ||
          (body.displayName || '').trim() ||
          cleanEmail.split('@')[0],
        role: 'user',
        authMode: 'supabase',
      };
      await store.syncUser(userSession);

      if (body.action === 'register' && !authRes.data.session) {
        return NextResponse.json(
          {
            error:
              'Account created in Supabase. Check your email to confirm your address (or disable Confirm Email in Supabase Auth settings), then sign in.',
          },
          { status: 400 }
        );
      }

      const res = NextResponse.json({ ok: true, user: userSession });
      res.cookies.delete(SESSION_COOKIE_NAME);
      for (const c of cookiesToSet) {
        res.cookies.set(c.name, c.value, c.options as Parameters<typeof res.cookies.set>[2]);
      }
      return res;
    }

    // Explicit local development / test SQLite mode only
    const store = await getAuctionStore();
    const isGuest = body.action === 'guest';
    const localMode: 'signin' | 'register' | 'demo' =
      body.action === 'register'
        ? 'register'
        : body.action === 'demo' || isGuest
        ? 'demo'
        : 'signin';
    const user = await store.signInOrRegisterLocal({
      email: isGuest
        ? body.email || `guest-${crypto.randomUUID().slice(0, 8)}@iplarena.app`
        : body.email || '',
      password: body.password,
      displayName: body.displayName || (isGuest ? 'Guest Manager' : undefined),
      mode: localMode,
    });

    const token = encodeSessionToken(user);
    const res = NextResponse.json({ ok: true, user });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: secureCookie,
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Authentication failed' },
      { status: 400 }
    );
  }
}
