import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getAuctionStore } from '@/lib/store';

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const user = await getCurrentUser();
    const store = await getAuctionStore();
    const snapshot = await store.getRoomSnapshot(code, user);
    if (!snapshot) {
      return NextResponse.json({ error: 'Auction room not found' }, { status: 404 });
    }
    return NextResponse.json({ snapshot });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch room' },
      { status: 500 }
    );
  }
}
