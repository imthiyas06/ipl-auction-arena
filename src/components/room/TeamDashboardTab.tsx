'use client';

import { useState } from 'react';
import { CheckSquare, Download, Printer, Save, Users } from 'lucide-react';
import { TeamLogo } from '@/components/TeamLogo';
import { formatCurrencyLakhs, getCountryFlag, getRoleBadgeColors } from '@/lib/auction-rules';
import type { PlayerRole, RoomSnapshot } from '@/lib/types';

interface TeamDashboardTabProps {
  snapshot: RoomSnapshot;
  onRefresh: () => Promise<void>;
}

const ROLE_GROUPS: PlayerRole[] = ['Batter', 'Wicketkeeper Batter', 'All-Rounder', 'Bowler'];

export function TeamDashboardTab({ snapshot, onRefresh }: TeamDashboardTabProps) {
  const { room, teams, squads, viewer } = snapshot;
  const defaultTeamId = viewer.myTeam?.id || teams[0]?.id || '';
  const [selectedTeamId, setSelectedTeamId] = useState(defaultTeamId);
  const [xiMode, setXiMode] = useState(false);
  const [savingXi, setSavingXi] = useState(false);
  const [xiMsg, setXiMsg] = useState<string | null>(null);

  const activeTeam = teams.find((t) => t.id === selectedTeamId) || teams[0];
  const isOwnerOfActive = Boolean(activeTeam && activeTeam.ownerUserId === viewer.user?.id);

  const teamSquad = squads.filter((s) => s.teamId === activeTeam?.id);
  const [draftXiIds, setDraftXiIds] = useState<string[]>(() =>
    teamSquad.filter((s) => s.isPlayingXi).map((s) => s.id)
  );

  function startEditXi() {
    setDraftXiIds(teamSquad.filter((s) => s.isPlayingXi).map((s) => s.id));
    setXiMsg(null);
    setXiMode(true);
  }

  function toggleXiPlayer(id: string, isOverseas: boolean) {
    setXiMsg(null);
    setDraftXiIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 11) {
        setXiMsg('Playing XI already has 11 players');
        return prev;
      }
      const currentOs = teamSquad.filter((s) => prev.includes(s.id) && s.isOverseas).length;
      if (isOverseas && currentOs >= 4) {
        setXiMsg('IPL Playing XI allows maximum 4 overseas players');
        return prev;
      }
      return [...prev, id];
    });
  }

  async function saveXi() {
    if (!activeTeam) return;
    setSavingXi(true);
    setXiMsg(null);
    try {
      const res = await fetch(`/api/rooms/${room.code}/squad`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId: activeTeam.id, squadIds: draftXiIds }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not save Playing XI');
      setXiMode(false);
      setXiMsg('Playing XI saved!');
      await onRefresh();
    } catch (err) {
      setXiMsg(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingXi(false);
    }
  }

  if (!activeTeam) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-[#0D1424] p-10 text-center text-sm text-slate-400">
        No teams have joined this room yet.
      </div>
    );
  }

  const roleCounts = ROLE_GROUPS.map((role) => ({
    role,
    count: teamSquad.filter((p) => p.role === role).length,
    color:
      role === 'Batter'
        ? '#38BDF8'
        : role === 'Wicketkeeper Batter'
        ? '#A855F7'
        : role === 'All-Rounder'
        ? '#F59E0B'
        : '#10B981',
  }));

  const spentPct = Math.min(
    100,
    Math.round((activeTeam.spentLakhs / Math.max(1, activeTeam.totalPurseLakhs)) * 100)
  );

  return (
    <div className="space-y-6">
      {/* Team Switcher & Export */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0D1424] p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-400">Inspect Team:</span>
          <select
            value={activeTeam.id}
            onChange={(e) => {
              setSelectedTeamId(e.target.value);
              setXiMode(false);
            }}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-semibold text-white"
          >
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} {t.ownerUserId === viewer.user?.id ? '(Your Team)' : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          {isOwnerOfActive && !xiMode && (
            <button
              onClick={startEditXi}
              className="flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/25"
            >
              <CheckSquare className="h-3.5 w-3.5" /> Playing XI Builder
            </button>
          )}
          <a
            href={`/api/rooms/${room.code}/export?type=squad&teamId=${activeTeam.id}`}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5 text-amber-400" /> Export CSV
          </a>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5 text-slate-300" /> Print / PDF
          </button>
        </div>
      </div>

      {/* Team Purse & Quota Summary */}
      <div className="rounded-2xl border border-slate-800 bg-[#0D1424] p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3.5">
            <TeamLogo
              shortName={activeTeam.shortName}
              primaryColor={activeTeam.primaryColor}
              size="lg"
            />
            <div>
              <h2 className="font-[family-name:var(--font-space)] text-2xl font-extrabold text-white">
                {activeTeam.name}
              </h2>
              <p className="text-xs text-slate-400">
                {activeTeam.isFranchisePreset ? 'Official IPL 2027 Franchise' : 'Custom Franchise'} •{' '}
                {activeTeam.retainedCount} Retained • {activeTeam.playersCount - activeTeam.retainedCount} Bought
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center sm:grid-cols-5">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2">
              <p className="text-[10px] text-slate-400">Total Purse</p>
              <p className="font-mono text-sm font-bold text-white">
                {formatCurrencyLakhs(activeTeam.totalPurseLakhs)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2">
              <p className="text-[10px] text-slate-400">Spent</p>
              <p className="font-mono text-sm font-bold text-amber-300">
                {formatCurrencyLakhs(activeTeam.spentLakhs)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2">
              <p className="text-[10px] text-slate-400">Remaining</p>
              <p className="font-mono text-sm font-bold text-emerald-400">
                {formatCurrencyLakhs(activeTeam.remainingPurseLakhs)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2">
              <p className="text-[10px] text-slate-400">Players</p>
              <p className="font-mono text-sm font-bold text-white">
                {activeTeam.playersCount}/{room.maxSquadSize}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2">
              <p className="text-[10px] text-slate-400">Overseas</p>
              <p className="font-mono text-sm font-bold text-sky-300">
                {activeTeam.overseasCount}/{room.maxOverseasPlayers}
              </p>
            </div>
          </div>
        </div>

        {/* Squad Composition Visualization */}
        <div className="mt-6 grid gap-5 border-t border-slate-800 pt-5 md:grid-cols-2">
          <div>
            <div className="mb-1.5 flex justify-between text-xs">
              <span className="font-semibold text-slate-300">Purse Utilization</span>
              <span className="font-mono text-amber-300">{spentPct}% Spent</span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-900">
              <div
                className="h-full bg-gradient-to-r from-amber-400 to-orange-500"
                style={{ width: `${spentPct}%` }}
              />
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
              <span>Indian: {activeTeam.indianCount}</span>
              <span>Overseas: {activeTeam.overseasCount}</span>
              <span>Open Slots: {Math.max(0, room.maxSquadSize - activeTeam.playersCount)}</span>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex justify-between text-xs">
              <span className="font-semibold text-slate-300">Squad Role Balance</span>
              <span className="text-slate-400">{teamSquad.length} Total</span>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-900">
              {roleCounts.map((rc) => {
                const w = teamSquad.length ? (rc.count / teamSquad.length) * 100 : 0;
                return (
                  <div
                    key={rc.role}
                    style={{ width: `${w}%`, backgroundColor: rc.color }}
                    title={`${rc.role}: ${rc.count}`}
                  />
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-300">
              {roleCounts.map((rc) => (
                <span key={rc.role} className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: rc.color }} />
                  {rc.role === 'Wicketkeeper Batter' ? 'WK' : rc.role}: <strong>{rc.count}</strong>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Playing XI Builder Banner */}
      {xiMode && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-white">
                Playing XI Selection ({draftXiIds.length}/11 selected •{' '}
                {teamSquad.filter((s) => draftXiIds.includes(s.id) && s.isOverseas).length}/4 Overseas)
              </p>
              <p className="text-xs text-amber-200/80">
                Click players below to toggle them into your Starting XI.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setXiMode(false)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300"
              >
                Cancel
              </button>
              <button
                disabled={savingXi}
                onClick={saveXi}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                <Save className="h-3.5 w-3.5" /> Save Playing XI
              </button>
            </div>
          </div>
          {xiMsg && <p className="mt-2 text-xs font-semibold text-amber-300">{xiMsg}</p>}
        </div>
      )}

      {/* Squad Grouped by Category */}
      {teamSquad.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#0D1424] py-12 text-center text-sm text-slate-400">
          <Users className="mx-auto mb-2 h-8 w-8 text-slate-600" />
          No players acquired yet. Bid in the Live Auction tab!
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {ROLE_GROUPS.map((role) => {
            const members = teamSquad.filter((s) => s.role === role);
            return (
              <div key={role} className="rounded-2xl border border-slate-800 bg-[#0D1424] p-4">
                <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2">
                  <span
                    className={`rounded-lg border px-2.5 py-0.5 text-xs font-bold ${getRoleBadgeColors(
                      role
                    )}`}
                  >
                    {role}
                  </span>
                  <span className="font-mono text-xs text-slate-400">{members.length} players</span>
                </div>

                {members.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">None acquired yet</p>
                ) : (
                  <div className="space-y-2">
                    {members.map((m) => {
                      const inXi = xiMode ? draftXiIds.includes(m.id) : m.isPlayingXi;
                      return (
                        <div
                          key={m.id}
                          onClick={
                            xiMode ? () => toggleXiPlayer(m.id, m.isOverseas) : undefined
                          }
                          className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs transition ${
                            xiMode ? 'cursor-pointer hover:border-amber-500/60' : ''
                          } ${
                            inXi
                              ? 'border-emerald-500/40 bg-emerald-500/10'
                              : 'border-slate-800/80 bg-slate-950/60'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span>{getCountryFlag(m.country)}</span>
                            <div className="min-w-0">
                              <p className="truncate font-bold text-white">
                                {m.playerName}
                                {inXi && (
                                  <span className="ml-1.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-300">
                                    XI
                                  </span>
                                )}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {m.isOverseas ? 'Overseas' : 'Indian'} •{' '}
                                {m.acquisitionType === 'retained' ? 'Retained' : 'Auction Buy'}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono font-bold text-amber-300">
                            {formatCurrencyLakhs(m.purchasePriceLakhs)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
