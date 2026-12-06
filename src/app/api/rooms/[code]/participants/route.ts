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
      participantId: string;
      action: 'approve' | 'reject' | 'toggle_ready' | 'assign_team' | 'remove_participant';
      teamId?: string | null;
    };

    const store = await getAuctionStore();
    const snapshot = await store.manageParticipant({
      code,
      actor: user,
      participantId: body.participantId,
      action: body.action,
      teamId: body.teamId,
    });

    publishRoomUpdate(code, 'participant_updated');
    return NextResponse.json({ snapshot });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update participant' },
      { status: 400 }
    );
  }
}
