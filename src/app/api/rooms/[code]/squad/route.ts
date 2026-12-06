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
      squadIds: string[];
    };

    const store = await getAuctionStore();
    const snapshot = await store.updatePlayingXi({
      code,
      actor: user,
      teamId: body.teamId,
      squadIds: body.squadIds || [],
    });

    publishRoomUpdate(code, 'squad_updated');
    return NextResponse.json({ snapshot });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update Playing XI' },
      { status: 400 }
    );
  }
}
