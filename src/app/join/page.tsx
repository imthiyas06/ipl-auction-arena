'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Eye, Lock, Search, Users } from 'lucide-react';
import { AuthCard } from '@/components/AuthCard';
import { useAuth } from '@/components/AuthProvider';
import { TeamLogo } from '@/components/TeamLogo';
import { formatCurrencyLakhs } from '@/lib/auction-rules';
import type { ParticipantRole, RoomSnapshot } from '@/lib/types';

const TEAM_COLORS = [
  '#F59E0B',
  '#3B82F6',
  '#EF4444',
  '#10B981',
  '#8B5CF6',
  '#EC4899',
  '#F97316',
  '#06B6D4',
];

function JoinAuctionInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, activeRoom, loading, leaveActiveRoom, refreshSession } = useAuth();

  const initialCode = searchParams.get('code') || '';
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [roomPreview, setRoomPreview] = useState<RoomSnapshot | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [role, setRole] = useState<ParticipantRole>('owner');
  const [password, setPassword] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [customTeamName, setCustomTeamName] = useState('');
  const [customTeamShortName, setCustomTeamShortName] = useState('');
  const [customTeamColor, setCustomTeamColor] = useState(TEAM_COLORS[0]);
  const [busy, setBusy] = useState(false);

  async function lookupRoom(targetCode: string) {
    const clean = targetCode.trim().toUpperCase();
    if (!clean) return;
    setLookupError(null);
    try {
      const res = await fetch(`/api/rooms/${clean}`, { cache: 'no-store' });
      const data = (await res.json()) as { snapshot?: RoomSnapshot; error?: string };
      if (!res.ok || !data.snapshot) {
        setRoomPreview(null);
        setLookupError(data.error || 'Auction room not found');
        return;
      }
      setRoomPreview(data.snapshot);
      if (data.snapshot.viewer.participant || data.snapshot.room.hostId === user?.id) {
        // Already in room, can jump straight in!
      } else if (data.snapshot.room.auctionType === 'ipl_2027') {
        const available = data.snapshot.teams.find((t) => !t.ownerUserId);
        setSelectedTeamId(available?.id || '');
      }
    } catch {
      setLookupError('Could not check room code');
    }
  }

  useEffect(() => {
    if (!initialCode || !user) return;
    let cancelled = false;
    (async () => {
      const clean = initialCode.trim().toUpperCase();
      try {
        const res = await fetch(`/api/rooms/${clean}`, { cache: 'no-store' });
        const data = (await res.json()) as { snapshot?: RoomSnapshot; error?: string };
        if (cancelled) return;
        if (!res.ok || !data.snapshot) {
          setRoomPreview(null);
          setLookupError(data.error || 'Auction room not found');
          return;
        }
        setRoomPreview(data.snapshot);
        if (
          !data.snapshot.viewer.participant &&
          data.snapshot.room.hostId !== user.id &&
          data.snapshot.room.auctionType === 'ipl_2027'
        ) {
          const available = data.snapshot.teams.find((t) => !t.ownerUserId);
          setSelectedTeamId(available?.id || '');
        }
      } catch {
        if (!cancelled) setLookupError('Could not check room code');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialCode, user]);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (!roomPreview) return;
    setBusy(true);
    setLookupError(null);
    try {
      // If user is already host or participant, just navigate
      if (
        roomPreview.room.hostId === user?.id ||
        roomPreview.viewer.participant
      ) {
        router.push(`/room/${roomPreview.room.code}`);
        return;
      }

      const res = await fetch(`/api/rooms/${roomPreview.room.code}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role,
          password: password || undefined,
          teamId:
            role === 'owner' && roomPreview.room.auctionType === 'ipl_2027'
              ? selectedTeamId
              : undefined,
          customTeamName:
            role === 'owner' && roomPreview.room.auctionType === 'custom'
              ? customTeamName
              : undefined,
          customTeamShortName:
            role === 'owner' && roomPreview.room.auctionType === 'custom'
              ? customTeamShortName
              : undefined,
          customTeamColor,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to join room');
      await refreshSession();
      router.push(`/room/${roomPreview.room.code}`);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Join failed');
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
              Sign In to Join an Auction
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Sign in or pick a Demo Owner account to claim a franchise.
            </p>
          </div>
          <AuthCard />
        </div>
      </div>
    );
  }

  const alreadyMember =
    roomPreview &&
    (roomPreview.room.hostId === user?.id || Boolean(roomPreview.viewer.participant));

  if (!loading && user && activeRoom && activeRoom.code !== code.trim().toUpperCase()) {
    return (
      <div className="stadium-bg flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-[#0D1424] p-6 text-center shadow-2xl">
          <h1 className="font-[family-name:var(--font-space)] text-xl font-bold text-white">
            Active Room Lock: {activeRoom.code}
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            You are currently in <strong>{activeRoom.name}</strong>. Please leave that room first
            before joining a different room.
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
    <div className="stadium-bg flex-1 py-12">
      <div className="mx-auto max-w-xl px-4 sm:px-6">
        <h1 className="font-[family-name:var(--font-space)] text-3xl font-extrabold text-white">
          Join Auction Room
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Enter the 6-character room code shared by your auction host.
        </p>

        <div className="mt-6 flex gap-2">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="ROOM CODE (e.g. IPL7X9)"
            maxLength={10}
            className="flex-1 rounded-xl border border-slate-700 bg-[#0D1424] px-4 py-3 font-mono text-base font-bold uppercase tracking-widest text-white outline-none focus:border-amber-500"
          />
          <button
            type="button"
            onClick={() => lookupRoom(code)}
            className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            <Search className="h-4 w-4" /> Find
          </button>
        </div>

        {lookupError && (
          <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {lookupError}
          </div>
        )}

        {roomPreview && (
          <form
            onSubmit={handleJoin}
            className="mt-6 space-y-5 rounded-2xl border border-slate-800 bg-[#0D1424] p-6 shadow-xl"
          >
            <div className="flex items-start justify-between border-b border-slate-800 pb-4">
              <div>
                <span className="font-mono text-xs font-bold text-amber-400">
                  ROOM {roomPreview.room.code}
                </span>
                <h2 className="mt-0.5 font-[family-name:var(--font-space)] text-xl font-bold text-white">
                  {roomPreview.room.name}
                </h2>
                <p className="text-xs text-slate-400">
                  {roomPreview.room.auctionType === 'ipl_2027'
                    ? 'IPL 2027 Franchise Auction'
                    : `Custom Auction • ${formatCurrencyLakhs(roomPreview.room.teamBudgetLakhs)} Budget`}{' '}
                  • Status: <span className="uppercase text-slate-200">{roomPreview.room.status}</span>
                </p>
              </div>
              <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-300">
                {roomPreview.teams.filter((t) => t.ownerUserId).length}/{roomPreview.room.maxTeams} Owners
              </span>
            </div>

            {alreadyMember ? (
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
              >
                Re-enter Room ({roomPreview.room.hostId === user?.id ? 'Host' : 'Member'})
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setRole('owner')}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-bold ${
                      role === 'owner'
                        ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                        : 'border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    <Users className="h-4 w-4" /> Team Owner
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('spectator')}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-bold ${
                      role === 'spectator'
                        ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                        : 'border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    <Eye className="h-4 w-4" /> Spectator
                  </button>
                </div>

                {roomPreview.room.hasPassword && (
                  <div>
                    <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-300">
                      <Lock className="h-3.5 w-3.5" /> Room Password
                    </label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter room password"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
                    />
                  </div>
                )}

                {role === 'owner' && roomPreview.room.auctionType === 'ipl_2027' && (
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-300">
                      Select Available IPL 2027 Franchise
                    </label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {roomPreview.teams.map((t) => {
                        const taken = Boolean(t.ownerUserId);
                        const active = selectedTeamId === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            disabled={taken}
                            onClick={() => setSelectedTeamId(t.id)}
                            className={`flex items-center justify-between rounded-xl border p-2.5 text-left transition ${
                              taken
                                ? 'cursor-not-allowed border-slate-800/50 bg-slate-950/40 opacity-45'
                                : active
                                ? 'border-amber-500 bg-amber-500/15'
                                : 'border-slate-800 bg-slate-950 hover:border-slate-600'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <TeamLogo shortName={t.shortName} primaryColor={t.primaryColor} size="sm" />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-white">{t.shortName}</p>
                                <p className="truncate text-[10px] text-slate-400">
                                  {taken ? 'Claimed' : `${t.playersCount}/25 Squad`}
                                </p>
                              </div>
                            </div>
                            <span className="font-mono text-xs font-bold text-amber-300">
                              {formatCurrencyLakhs(t.remainingPurseLakhs)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {role === 'owner' && roomPreview.room.auctionType === 'custom' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-3">
                      <div className="col-span-2">
                        <label className="mb-1 block text-xs text-slate-300">Team Name</label>
                        <input
                          required
                          value={customTeamName}
                          onChange={(e) => setCustomTeamName(e.target.value)}
                          placeholder="e.g. Royal Strikers"
                          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-slate-300">Code</label>
                        <input
                          required
                          maxLength={4}
                          value={customTeamShortName}
                          onChange={(e) => setCustomTeamShortName(e.target.value.toUpperCase())}
                          placeholder="RST"
                          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 font-mono text-sm uppercase text-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs text-slate-300">Team Color</label>
                      <div className="flex gap-2">
                        {TEAM_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setCustomTeamColor(c)}
                            className={`h-7 w-7 rounded-full border-2 ${
                              customTeamColor === c ? 'border-white scale-110' : 'border-transparent'
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    busy ||
                    (role === 'owner' &&
                      roomPreview.room.auctionType === 'ipl_2027' &&
                      !selectedTeamId)
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 py-3.5 text-sm font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50"
                >
                  {busy ? 'Joining Room...' : 'Enter Auction Arena'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </>
            )}
          </form>
        )}
      </div>
    </div>
  );
}

export default function JoinAuctionPage() {
  return (
    <Suspense fallback={<div className="flex-1 bg-[#070B14]" />}>
      <JoinAuctionInner />
    </Suspense>
  );
}
