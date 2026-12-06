'use client';

import { useState } from 'react';
import { ArrowUpDown, Scale } from 'lucide-react';
import { TeamLogo } from '@/components/TeamLogo';
import { formatCurrencyLakhs } from '@/lib/auction-rules';
import type { RoomSnapshot } from '@/lib/types';

type SortKey = 'remaining_purse' | 'most_expensive_squad' | 'most_players' | 'highest_spending';

export function LeaderboardTab({ snapshot }: { snapshot: RoomSnapshot }) {
  const { room, teams, squads, purchases } = snapshot;
  const [sortBy, setSortBy] = useState<SortKey>('remaining_purse');
  const [compareIds, setCompareIds] = useState<string[]>(() =>
    teams.slice(0, 3).map((t) => t.id)
  );

  const enriched = teams.map((t) => {
    const teamSquad = squads.filter((s) => s.teamId === t.id);
    const teamBuys = purchases.filter((p) => p.teamId === t.id && p.status === 'sold');
    const maxSquadPrice = teamSquad.reduce(
      (max, item) => Math.max(max, item.purchasePriceLakhs),
      0
    );
    const topBuy = teamBuys.reduce<(typeof teamBuys)[number] | null>(
      (best, cur) => (!best || cur.finalPriceLakhs > best.finalPriceLakhs ? cur : best),
      null
    );
    return {
      team: t,
      squad: teamSquad,
      mostExpensivePurchase: topBuy,
      maxPlayerPriceLakhs: maxSquadPrice,
      completionPct: Math.min(100, Math.round((t.playersCount / room.maxSquadSize) * 100)),
    };
  });

  const sorted = [...enriched].sort((a, b) => {
    switch (sortBy) {
      case 'remaining_purse':
        return b.team.remainingPurseLakhs - a.team.remainingPurseLakhs;
      case 'most_expensive_squad':
      case 'highest_spending':
        return b.team.spentLakhs - a.team.spentLakhs;
      case 'most_players':
        return b.team.playersCount - a.team.playersCount;
    }
  });

  function toggleCompare(id: string) {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 4 ? [...prev, id] : prev
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-800 bg-[#0D1424] p-5">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-[family-name:var(--font-space)] text-xl font-bold text-white">
              Live Franchise Leaderboard
            </h2>
            <p className="text-xs text-slate-400">
              Standing by financial flexibility, squad completion, and acquisitions (no auto-winner
              declared by spend).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <ArrowUpDown className="h-4 w-4 text-amber-400" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <option value="remaining_purse">Highest Remaining Purse</option>
              <option value="most_expensive_squad">Most Expensive Squad</option>
              <option value="most_players">Most Players Purchased</option>
              <option value="highest_spending">Highest Spending</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="py-3 pr-4">Team</th>
                <th className="py-3 px-3">Remaining Purse</th>
                <th className="py-3 px-3">Expenditure</th>
                <th className="py-3 px-3">Players</th>
                <th className="py-3 px-3">Overseas</th>
                <th className="py-3 px-3">Most Expensive Buy</th>
                <th className="py-3 pl-3">Squad Completion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {sorted.map(({ team, mostExpensivePurchase, completionPct }) => (
                <tr key={team.id} className="hover:bg-slate-900/50">
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-2.5">
                      <TeamLogo
                        shortName={team.shortName}
                        primaryColor={team.primaryColor}
                        size="sm"
                      />
                      <div>
                        <p className="font-bold text-white">{team.name}</p>
                        <p className="text-[10px] text-slate-400">{team.shortName}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono font-bold text-emerald-400">
                    {formatCurrencyLakhs(team.remainingPurseLakhs)}
                  </td>
                  <td className="py-3 px-3 font-mono font-semibold text-amber-300">
                    {formatCurrencyLakhs(team.spentLakhs)}
                  </td>
                  <td className="py-3 px-3 font-mono text-white">
                    {team.playersCount}/{room.maxSquadSize}
                  </td>
                  <td className="py-3 px-3 font-mono text-sky-300">
                    {team.overseasCount}/{room.maxOverseasPlayers}
                  </td>
                  <td className="py-3 px-3">
                    {mostExpensivePurchase ? (
                      <div>
                        <p className="font-semibold text-white">
                          {mostExpensivePurchase.playerName}
                        </p>
                        <p className="font-mono text-[11px] text-amber-300">
                          {formatCurrencyLakhs(mostExpensivePurchase.finalPriceLakhs)}
                        </p>
                      </div>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                  <td className="py-3 pl-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full bg-amber-400"
                          style={{ width: `${completionPct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] text-slate-300">{completionPct}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Final Squad Comparison */}
      <div className="rounded-2xl border border-slate-800 bg-[#0D1424] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Scale className="h-5 w-5 text-amber-400" />
            <h3 className="font-[family-name:var(--font-space)] text-lg font-bold text-white">
              Squad Comparison (Select up to 4 Teams)
            </h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {teams.map((t) => {
              const selected = compareIds.includes(t.id);
              return (
                <button
                  key={t.id}
                  onClick={() => toggleCompare(t.id)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                    selected
                      ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                  }`}
                >
                  {t.shortName}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {enriched
            .filter((e) => compareIds.includes(e.team.id))
            .map(({ team, squad }) => {
              const batters = squad.filter((s) => s.role === 'Batter').length;
              const wks = squad.filter((s) => s.role === 'Wicketkeeper Batter').length;
              const ars = squad.filter((s) => s.role === 'All-Rounder').length;
              const bowls = squad.filter((s) => s.role === 'Bowler').length;
              return (
                <div
                  key={team.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs"
                >
                  <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
                    <TeamLogo shortName={team.shortName} primaryColor={team.primaryColor} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate font-bold text-white">{team.name}</p>
                      <p className="font-mono text-[11px] text-emerald-400">
                        {formatCurrencyLakhs(team.remainingPurseLakhs)} left
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 space-y-1.5 text-slate-300">
                    <div className="flex justify-between">
                      <span>Squad Size</span>
                      <strong className="font-mono">{team.playersCount}/{room.maxSquadSize}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Indian / Overseas</span>
                      <strong className="font-mono">{team.indianCount} / {team.overseasCount}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Batters / WK</span>
                      <strong className="font-mono">{batters} / {wks}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>All-Rounders / Bowlers</span>
                      <strong className="font-mono">{ars} / {bowls}</strong>
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
