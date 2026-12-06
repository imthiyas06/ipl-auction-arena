'use client';

import { useCallback, useEffect, useState } from 'react';
import { Award, Plus, Search, Shield, Upload, X } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { TeamLogo } from '@/components/TeamLogo';
import franchisesSeed from '@/data/ipl2027-franchises.json';
import {
  formatCurrencyLakhs,
  getCountryFlag,
  getRoleBadgeColors,
} from '@/lib/auction-rules';
import type { Player, PlayerCategory, PlayerRole } from '@/lib/types';

export default function PlayersDatabasePage() {
  const { user } = useAuth();
  const [viewMode, setViewMode] = useState<'catalog' | 'retained'>('catalog');
  const [players, setPlayers] = useState<Player[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<PlayerCategory | 'all'>('all');
  const [nationality, setNationality] = useState<'all' | 'indian' | 'overseas'>('all');
  const [role, setRole] = useState<PlayerRole | 'all'>('all');
  const [capped, setCapped] = useState<'all' | 'capped' | 'uncapped'>('all');
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [selectedTeamFilter, setSelectedTeamFilter] = useState<string>('ALL');

  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [customName, setCustomName] = useState('');
  const [customCountry, setCustomCountry] = useState('India');
  const [customRole, setCustomRole] = useState<PlayerRole>('Batter');
  const [customCapped, setCustomCapped] = useState<'Capped' | 'Uncapped'>('Uncapped');
  const [customBaseLakhs, setCustomBaseLakhs] = useState(50);
  const [customBatting, setCustomBatting] = useState('RHB');
  const [customBowling, setCustomBowling] = useState('');

  const [importFormat, setImportFormat] = useState<'csv' | 'json'>('csv');
  const [importRaw, setImportRaw] = useState(
    'fullName,country,role,cappedStatus,basePriceLakhs,previousTeam\nAarav Mehta,India,Batter,Uncapped,30,\nLiam Brooks,England,All-Rounder,Capped,150,'
  );

  const fetchPlayers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        search,
        category,
        nationality,
        role,
        capped,
        limit: '250',
      });
      const res = await fetch(`/api/players?${qs.toString()}`);
      const data = (await res.json()) as { players: Player[]; total: number };
      setPlayers(data.players || []);
      setTotal(data.total || 0);
    } finally {
      setLoading(false);
    }
  }, [search, category, nationality, role, capped]);

  useEffect(() => {
    const t = setTimeout(fetchPlayers, 180);
    return () => clearTimeout(t);
  }, [fetchPlayers]);

  async function handleAddCustom(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch('/api/players', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'single',
        player: {
          fullName: customName,
          country: customCountry,
          role: customRole,
          cappedStatus: customCapped,
          basePriceLakhs: Number(customBaseLakhs),
          battingStyle: customBatting,
          bowlingStyle: customBowling,
        },
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMsg(data.error || 'Could not add player (sign in required)');
      return;
    }
    setShowAddModal(false);
    setCustomName('');
    setMsg('Custom player added to catalog');
    fetchPlayers();
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch('/api/players', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'import',
        format: importFormat,
        rawData: importRaw,
      }),
    });
    const data = (await res.json()) as { importedCount?: number; error?: string };
    if (!res.ok) {
      setMsg(data.error || 'Import failed (sign in required)');
      return;
    }
    setShowImportModal(false);
    setMsg(`Imported ${data.importedCount} players successfully`);
    fetchPlayers();
  }

  const visibleFranchises = franchisesSeed.filter(
    (fr) => selectedTeamFilter === 'ALL' || fr.shortName === selectedTeamFilter
  );

  return (
    <div className="stadium-bg flex-1 py-8">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-[family-name:var(--font-space)] text-3xl font-extrabold text-white">
              IPL 2027 Player Database & Legends
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Curated 250-player catalog: IPL Legends, all 74 Overseas auction players, capped Indian stars, and retained icons.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setShowAddModal(true)}
              disabled={!user}
              title={user ? 'Add custom player' : 'Sign in to add custom players'}
              className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" /> Add Custom Player
            </button>
            <button
              onClick={() => setShowImportModal(true)}
              disabled={!user}
              title={user ? 'Import CSV or JSON' : 'Sign in to import players'}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              <Upload className="h-4 w-4 text-amber-400" /> Import CSV / JSON
            </button>
          </div>
        </div>

        {/* View Tabs: 250 Curated Catalog vs All 184 Team Retentions */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              onClick={() => setViewMode('catalog')}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                viewMode === 'catalog'
                  ? 'bg-amber-500 text-slate-950'
                  : 'border border-slate-800 bg-[#0D1424] text-slate-300 hover:text-white'
              }`}
            >
              Curated Pool ({total})
            </button>
            <button
              onClick={() => setViewMode('retained')}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                viewMode === 'retained'
                  ? 'bg-amber-500 text-slate-950'
                  : 'border border-slate-800 bg-[#0D1424] text-slate-300 hover:text-white'
              }`}
            >
              <Shield className="h-3.5 w-3.5" /> Team Retentions (All 184)
            </button>
          </div>

          {viewMode === 'catalog' && (
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: 'All Categories' },
                { id: 'Legend', label: 'Legends' },
                { id: 'Auction', label: 'Auction Pool' },
                { id: 'Retained', label: 'Retained Stars' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setCategory(cat.id as PlayerCategory | 'all')}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    category === cat.id
                      ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {msg && (
          <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-200">
            {msg}
          </div>
        )}

        {viewMode === 'retained' ? (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setSelectedTeamFilter('ALL')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  selectedTeamFilter === 'ALL'
                    ? 'bg-amber-500 text-slate-950'
                    : 'border border-slate-800 bg-[#0D1424] text-slate-300'
                }`}
              >
                All 10 Franchises (184)
              </button>
              {franchisesSeed.map((fr) => (
                <button
                  key={fr.shortName}
                  onClick={() => setSelectedTeamFilter(fr.shortName)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                    selectedTeamFilter === fr.shortName
                      ? 'bg-amber-500 text-slate-950'
                      : 'border border-slate-800 bg-[#0D1424] text-slate-300'
                  }`}
                >
                  {fr.shortName} ({fr.retainedCount})
                </button>
              ))}
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              {visibleFranchises.map((fr) => (
                <div
                  key={fr.shortName}
                  className="rounded-2xl border border-slate-800 bg-[#0D1424] p-5"
                >
                  <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-3">
                      <TeamLogo shortName={fr.shortName} primaryColor={fr.primaryColor} size="md" />
                      <div>
                        <h3 className="font-[family-name:var(--font-space)] text-base font-bold text-white">
                          {fr.name}
                        </h3>
                        <p className="text-xs text-slate-400">
                          {fr.retainedCount} Retained • {fr.retainedOverseasCount} Overseas
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-slate-400">Purse Left</p>
                      <p className="font-mono text-sm font-bold text-emerald-400">
                        {formatCurrencyLakhs(fr.purseRemainingLakhs)}
                      </p>
                    </div>
                  </div>

                  <div className="grid max-h-72 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                    {fr.retainedPlayers.map((rp) => (
                      <div
                        key={rp.id}
                        className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-950/70 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">
                            {getCountryFlag(rp.country)} {rp.fullName}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {rp.role} {rp.isOverseas ? '• OS' : ''}
                          </p>
                        </div>
                        <span className="ml-2 shrink-0 font-mono font-bold text-amber-300">
                          {formatCurrencyLakhs(rp.retainedPriceLakhs)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Filter Bar */}
            <div className="mb-6 grid gap-3 rounded-2xl border border-slate-800 bg-[#0D1424] p-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="relative lg:col-span-2">
                <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search player name, country, or set (LEG, BA1, RET-CSK)..."
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-950 pl-10 pr-3.5 py-2 text-sm text-white outline-none focus:border-amber-500"
                />
              </div>

              <select
                value={nationality}
                onChange={(e) => setNationality(e.target.value as typeof nationality)}
                className="rounded-xl border border-slate-700/80 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
              >
                <option value="all">All Nationalities</option>
                <option value="indian">Indian Players</option>
                <option value="overseas">Overseas Players</option>
              </select>

              <select
                value={role}
                onChange={(e) => setRole(e.target.value as typeof role)}
                className="rounded-xl border border-slate-700/80 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
              >
                <option value="all">All Roles</option>
                <option value="Batter">Batters</option>
                <option value="Wicketkeeper Batter">Wicketkeeper Batters</option>
                <option value="All-Rounder">All-Rounders</option>
                <option value="Bowler">Bowlers</option>
              </select>

              <select
                value={capped}
                onChange={(e) => setCapped(e.target.value as typeof capped)}
                className="rounded-xl border border-slate-700/80 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
              >
                <option value="all">Capped & Uncapped</option>
                <option value="capped">Capped Only</option>
                <option value="uncapped">Uncapped / Assoc</option>
              </select>
            </div>

            {/* Grid */}
            {loading ? (
              <div className="py-16 text-center text-sm text-slate-400">Loading player pool...</div>
            ) : players.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-[#0D1424] py-16 text-center text-sm text-slate-400">
                No players matched your filter criteria.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {players.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedPlayer(p)}
                    className={`flex items-center gap-3.5 rounded-2xl border p-3.5 text-left transition hover:bg-[#121B30] ${
                      p.isLegend
                        ? 'border-amber-500/40 bg-gradient-to-br from-amber-500/10 via-[#0D1424] to-[#0D1424] hover:border-amber-400'
                        : 'border-slate-800/90 bg-[#0D1424]/90 hover:border-amber-500/40'
                    }`}
                  >
                    <PlayerAvatar name={p.fullName} role={p.role} photoUrl={p.photoUrl} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate font-bold text-white">{p.fullName}</p>
                        {p.isLegend ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                            <Award className="h-3 w-3" /> LEGEND
                          </span>
                        ) : p.isRetained ? (
                          <span className="shrink-0 rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                            RET • {p.retainedTeam}
                          </span>
                        ) : (
                          <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                            {p.setCode}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {getCountryFlag(p.country)} {p.country} • {p.cappedStatus}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${getRoleBadgeColors(
                            p.role
                          )}`}
                        >
                          {p.role}
                        </span>
                        <span className="font-[family-name:var(--font-mono)] text-xs font-bold text-amber-300">
                          Base {formatCurrencyLakhs(p.basePriceLakhs)}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Player Details Modal */}
      {selectedPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#0D1424] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <PlayerAvatar
                  name={selectedPlayer.fullName}
                  role={selectedPlayer.role}
                  photoUrl={selectedPlayer.photoUrl}
                  size="md"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-[family-name:var(--font-space)] text-xl font-bold text-white">
                      {selectedPlayer.fullName}
                    </h3>
                    {selectedPlayer.isLegend && (
                      <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                        LEGEND
                      </span>
                    )}
                    {selectedPlayer.isRetained && (
                      <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                        RETAINED • {selectedPlayer.retainedTeam}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-300">
                    {getCountryFlag(selectedPlayer.country)} {selectedPlayer.country} •{' '}
                    {selectedPlayer.cappedStatus}
                    {selectedPlayer.age ? ` • Age ${selectedPlayer.age}` : ''}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedPlayer(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <p className="text-slate-400">Role</p>
                <p className="mt-0.5 font-semibold text-white">{selectedPlayer.role}</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <p className="text-slate-400">Base Reserve Price</p>
                <p className="mt-0.5 font-mono font-bold text-amber-300">
                  {formatCurrencyLakhs(selectedPlayer.basePriceLakhs)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <p className="text-slate-400">Batting Style</p>
                <p className="mt-0.5 font-semibold text-white">
                  {selectedPlayer.battingStyle || '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <p className="text-slate-400">Bowling Style</p>
                <p className="mt-0.5 font-semibold text-white">
                  {selectedPlayer.bowlingStyle || '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <p className="text-slate-400">IPL Franchise</p>
                <p className="mt-0.5 font-semibold text-white">
                  {selectedPlayer.retainedTeam || selectedPlayer.previousTeam || '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <p className="text-slate-400">2027 Retention / Prev Price</p>
                <p className="mt-0.5 font-mono font-semibold text-emerald-300">
                  {selectedPlayer.stats.previousAuctionPriceLakhs
                    ? formatCurrencyLakhs(selectedPlayer.stats.previousAuctionPriceLakhs)
                    : '—'}
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                IPL Career Stats
              </p>
              <div className="grid grid-cols-3 gap-2 text-center text-xs sm:grid-cols-6">
                <div>
                  <p className="text-slate-400">IPL Mat</p>
                  <p className="font-mono text-sm font-bold text-white">
                    {selectedPlayer.stats.iplMatches || 0}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Runs</p>
                  <p className="font-mono text-sm font-bold text-white">
                    {selectedPlayer.stats.runs ?? 'None'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Bat Avg</p>
                  <p className="font-mono text-sm font-bold text-white">
                    {selectedPlayer.stats.battingAverage ?? 'None'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Strike Rate</p>
                  <p className="font-mono text-sm font-bold text-white">
                    {selectedPlayer.stats.strikeRate ?? 'None'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Wickets</p>
                  <p className="font-mono text-sm font-bold text-white">
                    {selectedPlayer.stats.wickets ?? 'None'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Economy</p>
                  <p className="font-mono text-sm font-bold text-white">
                    {selectedPlayer.stats.bowlingEconomy ?? 'None'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Custom Player Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleAddCustom}
            className="w-full max-w-md space-y-3.5 rounded-2xl border border-slate-700 bg-[#0D1424] p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-[family-name:var(--font-space)] text-lg font-bold text-white">
                Add Custom Player
              </h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              required
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Player Full Name"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                value={customCountry}
                onChange={(e) => setCustomCountry(e.target.value)}
                placeholder="Country (e.g. India)"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              />
              <select
                value={customRole}
                onChange={(e) => setCustomRole(e.target.value as PlayerRole)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              >
                <option value="Batter">Batter</option>
                <option value="Wicketkeeper Batter">Wicketkeeper Batter</option>
                <option value="All-Rounder">All-Rounder</option>
                <option value="Bowler">Bowler</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={customCapped}
                onChange={(e) => setCustomCapped(e.target.value as 'Capped' | 'Uncapped')}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              >
                <option value="Uncapped">Uncapped</option>
                <option value="Capped">Capped</option>
              </select>
              <input
                type="number"
                min={10}
                step={5}
                value={customBaseLakhs}
                onChange={(e) => setCustomBaseLakhs(Number(e.target.value))}
                placeholder="Base Price (Lakhs)"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                value={customBatting}
                onChange={(e) => setCustomBatting(e.target.value)}
                placeholder="Batting Style (RHB/LHB)"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              />
              <input
                value={customBowling}
                onChange={(e) => setCustomBowling(e.target.value)}
                placeholder="Bowling Style (optional)"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              Save Player
            </button>
          </form>
        </div>
      )}

      {/* Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleImport}
            className="w-full max-w-lg space-y-3.5 rounded-2xl border border-slate-700 bg-[#0D1424] p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-[family-name:var(--font-space)] text-lg font-bold text-white">
                Import Players (CSV / JSON)
              </h3>
              <button type="button" onClick={() => setShowImportModal(false)} className="text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setImportFormat('csv')}
                className={`rounded-lg px-3 py-1.5 font-semibold ${
                  importFormat === 'csv' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                }`}
              >
                CSV
              </button>
              <button
                type="button"
                onClick={() => setImportFormat('json')}
                className={`rounded-lg px-3 py-1.5 font-semibold ${
                  importFormat === 'json' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                }`}
              >
                JSON
              </button>
            </div>
            <textarea
              rows={7}
              value={importRaw}
              onChange={(e) => setImportRaw(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-200 outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              Import Players
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
