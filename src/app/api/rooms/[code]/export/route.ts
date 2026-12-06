import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { buildAuctionResultsCsv, buildTeamSquadCsv } from '@/lib/csv';
import { getAuctionStore } from '@/lib/store';

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'results';
    const teamId = searchParams.get('teamId');

    const user = await getCurrentUser();
    const store = await getAuctionStore();
    const snapshot = await store.getRoomSnapshot(code, user);
    if (!snapshot) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    if (type === 'squad' && teamId) {
      const team = snapshot.teams.find((t) => t.id === teamId);
      if (!team) {
        return NextResponse.json({ error: 'Team not found' }, { status: 404 });
      }
      const squad = snapshot.squads.filter((s) => s.teamId === teamId);
      const csv = buildTeamSquadCsv(team, squad);
      return new Response(csv, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${snapshot.room.code}-${team.shortName}-squad.csv"`,
        },
      });
    }

    const csv = buildAuctionResultsCsv(snapshot.purchases);
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${snapshot.room.code}-auction-results.csv"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Export failed' },
      { status: 500 }
    );
  }
}
