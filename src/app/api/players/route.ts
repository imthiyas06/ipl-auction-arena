import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { parsePlayersImportPayload } from '@/lib/csv';
import { getAuctionStore } from '@/lib/store';
import type { CustomPlayerInput } from '@/lib/store/interface';
import type { PlayerCategory, PlayerRole } from '@/lib/types';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const store = await getAuctionStore();
    const result = await store.listPlayers({
      roomId: searchParams.get('roomId') || undefined,
      search: searchParams.get('search') || undefined,
      nationality: (searchParams.get('nationality') as 'all' | 'indian' | 'overseas') || 'all',
      role: (searchParams.get('role') as PlayerRole | 'all') || 'all',
      category: (searchParams.get('category') as PlayerCategory | 'all') || 'all',
      capped: (searchParams.get('capped') as 'all' | 'capped' | 'uncapped') || 'all',
      setCode: searchParams.get('setCode') || 'all',
      limit: Number(searchParams.get('limit') || 100),
      offset: Number(searchParams.get('offset') || 0),
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to list players' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const body = (await request.json()) as {
      mode?: 'single' | 'import';
      roomCode?: string | null;
      player?: CustomPlayerInput;
      format?: 'csv' | 'json';
      rawData?: string;
    };

    const store = await getAuctionStore();
    if (body.mode === 'import' && body.rawData) {
      const parsed = parsePlayersImportPayload(body.rawData, body.format || 'csv');
      if (parsed.length === 0) {
        return NextResponse.json({ error: 'No valid player rows found in import' }, { status: 400 });
      }
      const res = await store.importPlayers(body.roomCode || null, user.id, parsed);
      return NextResponse.json(res, { status: 201 });
    }

    if (!body.player?.fullName) {
      return NextResponse.json({ error: 'Player full name is required' }, { status: 400 });
    }
    const created = await store.addCustomPlayer(body.roomCode || null, user.id, body.player);
    return NextResponse.json({ player: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to add player' },
      { status: 400 }
    );
  }
}
