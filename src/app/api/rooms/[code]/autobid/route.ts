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
    const snapshot = await store.triggerAutoBidIfEligible(code);
    if (snapshot) {
      publishRoomUpdate(code, 'auto_bid_placed');
      return NextResponse.json({ triggered: true, snapshot });
    }
    return NextResponse.json({ triggered: false });
  } catch {
    return NextResponse.json({ triggered: false });
  }
}
