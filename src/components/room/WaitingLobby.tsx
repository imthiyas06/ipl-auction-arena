'use client';

import { useState } from 'react';
import {
  Play,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { TeamLogo } from '@/components/TeamLogo';
import { getCountryFlag } from '@/lib/auction-rules';
import type { Player, RoomSnapshot } from '@/lib/types';
import { CategoryQueuePanel } from './CategoryQueuePanel';
import { InviteQrCard } from './InviteQrCard';

interface WaitingLobbyProps {
  snapshot: RoomSnapshot;
  isHost: boolean;
  onRefresh: () => Promise<void>;
  onHostAction: (action: string, extra?: Record<string, unknown>) => Promise<void>;
}

export function WaitingLobby({
  snapshot,
  isHost,
  onRefresh,
  onHostAction,
}: WaitingLobbyProps) {
  const { room, participants, teams, queue, viewer } = snapshot;
  const [poolSearch, setPoolSearch] = useState('');
  const [catalogResults, setCatalogResults] = useState<Player[]>([]);
  const [searchingCatalog, setSearchingCatalog] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const queuedIds = new Set(queue.map((q) => q.playerId));

  async function manageParticipant(
    participantId: string,
    action: 'approve' | 'reject' | 'toggle_ready' | 'assign_team' | 'remove_participant',
    teamId?: string | null
  ) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${room.code}/participants`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participantId, action, teamId }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Action failed');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  async function addPlayerToQueue(playerId: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${room.code}/queue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'add_players', playerIds: [playerId] }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not add player');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add player');
    } finally {
      setBusy(false);
    }
  }

  async function searchCatalog() {
    setSearchingCatalog(true);
    try {
      const qs = new URLSearchParams({ search: poolSearch, limit: '30', roomId: room.id });
      const res = await fetch(`/api/players?${qs.toString()}`);
      const data = (await res.json()) as { players: Player[] };
      setCatalogResults(data.players || []);
    } finally {
      setSearchingCatalog(false);
    }
  }

  const myParticipant = viewer.participant;

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Room Summary & Action Controls */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-amber-500/30 bg-gradient-to-r from-[#0E1629] via-[#121D35] to-[#0E1629] p-5 lg:flex-row lg:items-center">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-amber-400">
            Waiting Room • {room.auctionType === 'ipl_2027' ? 'IPL 2027 Franchise Mode' : 'Custom Fantasy Mode'}
          </span>
          <h2 className="mt-1 font-[family-name:var(--font-space)] text-2xl font-extrabold text-white">
            {room.name}
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Max {room.maxTeams} Teams • Timer {room.timerDurationSec}s • Queue {queue.length} Players • Rules{' '}
            {room.enforceRules ? 'Enforced' : 'Relaxed'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {myParticipant && myParticipant.role === 'owner' && (
            <button
              disabled={busy}
              onClick={() => manageParticipant(myParticipant.id, 'toggle_ready')}
              className={`rounded-xl px-5 py-2.5 text-sm font-extrabold transition ${
                myParticipant.isReady
                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  : 'border-2 border-amber-400 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
              }`}
            >
              {myParticipant.isReady ? '✓ Ready for Auction' : 'Click to Mark Ready'}
            </button>
          )}

          {isHost && (
            <button
              disabled={busy || queue.length === 0}
              onClick={() => onHostAction('start_auction')}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-emerald-500 px-6 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 hover:brightness-110 disabled:opacity-50"
            >
              <Play className="h-4 w-4 fill-current" /> Start Live Auction
            </button>
          )}
        </div>
      </div>

      {/* QR Code & Multi-Device Share Link */}
      <InviteQrCard roomCode={room.code} />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Participants & Teams with Host Remove Controls */}
        <div className="rounded-2xl border border-slate-800 bg-[#0D1424] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-[family-name:var(--font-space)] text-lg font-bold text-white">
              Joined Participants & Teams ({participants.length})
            </h3>
            <span className="text-xs text-slate-400">
              {teams.filter((t) => t.ownerUserId).length}/{room.maxTeams} Teams Claimed
            </span>
          </div>

          <div className="max-h-[480px] space-y-2.5 overflow-y-auto pr-1">
            {participants.map((p) => {
              const pTeam = teams.find((t) => t.id === p.teamId);
              return (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-slate-950/70 p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {pTeam ? (
                      <TeamLogo shortName={pTeam.shortName} primaryColor={pTeam.primaryColor} size="sm" />
                    ) : (
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-xs font-bold text-slate-300">
                        {p.role === 'host' ? 'H' : 'S'}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">{p.displayName}</p>
                      <p className="text-[11px] text-slate-400">
                        {p.role.toUpperCase()} {pTeam ? `• ${pTeam.name}` : ''} •{' '}
                        <span
                          className={
                            p.status === 'approved'
                              ? 'text-emerald-400'
                              : p.status === 'pending'
                              ? 'text-amber-300'
                              : 'text-red-400'
                          }
                        >
                          {p.status}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {p.role === 'owner' && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          p.isReady
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {p.isReady ? 'READY' : 'WAITING'}
                      </span>
                    )}

                    {isHost && p.role !== 'host' && (
                      <>
                        {p.status === 'pending' && (
                          <>
                            <button
                              onClick={() => manageParticipant(p.id, 'approve')}
                              className="rounded-lg bg-emerald-500/20 p-1.5 text-emerald-300 hover:bg-emerald-500/30"
                              title="Approve"
                            >
                              <UserCheck className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => manageParticipant(p.id, 'reject')}
                              className="rounded-lg bg-red-500/20 p-1.5 text-red-300 hover:bg-red-500/30"
                              title="Reject"
                            >
                              <UserX className="h-4 w-4" />
                            </button>
                          </>
                        )}
                        {p.role === 'owner' && (
                          <select
                            value={p.teamId || ''}
                            onChange={(e) =>
                              manageParticipant(p.id, 'assign_team', e.target.value || null)
                            }
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200"
                          >
                            <option value="">Unassigned</option>
                            {teams.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.shortName} — {t.name}
                              </option>
                            ))}
                          </select>
                        )}
                        <button
                          disabled={busy}
                          onClick={() => manageParticipant(p.id, 'remove_participant')}
                          className="flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2 py-1 text-[11px] font-semibold text-red-300 hover:bg-red-500/20"
                          title="Remove owner / team from room"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Category Drag-and-Drop Queue Organizer */}
        <div className="rounded-2xl border border-slate-800 bg-[#0D1424] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-[family-name:var(--font-space)] text-lg font-bold text-white">
              Player Queue & Category Order
            </h3>
            <span className="text-xs text-slate-400">Drag category boxes to reorder</span>
          </div>

          {isHost && (
            <div className="space-y-2">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    value={poolSearch}
                    onChange={(e) => setPoolSearch(e.target.value)}
                    placeholder="Search catalog to add players..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-3 py-1.5 text-xs text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={searchCatalog}
                  className="rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
                >
                  {searchingCatalog ? '...' : 'Search'}
                </button>
              </div>

              {catalogResults.length > 0 && (
                <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 p-2">
                  {catalogResults.map((cp) => {
                    const inQueue = queuedIds.has(cp.id);
                    return (
                      <div
                        key={cp.id}
                        className="flex items-center justify-between rounded-lg px-2 py-1 text-xs hover:bg-slate-900"
                      >
                        <span className="truncate text-slate-200">
                          {getCountryFlag(cp.country)} {cp.fullName}{' '}
                          <span className="text-slate-500">({cp.isLegend ? 'Legend' : cp.role})</span>
                        </span>
                        <button
                          disabled={inQueue || busy}
                          onClick={() => addPlayerToQueue(cp.id)}
                          className="ml-2 flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 disabled:opacity-40"
                        >
                          <Plus className="h-3 w-3" /> {inQueue ? 'Queued' : 'Add'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <CategoryQueuePanel
            roomCode={room.code}
            queue={queue}
            isHost={isHost}
            isLiveMode={false}
            onRefresh={onRefresh}
          />
        </div>
      </div>
    </div>
  );
}
