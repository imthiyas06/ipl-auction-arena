import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { publishRoomUpdate } from '@/lib/realtime-bus';
import { getAuctionStore } from '@/lib/store';
import type { ParticipantRole } from '@/lib/types';

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Please sign in before joining an auction room' }, { status: 401 });
    }

    const { code } = await context.params;
    const body = (await request.json()) as {
      role?: ParticipantRole;
      password?: string;
      teamId?: string;
      customTeamName?: string;
      customTeamShortName?: string;
      customTeamColor?: string;
    };

    const store = await getAuctionStore();
    const snapshot = await store.joinRoom({
      code,
      user,
      role: body.role || 'owner',
      password: body.password,
      teamId: body.teamId,
      customTeamName: body.customTeamName,
      customTeamShortName: body.customTeamShortName,
      customTeamColor: body.customTeamColor,
    });

    publishRoomUpdate(code, 'participant_joined');
    return NextResponse.json({ snapshot });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to join room' },
      { status: 400 }
    );
  }
}
