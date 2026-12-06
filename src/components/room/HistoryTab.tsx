'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, Download } from 'lucide-react';
import { formatCurrencyLakhs, getCountryFlag } from '@/lib/auction-rules';
import type { PlayerRole, RoomSnapshot } from '@/lib/types';

export function HistoryTab({ snapshot }: { snapshot: RoomSnapshot }) {
  const { room, purchases, teams } = snapshot;
  const [statusFilter, setStatusFilter] = useState<'all' | 'sold' | 'unsold' | 'reverted'>('all');
  const [teamFilter, setTeamFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState<PlayerRole | 'all'>('all');
  const [priceFilter, setPriceFilter] = useState<'all' | 'under_1cr' | '1_to_5cr' | 'over_5cr'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = purchases.filter((p) => {
    if (statusFilter !== 'all' && p.status !== statusFilter) return false;
    if (teamFilter !== 'all' && p.teamId !== teamFilter) return false;
    if (roleFilter !== 'all' && p.playerRole !== roleFilter) return false;
    if (priceFilter === 'under_1cr' && p.finalPriceLakhs >= 100) return false;
    if (priceFilter === '1_to_5cr' && (p.finalPriceLakhs < 100 || p.finalPriceLakhs > 500)) return false;
    if (priceFilter === 'over_5cr' && p.finalPriceLakhs <= 500) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0D1424] p-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-[family-name:var(--font-space)] text-xl font-bold text-white">
            Auction Transaction History ({filtered.length})
          </h2>
          <p className="text-xs text-slate-400">
            Complete audit log of every gavel decision and bid timeline.
          </p>
        </div>

        <a
          href={`/api/rooms/${room.code}/export?type=results`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
        >
          <Download className="h-4 w-4" /> Export Auction CSV
        </a>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-2xl border border-slate-800 bg-[#0D1424] p-4 sm:grid-cols-4">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
        >
          <option value="all">All Statuses</option>
          <option value="sold">Sold Players</option>
          <option value="unsold">Unsold Players</option>
          <option value="reverted">Reverted (Undone)</option>
        </select>

        <select
          value={teamFilter}
          onChange={(e) => setTeamFilter(e.target.value)}
          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
        >
          <option value="all">All Teams</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
        >
          <option value="all">All Roles</option>
          <option value="Batter">Batter</option>
          <option value="Wicketkeeper Batter">Wicketkeeper Batter</option>
          <option value="All-Rounder">All-Rounder</option>
          <option value="Bowler">Bowler</option>
        </select>

        <select
          value={priceFilter}
          onChange={(e) => setPriceFilter(e.target.value as typeof priceFilter)}
          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
        >
          <option value="all">All Price Ranges</option>
          <option value="under_1cr">Under ₹1 Cr</option>
          <option value="1_to_5cr">₹1 Cr – ₹5 Cr</option>
          <option value="over_5cr">Above ₹5 Cr</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#0D1424] py-12 text-center text-sm text-slate-400">
          No auction transactions recorded yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((p) => {
            const open = expandedId === p.id;
            return (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-800 bg-[#0D1424] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span>{getCountryFlag(p.playerCountry)}</span>
                      <span className="font-bold text-white">{p.playerName}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          p.status === 'sold'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : p.status === 'unsold'
                            ? 'bg-red-500/20 text-red-300'
                            : 'bg-slate-700 text-slate-300 line-through'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {p.playerRole} • Base {formatCurrencyLakhs(p.basePriceLakhs)} •{' '}
                      {new Date(p.soldAt).toLocaleTimeString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-xs font-semibold text-slate-300">
                        {p.teamName || 'Unsold'}
                      </p>
                      <p className="font-mono text-sm font-extrabold text-amber-300">
                        {p.status === 'sold' ? formatCurrencyLakhs(p.finalPriceLakhs) : '—'}
                      </p>
                    </div>
                    {p.bidHistorySnapshot.length > 0 && (
                      <button
                        onClick={() => setExpandedId(open ? null : p.id)}
                        className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white"
                        title="View bid timeline"
                      >
                        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      </button>
                    )}
                  </div>
                </div>

                {open && p.bidHistorySnapshot.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-800 pt-3">
                    {p.bidHistorySnapshot.map((b, idx) => (
                      <span
                        key={idx}
                        className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 font-mono text-[11px] text-slate-300"
                      >
                        {b.teamShortName || 'TEAM'}: {formatCurrencyLakhs(b.amountLakhs)}
                      </span>
                    ))}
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
