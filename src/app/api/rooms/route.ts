import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getAuctionStore } from '@/lib/store';
import type { CreateRoomInput } from '@/lib/types';

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Please sign in before creating an auction room' }, { status: 401 });
    }

    const body = (await request.json()) as CreateRoomInput;
    if (!body.name?.trim()) {
      return NextResponse.json({ error: 'Auction name is required' }, { status: 400 });
    }

    const store = await getAuctionStore();
    const snapshot = await store.createRoom(user, body);
    return NextResponse.json({ snapshot }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create room' },
      { status: 400 }
    );
  }
}
