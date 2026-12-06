import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  encodeSessionToken,
  getCurrentUser,
} from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/env';
import { getAuctionStore } from '@/lib/store';
import type { UserSession } from '@/lib/types';

export async function GET() {
  const user = await getCurrentUser();
  const store = getAuctionStore();
  const activeRoom = user ? await store.getActiveRoomForUser(user.id) : null;
  return NextResponse.json({
    user,
    activeRoom,
    storageMode: isSupabaseConfigured() ? 'supabase' : 'local',
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: 'signin' | 'register' | 'demo' | 'guest' | 'logout';
      email?: string;
      password?: string;
      displayName?: string;
    };

    if (body.action === 'logout') {
      const res = NextResponse.json({ ok: true, user: null });
      res.cookies.delete(SESSION_COOKIE_NAME);
      return res;
    }

    if (isSupabaseConfigured()) {
      if (body.action === 'guest') {
        const guestId = crypto.randomUUID();
        const guestUser: UserSession = {
          id: guestId,
          email: `guest-${guestId.slice(0, 8)}@iplarena.app`,
          displayName: (body.displayName || 'Guest Manager').trim().slice(0, 40) || 'Guest Manager',
          role: 'user',
          authMode: 'local',
        };
        const token = encodeSessionToken(guestUser);
        const res = NextResponse.json({ ok: true, user: guestUser });
        res.cookies.set(SESSION_COOKIE_NAME, token, {
          httpOnly: true,
          sameSite: 'lax',
          path: '/',
          maxAge: 60 * 60 * 24 * 7,
        });
        return res;
      }
      return NextResponse.json(
        { error: 'Use Supabase browser auth client when Supabase mode is active' },
        { status: 400 }
      );
    }

    const store = getAuctionStore();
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
