import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { publishRoomUpdate } from '@/lib/realtime-bus';
import { getAuctionStore } from '@/lib/store';
import type { HostActionType } from '@/lib/store/interface';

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
      action: HostActionType;
      playerId?: string;
      queueId?: string;
    };

    const store = await getAuctionStore();
    const snapshot = await store.hostAction({
      code,
      actor: user,
      action: body.action,
      playerId: body.playerId,
      queueId: body.queueId,
    });

    publishRoomUpdate(code, `host_${body.action}`);
    return NextResponse.json({ snapshot });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Host action failed' },
      { status: 400 }
    );
  }
}
