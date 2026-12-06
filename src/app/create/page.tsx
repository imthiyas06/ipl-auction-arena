'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Gavel, Lock, ShieldCheck, Sliders, Trophy } from 'lucide-react';
import { AuthCard } from '@/components/AuthCard';
import { useAuth } from '@/components/AuthProvider';
import { TeamLogo } from '@/components/TeamLogo';
import franchisesSeed from '@/data/ipl2027-franchises.json';
import playersSeed from '@/data/ipl2027-players.json';
import { formatCurrencyLakhs } from '@/lib/auction-rules';
import type { AuctionType, CreateRoomInput } from '@/lib/types';

export default function CreateAuctionPage() {
  const router = useRouter();
  const { user, activeRoom, loading, leaveActiveRoom, refreshSession } = useAuth();

  const [name, setName] = useState('IPL 2027 Mega Arena');
  const [auctionType, setAuctionType] = useState<AuctionType>('ipl_2027');
  const [maxTeams, setMaxTeams] = useState(10);
  const [teamBudgetCr, setTeamBudgetCr] = useState(120);
  const [maxSquadSize, setMaxSquadSize] = useState(25);
  const [minSquadSize, setMinSquadSize] = useState(18);
  const [minIndianPlayers, setMinIndianPlayers] = useState(10);
  const [minOverseasPlayers, setMinOverseasPlayers] = useState(0);
  const [maxOverseasPlayers, setMaxOverseasPlayers] = useState(8);
  const [minBidIncrementLakhs, setMinBidIncrementLakhs] = useState(25);
  const [timerDurationSec, setTimerDurationSec] = useState(20);
  const [playerPoolMode, setPlayerPoolMode] =
    useState<CreateRoomInput['playerPoolMode']>('auction_with_legends');
  const [autoBidEnabled, setAutoBidEnabled] = useState(false);
  const [enforceRules, setEnforceRules] = useState(true);
  const [autoApproveTeams, setAutoApproveTeams] = useState(true);
  const [password, setPassword] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [poolSearch, setPoolSearch] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredSeedPlayers = (playersSeed as Array<{
    id: string;
    fullName: string;
    setCode: string;
    role: string;
    basePriceLakhs: number;
  }>).filter(
    (p) =>
      p.fullName.toLowerCase().includes(poolSearch.toLowerCase()) ||
      p.setCode.toLowerCase().includes(poolSearch.toLowerCase())
  );

  function togglePlayer(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (playerPoolMode === 'custom_selection' && selectedIds.length === 0) {
      setError('Select at least 1 player for custom pool selection');
      return;
    }

    setBusy(true);
    try {
      const payload: CreateRoomInput = {
        name,
        auctionType,
        maxTeams,
        teamBudgetLakhs: Math.round(teamBudgetCr * 100),
        maxSquadSize,
        minSquadSize,
        minIndianPlayers,
        minOverseasPlayers,
        maxOverseasPlayers,
        minBidIncrementLakhs,
        timerDurationSec,
        autoBidEnabled,
        enforceRules,
        autoApproveTeams,
        password: password || undefined,
        playerPoolMode,
        selectedPlayerIds: playerPoolMode === 'custom_selection' ? selectedIds : undefined,
      };

      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        snapshot?: { room: { code: string } };
        error?: string;
      };
      if (!res.ok || !data.snapshot) {
        throw new Error(data.error || 'Failed to create auction room');
      }
      await refreshSession();
      router.push(`/room/${data.snapshot.room.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create room');
    } finally {
      setBusy(false);
    }
  }

  if (!loading && !user) {
    return (
      <div className="stadium-bg flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md space-y-4">
          <div className="text-center">
            <h1 className="font-[family-name:var(--font-space)] text-2xl font-bold text-white">
              Sign In to Host an Auction
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Use your account or click Demo Host below to launch immediately.
            </p>
          </div>
          <AuthCard />
        </div>
      </div>
    );
  }

  if (!loading && user && activeRoom) {
    return (
      <div className="stadium-bg flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-[#0D1424] p-6 text-center shadow-2xl">
          <h1 className="font-[family-name:var(--font-space)] text-xl font-bold text-white">
            You Are Still in Room {activeRoom.code}
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            You must manually leave <strong>{activeRoom.name}</strong> before creating a new
            auction room.
          </p>
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => router.push(`/room/${activeRoom.code}`)}
              className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              Return to Room {activeRoom.code}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await leaveActiveRoom(activeRoom.code);
                } finally {
                  setBusy(false);
                }
              }}
              className="rounded-xl border border-red-500/40 bg-red-500/15 px-5 py-2.5 text-sm font-bold text-red-300 hover:bg-red-500/25"
            >
              Leave Room {activeRoom.code}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="stadium-bg flex-1 py-10">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <div className="mb-8">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
            <Gavel className="h-3.5 w-3.5" /> Host Setup Console
          </span>
          <h1 className="mt-3 font-[family-name:var(--font-space)] text-3xl font-extrabold text-white">
            Create Multiplayer Auction Room
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Configure auction mode, franchise budgets, squad rules, and player pool.
          </p>
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleCreate} className="space-y-6">
          {/* Mode Selector */}
          <div className="grid gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setAuctionType('ipl_2027');
                if (playerPoolMode === 'full_250') setPlayerPoolMode('auction_with_legends');
              }}
              className={`rounded-2xl border p-5 text-left transition ${
                auctionType === 'ipl_2027'
                  ? 'border-amber-500 bg-amber-500/10 shadow-lg shadow-amber-500/10'
                  : 'border-slate-800 bg-[#0D1424] hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <Trophy className="h-5 w-5 text-amber-400" />
                <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                  OFFICIAL DATA
                </span>
              </div>
              <h2 className="mt-3 font-[family-name:var(--font-space)] text-lg font-bold text-white">
                IPL 2027 Franchise Auction
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Loads all 10 official franchises with their 184 retained players, remaining purses
                (₹8.75 Cr – ₹47.45 Cr), and open slots.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setAuctionType('custom');
                setPlayerPoolMode('full_250');
              }}
              className={`rounded-2xl border p-5 text-left transition ${
                auctionType === 'custom'
                  ? 'border-amber-500 bg-amber-500/10 shadow-lg shadow-amber-500/10'
                  : 'border-slate-800 bg-[#0D1424] hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <Sliders className="h-5 w-5 text-sky-400" />
                <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[10px] font-bold text-sky-300">
                  EQUAL BUDGET
                </span>
              </div>
              <h2 className="mt-3 font-[family-name:var(--font-space)] text-lg font-bold text-white">
                Custom Fantasy Auction
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                All joining team owners create custom team names and start with an equal
                configurable budget (e.g. ₹120 Cr) with empty squads.
              </p>
            </button>
          </div>

          {auctionType === 'ipl_2027' && (
            <div className="rounded-2xl border border-slate-800 bg-[#0D1424]/80 p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-amber-400">
                Pre-Loaded IPL 2027 Franchise Purses
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {franchisesSeed.slice(0, maxTeams).map((fr) => (
                  <div
                    key={fr.shortName}
                    className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-2.5 py-2"
                  >
                    <TeamLogo shortName={fr.shortName} primaryColor={fr.primaryColor} size="xs" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-white">{fr.shortName}</p>
                      <p className="font-mono text-[10px] text-amber-300">
                        {formatCurrencyLakhs(fr.purseRemainingLakhs)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Core Room Settings */}
          <div className="rounded-2xl border border-slate-800 bg-[#0D1424] p-6 space-y-5">
            <h3 className="font-[family-name:var(--font-space)] text-lg font-bold text-white">
              Room & Rules Configuration
            </h3>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Auction Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Max Teams (1–10)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={maxTeams}
                  onChange={(e) => setMaxTeams(Math.min(10, Math.max(1, Number(e.target.value))))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
                />
              </div>

              {auctionType === 'custom' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Team Budget (₹ Crore)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={500}
                    value={teamBudgetCr}
                    onChange={(e) => setTeamBudgetCr(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Auction Timer Duration (Seconds)
                </label>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={timerDurationSec}
                  onChange={(e) => setTimerDurationSec(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Max Squad Size
                </label>
                <input
                  type="number"
                  min={11}
                  max={30}
                  value={maxSquadSize}
                  onChange={(e) => setMaxSquadSize(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Min Squad Size
                </label>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={minSquadSize}
                  onChange={(e) => setMinSquadSize(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Min Indian Players
                </label>
                <input
                  type="number"
                  min={0}
                  max={25}
                  value={minIndianPlayers}
                  onChange={(e) => setMinIndianPlayers(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Min Overseas
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={8}
                    value={minOverseasPlayers}
                    onChange={(e) => setMinOverseasPlayers(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Max Overseas
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={12}
                    value={maxOverseasPlayers}
                    onChange={(e) => setMaxOverseasPlayers(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Fallback Min Bid Increment (₹ Lakhs)
                </label>
                <input
                  type="number"
                  min={5}
                  step={5}
                  value={minBidIncrementLakhs}
                  onChange={(e) => setMinBidIncrementLakhs(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-300">
                  <Lock className="h-3.5 w-3.5 text-slate-400" /> Room Password (Optional)
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Leave blank for open invite link"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
                />
              </div>
            </div>

            {/* Player Pool Selection */}
            <div className="border-t border-slate-800 pt-5">
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Initial Player Pool Selection
              </label>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ...(auctionType === 'custom'
                    ? [{ id: 'full_250', label: 'Full 250 Dream Pool', sub: 'Retained + Auction + Legends' }]
                    : []),
                  { id: 'auction_with_legends', label: 'Auction Pool + Legends', sub: '102 Auction + 16 Legends (118)' },
                  { id: 'auction_only', label: 'IPL 2027 Auction Only', sub: '74 Overseas + 28 Indian Stars' },
                  { id: 'legends_only', label: 'Legends Special (16)', sub: 'Dhoni, Yuvraj, Raina, Gayle...' },
                  { id: 'sample_32', label: 'Quick Starter Pool', sub: 'Fast balanced test session' },
                  { id: 'custom_selection', label: 'Pick Players Manually', sub: `${selectedIds.length} selected` },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPlayerPoolMode(opt.id as CreateRoomInput['playerPoolMode'])}
                    className={`rounded-xl border p-3 text-left transition ${
                      playerPoolMode === opt.id
                        ? 'border-amber-500 bg-amber-500/10'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                    }`}
                  >
                    <p className="text-xs font-bold text-white">{opt.label}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">{opt.sub}</p>
                  </button>
                ))}
              </div>

              {playerPoolMode === 'custom_selection' && (
                <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950 p-3">
                  <input
                    value={poolSearch}
                    onChange={(e) => setPoolSearch(e.target.value)}
                    placeholder="Filter players to include..."
                    className="mb-2.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                  />
                  <div className="grid max-h-56 gap-1.5 overflow-y-auto sm:grid-cols-2">
                    {filteredSeedPlayers.map((p) => {
                      const checked = selectedIds.includes(p.id);
                      return (
                        <label
                          key={p.id}
                          className={`flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs ${
                            checked
                              ? 'border-amber-500/50 bg-amber-500/10 text-white'
                              : 'border-slate-800 bg-slate-900/60 text-slate-300'
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePlayer(p.id)}
                              className="accent-amber-500"
                            />
                            <span className="truncate">{p.fullName}</span>
                          </span>
                          <span className="ml-2 shrink-0 font-mono text-[10px] text-amber-300">
                            {formatCurrencyLakhs(p.basePriceLakhs)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Toggles */}
            <div className="grid gap-3 border-t border-slate-800 pt-5 sm:grid-cols-3">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <input
                  type="checkbox"
                  checked={enforceRules}
                  onChange={(e) => setEnforceRules(e.target.checked)}
                  className="mt-0.5 accent-amber-500"
                />
                <div>
                  <p className="text-xs font-bold text-white">Enforce IPL Rules</p>
                  <p className="text-[11px] text-slate-400">
                    Tiered bid increments & reserve purse guardrail.
                  </p>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <input
                  type="checkbox"
                  checked={autoBidEnabled}
                  onChange={(e) => setAutoBidEnabled(e.target.checked)}
                  className="mt-0.5 accent-amber-500"
                />
                <div>
                  <p className="text-xs font-bold text-white">Enable Auto-Bidding</p>
                  <p className="text-[11px] text-slate-400">
                    Unclaimed teams bid automatically within valuation.
                  </p>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <input
                  type="checkbox"
                  checked={autoApproveTeams}
                  onChange={(e) => setAutoApproveTeams(e.target.checked)}
                  className="mt-0.5 accent-amber-500"
                />
                <div>
                  <p className="text-xs font-bold text-white">Auto-Approve Teams</p>
                  <p className="text-[11px] text-slate-400">
                    Uncheck to manually approve owners in waiting room.
                  </p>
                </div>
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 px-6 py-4 text-base font-extrabold text-slate-950 shadow-xl shadow-amber-500/20 transition hover:brightness-110 disabled:opacity-50"
          >
            <ShieldCheck className="h-5 w-5" />
            {busy ? 'Creating Auction Room...' : 'Create Room & Enter Lobby'}
          </button>
        </form>
      </div>
    </div>
  );
}
