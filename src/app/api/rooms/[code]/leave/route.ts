import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { publishRoomUpdate } from '@/lib/realtime-bus';
import { getAuctionStore } from '@/lib/store';

export async function POST(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const { code } = await context.params;
    const store = await getAuctionStore();
    const res = await store.leaveRoom(code, user);
    publishRoomUpdate(code, res.closedRoom ? 'room_closed' : 'participant_left');
    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to leave room' },
      { status: 400 }
    );
  }
}
