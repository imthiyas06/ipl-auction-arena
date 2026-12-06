import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { publishRoomUpdate } from '@/lib/realtime-bus';
import { getAuctionStore } from '@/lib/store';

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const { code } = await context.params;
    const body = (await request.json()) as {
      teamId: string;
      amountLakhs?: number;
    };

    if (!body.teamId) {
      return NextResponse.json({ error: 'Team ID is required' }, { status: 400 });
    }

    const store = await getAuctionStore();
    const result = await store.placeBid({
      code,
      actor: user,
      teamId: body.teamId,
      amountLakhs: body.amountLakhs,
    });

    publishRoomUpdate(code, 'bid_placed');
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Bid rejected' },
      { status: 400 }
    );
  }
}
