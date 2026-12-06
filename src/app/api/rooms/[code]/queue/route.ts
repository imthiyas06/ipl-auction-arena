import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { publishRoomUpdate } from '@/lib/realtime-bus';
import { getAuctionStore } from '@/lib/store';
import type { QueueCategoryKey } from '@/lib/types';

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
      action: 'add_players' | 'remove_player' | 'reorder' | 'reorder_categories' | 'move_to_set' | 'reset_unsold';
      playerIds?: string[];
      queueId?: string;
      direction?: 'up' | 'down';
      categoryOrder?: QueueCategoryKey[];
      setNumber?: number;
      setCode?: string;
    };

    const store = await getAuctionStore();
    const snapshot = await store.manageQueue({
      code,
      actor: user,
      action: body.action,
      playerIds: body.playerIds,
      queueId: body.queueId,
      direction: body.direction,
      categoryOrder: body.categoryOrder,
      setNumber: body.setNumber,
      setCode: body.setCode,
    });

    publishRoomUpdate(code, 'queue_updated');
    return NextResponse.json({ snapshot });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update queue' },
      { status: 400 }
    );
  }
}
