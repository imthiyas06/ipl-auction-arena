'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FastForward,
  Gavel,
  Layers,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trash2,
  Undo2,
  XCircle,
} from 'lucide-react';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { TeamLogo } from '@/components/TeamLogo';
import {
  calculateNextMinBidLakhs,
  formatCurrencyLakhs,
  getBidIncrementLakhs,
  getCountryFlag,
  getRoleBadgeColors,
  validateTeamBid,
} from '@/lib/auction-rules';
import type { RoomSnapshot } from '@/lib/types';
import { CategoryQueuePanel } from './CategoryQueuePanel';

interface LiveAuctionStageProps {
  snapshot: RoomSnapshot;
  serverOffsetMs: number;
  isHost: boolean;
  busy: boolean;
  actionError: string | null;
  onRefresh: () => Promise<void>;
  onPlaceBid: (amountLakhs?: number) => Promise<void>;
  onHostAction: (action: string, extra?: Record<string, unknown>) => Promise<void>;
}

export function LiveAuctionStage({
  snapshot,
  serverOffsetMs,
  isHost,
  busy,
  actionError,
  onRefresh,
  onPlaceBid,
  onHostAction,
}: LiveAuctionStageProps) {
  const { room, currentPlayer, currentBids, teams, participants, queue, viewer } = snapshot;
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [confirmUndo, setConfirmUndo] = useState(false);
  const [showHostOrganizer, setShowHostOrganizer] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 100);
    return () => clearInterval(id);
  }, []);

  const serverNow = nowMs + serverOffsetMs;
  let remainingSec = room.timerDurationSec;
  if (room.biddingStatus === 'bidding' && room.timerEndsAt) {
    remainingSec = Math.max(0, (new Date(room.timerEndsAt).getTime() - serverNow) / 1000);
  } else if (room.biddingStatus === 'paused' && room.timerRemainingMs != null) {
    remainingSec = Math.max(0, room.timerRemainingMs / 1000);
  } else if (room.biddingStatus === 'idle') {
    remainingSec = room.timerDurationSec;
  } else {
    remainingSec = 0;
  }

  const timerPct = Math.min(100, Math.max(0, (remainingSec / room.timerDurationSec) * 100));
  const highestTeam = teams.find((t) => t.id === room.currentBidderTeamId) || null;
  const previousTeam = teams.find((t) => t.id === room.previousBidderTeamId) || null;
  const myTeam = viewer.myTeam;

  const queuedLeft = queue.filter((q) => q.status === 'queued').length;
  const unsoldCount = queue.filter((q) => q.status === 'unsold' || q.status === 'skipped').length;

  const nextMinBid = currentPlayer
    ? calculateNextMinBidLakhs(
        room.currentBidLakhs,
        currentPlayer.basePriceLakhs,
        room.minBidIncrementLakhs,
        room.bidIncrementBrackets,
        room.enforceRules
      )
    : 0;

  const currentIncrement = currentPlayer
    ? getBidIncrementLakhs(
        room.currentBidLakhs,
        room.minBidIncrementLakhs,
        room.bidIncrementBrackets,
        room.enforceRules
      )
    : 0;

  const bidCheck =
    myTeam && currentPlayer
      ? validateTeamBid({
          room,
          team: myTeam,
          player: currentPlayer,
          requestedAmountLakhs: nextMinBid,
          nowMs: serverNow,
        })
      : null;

  return (
    <div className="space-y-5">
      {actionError && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
          {actionError}
        </div>
      )}

      {/* Main 3-Part Live Stage */}
      {!currentPlayer ? (
        <div className="rounded-2xl border border-slate-800 bg-[#0D1424] p-10 text-center">
          <Gavel className="mx-auto h-10 w-10 text-amber-400" />
          <h2 className="mt-3 font-[family-name:var(--font-space)] text-2xl font-bold text-white">
            {room.status === 'completed'
              ? 'Auction Completed'
              : queuedLeft > 0
              ? 'Ready for Next Player'
              : 'All Queued Players Processed'}
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            {queuedLeft} queued • {unsoldCount} unsold/skipped
          </p>
          {isHost && (
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {queuedLeft > 0 && (
                <button
                  disabled={busy}
                  onClick={() => onHostAction('introduce_player')}
                  className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
                >
                  Introduce Next Player
                </button>
              )}
              {unsoldCount > 0 && (
                <button
                  disabled={busy}
                  onClick={async () => {
                    await fetch(`/api/rooms/${room.code}/queue`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ action: 'reset_unsold' }),
                    });
                    await onHostAction('introduce_player');
                  }}
                  className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-5 py-2.5 text-sm font-bold text-amber-300 hover:bg-amber-500/20"
                >
                  Bring Back Unsold Pool ({unsoldCount})
                </button>
              )}
              {room.lastSaleId && (
                <button
                  disabled={busy}
                  onClick={() => setConfirmUndo(true)}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800"
                >
                  Undo Last Sale
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* SECTION A: CURRENT PLAYER */}
          <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#0D1424] p-5 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex flex-wrap items-center gap-2">
                {currentPlayer.isLegend ? (
                  <span className="rounded-lg bg-amber-500/20 px-2.5 py-1 font-mono text-xs font-extrabold text-amber-300">
                    ★ IPL LEGEND
                  </span>
                ) : currentPlayer.isRetained ? (
                  <span className="rounded-lg bg-sky-500/20 px-2.5 py-1 font-mono text-xs font-bold text-sky-300">
                    RETAINED • {currentPlayer.retainedTeam}
                  </span>
                ) : (
                  <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 font-mono text-xs font-bold text-amber-300">
                    SET {currentPlayer.setCode}
                  </span>
                )}
                <span
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${getRoleBadgeColors(
                    currentPlayer.role
                  )}`}
                >
                  {currentPlayer.role}
                </span>
              </div>
              <span className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-300">
                {currentPlayer.cappedStatus} • {currentPlayer.isOverseas ? 'Overseas' : 'Indian'}
              </span>
            </div>

            <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row sm:items-start">
              <PlayerAvatar
                key={currentPlayer.id}
                name={currentPlayer.fullName}
                role={currentPlayer.role}
                photoUrl={currentPlayer.photoUrl}
                size="lg"
              />

              <div className="flex-1 text-center sm:text-left">
                <h2 className="font-[family-name:var(--font-space)] text-2xl font-extrabold text-white sm:text-3xl">
                  {currentPlayer.fullName}
                </h2>
                <p className="mt-1 text-sm text-slate-300">
                  <span className="mr-1.5 text-base">{getCountryFlag(currentPlayer.country)}</span>
                  {currentPlayer.country}
                  {currentPlayer.age ? ` • ${currentPlayer.age} yrs` : ''}
                  {currentPlayer.previousTeam ? ` • Prev: ${currentPlayer.previousTeam}` : ''}
                </p>

                <div className="mt-4 grid grid-cols-2 gap-2.5 text-left text-xs">
                  <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
                    <p className="text-slate-400">Base Reserve Price</p>
                    <p className="mt-0.5 font-mono text-base font-extrabold text-amber-300">
                      {formatCurrencyLakhs(currentPlayer.basePriceLakhs)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
                    <p className="text-slate-400">Current Highest Bid</p>
                    <p className="mt-0.5 font-mono text-base font-extrabold text-emerald-400">
                      {room.currentBidLakhs > 0
                        ? formatCurrencyLakhs(room.currentBidLakhs)
                        : 'Opening Soon'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
                    <p className="text-slate-400">Batting</p>
                    <p className="mt-0.5 font-semibold text-white">
                      {currentPlayer.battingStyle || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
                    <p className="text-slate-400">Bowling</p>
                    <p className="mt-0.5 truncate font-semibold text-white">
                      {currentPlayer.bowlingStyle || '—'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* IPL-Only Career Stats */}
            <div className="mt-5 rounded-xl border border-slate-800/90 bg-slate-950/75 p-3.5">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                IPL Career Stats
              </p>
              <div className="grid grid-cols-3 gap-2 text-center text-xs sm:grid-cols-6">
                <div>
                  <p className="text-[10px] text-slate-400">IPL Mat</p>
                  <p className="font-mono font-bold text-white">{currentPlayer.stats.iplMatches || 0}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400">Runs</p>
                  <p className="font-mono font-bold text-white">{currentPlayer.stats.runs ?? 'None'}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400">Bat Avg</p>
                  <p className="font-mono font-bold text-white">
                    {currentPlayer.stats.battingAverage ?? 'None'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400">Strike Rate</p>
                  <p className="font-mono font-bold text-white">
                    {currentPlayer.stats.strikeRate ?? 'None'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400">Wickets</p>
                  <p className="font-mono font-bold text-white">
                    {currentPlayer.stats.wickets ?? 'None'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400">Economy</p>
                  <p className="font-mono font-bold text-white">
                    {currentPlayer.stats.bowlingEconomy ?? 'None'}
                  </p>
                </div>
              </div>
            </div>

            {/* SOLD / UNSOLD Overlay */}
            {room.biddingStatus === 'sold' && highestTeam && (
              <div className="animate-gavel-pop absolute inset-0 z-20 flex flex-col items-center justify-center bg-emerald-950/90 p-6 text-center backdrop-blur-sm">
                <CheckCircle2 className="h-14 w-14 text-emerald-400" />
                <span className="mt-2 rounded-full bg-emerald-500/20 px-4 py-1 font-mono text-xs font-extrabold uppercase tracking-widest text-emerald-300">
                  SOLD!
                </span>
                <h3 className="mt-2 font-[family-name:var(--font-space)] text-3xl font-extrabold text-white">
                  {currentPlayer.fullName}
                </h3>
                <div className="mt-3 flex items-center gap-3 rounded-2xl border border-emerald-500/40 bg-slate-950/80 px-5 py-3">
                  <TeamLogo
                    shortName={highestTeam.shortName}
                    primaryColor={highestTeam.primaryColor}
                    size="md"
                  />
                  <div className="text-left">
                    <p className="text-xs text-slate-400">Winning Franchise</p>
                    <p className="text-base font-bold text-white">{highestTeam.name}</p>
                  </div>
                  <div className="ml-4 text-right">
                    <p className="text-xs text-slate-400">Final Price</p>
                    <p className="font-mono text-xl font-extrabold text-emerald-400">
                      {formatCurrencyLakhs(room.currentBidLakhs)}
                    </p>
                  </div>
                </div>
                {isHost && (
                  <div className="mt-5 flex gap-3">
                    <button
                      disabled={busy}
                      onClick={() => onHostAction('introduce_player')}
                      className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
                    >
                      Continue to Next Player →
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => setConfirmUndo(true)}
                      className="rounded-xl border border-red-400/50 bg-red-500/15 px-4 py-2.5 text-xs font-bold text-red-200 hover:bg-red-500/25"
                    >
                      Undo Sale
                    </button>
                  </div>
                )}
              </div>
            )}

            {room.biddingStatus === 'unsold' && (
              <div className="animate-gavel-pop absolute inset-0 z-20 flex flex-col items-center justify-center bg-red-950/90 p-6 text-center backdrop-blur-sm">
                <XCircle className="h-14 w-14 text-red-400" />
                <span className="mt-2 rounded-full bg-red-500/20 px-4 py-1 font-mono text-xs font-extrabold uppercase tracking-widest text-red-300">
                  UNSOLD
                </span>
                <h3 className="mt-2 font-[family-name:var(--font-space)] text-3xl font-extrabold text-white">
                  {currentPlayer.fullName}
                </h3>
                <p className="mt-1 text-sm text-red-200/80">
                  Base Price {formatCurrencyLakhs(currentPlayer.basePriceLakhs)} • No bids placed
                </p>
                {isHost && (
                  <button
                    disabled={busy}
                    onClick={() => onHostAction('introduce_player')}
                    className="mt-5 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
                  >
                    Continue to Next Player →
                  </button>
                )}
              </div>
            )}
          </div>

          {/* SECTION B: LIVE BIDDING & CONTROLS */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-[#0D1424] p-5 lg:col-span-6">
            <div>
              {/* Server-Authoritative Countdown Bar */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/90 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock
                      className={`h-4 w-4 ${
                        remainingSec <= 5 && room.biddingStatus === 'bidding'
                          ? 'text-red-400 animate-pulse'
                          : 'text-amber-400'
                      }`}
                    />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      {room.biddingStatus === 'bidding'
                        ? 'Bidding Live'
                        : room.biddingStatus === 'paused'
                        ? 'Auction Paused'
                        : room.biddingStatus === 'idle'
                        ? 'Waiting for Host to Start Bidding'
                        : room.biddingStatus.toUpperCase()}
                    </span>
                  </div>
                  <span
                    className={`font-mono text-2xl font-extrabold ${
                      remainingSec <= 5 && room.biddingStatus === 'bidding'
                        ? 'text-red-400'
                        : 'text-white'
                    }`}
                  >
                    {remainingSec.toFixed(1)}s
                  </span>
                </div>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all duration-100 ${
                      remainingSec <= 5 ? 'bg-red-500' : 'bg-gradient-to-r from-amber-400 to-orange-500'
                    }`}
                    style={{ width: `${timerPct}%` }}
                  />
                </div>
              </div>

              {/* Highest Bidder & Last Bidder */}
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Current Highest Bidder
                  </p>
                  {highestTeam ? (
                    <div className="mt-2 flex items-center gap-2.5">
                      <TeamLogo
                        shortName={highestTeam.shortName}
                        primaryColor={highestTeam.primaryColor}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-white">{highestTeam.name}</p>
                        <p className="font-mono text-sm font-extrabold text-amber-300">
                          {formatCurrencyLakhs(room.currentBidLakhs)}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-slate-500">No bids yet</p>
                  )}
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Previous / Last Bidder
                  </p>
                  {previousTeam ? (
                    <div className="mt-2 flex items-center gap-2.5">
                      <TeamLogo
                        shortName={previousTeam.shortName}
                        primaryColor={previousTeam.primaryColor}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-200">
                          {previousTeam.name}
                        </p>
                        <p className="text-[11px] text-slate-400">Outbid</p>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-slate-500">—</p>
                  )}
                </div>
              </div>

              {/* Team Owner BID CTA */}
              {myTeam && viewer.participant?.role === 'owner' && (
                <div className="mt-4 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 to-slate-950 p-4">
                  <div className="mb-2.5 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">
                      Your Team: <strong className="text-amber-300">{myTeam.shortName}</strong> • Purse{' '}
                      <span className="font-mono text-emerald-300">
                        {formatCurrencyLakhs(myTeam.remainingPurseLakhs)}
                      </span>
                    </span>
                    <span className="text-slate-400">
                      Squad {myTeam.playersCount}/{room.maxSquadSize} • OS {myTeam.overseasCount}/
                      {room.maxOverseasPlayers}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={busy || !bidCheck?.valid}
                    onClick={() => onPlaceBid(nextMinBid)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 py-4 text-base font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition active:scale-[0.99] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Gavel className="h-5 w-5" />
                    {room.currentBidLakhs === 0
                      ? `OPEN BID • ${formatCurrencyLakhs(nextMinBid)}`
                      : `BID ${formatCurrencyLakhs(nextMinBid)} (+${formatCurrencyLakhs(currentIncrement)})`}
                  </button>

                  {bidCheck && !bidCheck.valid && (
                    <p className="mt-2 text-center text-xs font-medium text-amber-300/90">
                      {bidCheck.reason}
                    </p>
                  )}
                </div>
              )}

              {/* Host Command Deck */}
              {isHost && (
                <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-950/90 p-3.5">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                      Host Auctioneer Controls
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onHostAction('toggle_auto_bid')}
                      className={`flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                        room.autoBidEnabled
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      <Sparkles className="h-3 w-3" />
                      Auto-Bid: {room.autoBidEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {room.biddingStatus === 'idle' && (
                      <button
                        disabled={busy}
                        onClick={() => onHostAction('start_bidding')}
                        className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" /> Start Bidding
                      </button>
                    )}

                    {room.biddingStatus === 'bidding' && (
                      <button
                        disabled={busy}
                        onClick={() => onHostAction('pause')}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/20 py-2.5 text-xs font-bold text-amber-300 hover:bg-amber-500/30"
                      >
                        <Pause className="h-3.5 w-3.5" /> Pause
                      </button>
                    )}

                    {room.biddingStatus === 'paused' && (
                      <button
                        disabled={busy}
                        onClick={() => onHostAction('resume')}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" /> Resume
                      </button>
                    )}

                    <button
                      disabled={busy || room.biddingStatus !== 'bidding'}
                      onClick={() => onHostAction('reset_timer')}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Reset Timer
                    </button>

                    <button
                      disabled={busy || !highestTeam || room.biddingStatus === 'sold'}
                      onClick={() => onHostAction('declare_sold')}
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Declare SOLD
                    </button>

                    <button
                      disabled={busy || Boolean(highestTeam) || room.biddingStatus === 'unsold'}
                      onClick={() => onHostAction('declare_unsold')}
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-red-600/80 py-2.5 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-40"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Declare UNSOLD
                    </button>

                    <button
                      disabled={busy}
                      onClick={() => onHostAction('skip_player')}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 py-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                    >
                      <SkipForward className="h-3.5 w-3.5" /> Skip
                    </button>

                    <button
                      disabled={busy}
                      onClick={() => onHostAction('introduce_player')}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                    >
                      <FastForward className="h-3.5 w-3.5" /> Next Player
                    </button>

                    {room.lastSaleId && (
                      <button
                        disabled={busy}
                        onClick={() => setConfirmUndo(true)}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 py-2.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
                      >
                        <Undo2 className="h-3.5 w-3.5" /> Undo Sale
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Bid History Feed */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Live Bid History
                </span>
                <span className="text-[11px] text-slate-500">{currentBids.length} bids</span>
              </div>
              {currentBids.length === 0 ? (
                <p className="py-3 text-center text-xs text-slate-500">
                  Waiting for opening bid at {formatCurrencyLakhs(currentPlayer.basePriceLakhs)}
                </p>
              ) : (
                <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                  {currentBids.map((b, i) => (
                    <div
                      key={b.id}
                      className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                        i === 0
                          ? 'border border-amber-500/30 bg-amber-500/10 text-white'
                          : 'bg-slate-900/60 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: b.teamPrimaryColor }}
                        />
                        <span className="font-bold">{b.teamShortName}</span>
                        {b.isAutoBid && (
                          <span className="rounded bg-slate-800 px-1 text-[9px] text-slate-400">
                            AUTO
                          </span>
                        )}
                      </div>
                      <span className="font-mono font-bold text-amber-300">
                        {formatCurrencyLakhs(b.amountLakhs)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION C: ALL TEAMS LIVE PURSES STRIP */}
      <div className="rounded-2xl border border-slate-800 bg-[#0D1424] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Franchise Purses & Slots Live
          </h3>
          <span className="text-xs text-slate-500">
            {queuedLeft} Remaining in Queue
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {teams.map((t) => {
            const isHighest = t.id === room.currentBidderTeamId;
            const isMine = t.id === myTeam?.id;
            return (
              <div
                key={t.id}
                className={`rounded-xl border p-2.5 transition ${
                  isHighest
                    ? 'border-amber-400 bg-amber-500/15 shadow-lg shadow-amber-500/10'
                    : isMine
                    ? 'border-sky-500/50 bg-sky-500/10'
                    : 'border-slate-800 bg-slate-950/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <TeamLogo shortName={t.shortName} primaryColor={t.primaryColor} size="xs" />
                    <span className="truncate text-xs font-bold text-white">{t.shortName}</span>
                  </div>
                  {isHighest && (
                    <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950">
                      BIDDING
                    </span>
                  )}
                </div>
                <div className="mt-2 flex items-baseline justify-between text-[11px]">
                  <span className="font-mono font-bold text-emerald-300">
                    {formatCurrencyLakhs(t.remainingPurseLakhs)}
                  </span>
                  <span className="text-slate-400">
                    {t.playersCount}/{room.maxSquadSize} • OS {t.overseasCount}/{room.maxOverseasPlayers}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Host Live Category Drag-and-Drop & Owner Removal Controls */}
      {isHost && (
        <div className="rounded-2xl border border-slate-800 bg-[#0D1424] p-4">
          <button
            type="button"
            onClick={() => setShowHostOrganizer((v) => !v)}
            className="flex w-full items-center justify-between text-left"
          >
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-amber-400" />
              <span className="font-[family-name:var(--font-space)] text-sm font-bold text-white">
                Host Category Order, Queue & Team Management
              </span>
            </div>
            <span className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-semibold text-amber-300">
              {showHostOrganizer ? 'Hide Panel' : 'Choose Category / Manage Room'}
            </span>
          </button>

          {showHostOrganizer && (
            <div className="mt-4 grid gap-6 border-t border-slate-800 pt-4 lg:grid-cols-2">
              <CategoryQueuePanel
                roomCode={room.code}
                queue={queue}
                isHost={isHost}
                isLiveMode={true}
                onRefresh={onRefresh}
                onIntroducePlayer={async (queueId) => {
                  await onHostAction('introduce_player', { queueId });
                }}
              />

              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Joined Owners & Teams (Remove Any Owner)
                </p>
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {participants
                    .filter((p) => p.role !== 'host')
                    .map((p) => {
                      const pTeam = teams.find((t) => t.id === p.teamId);
                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {pTeam && (
                              <TeamLogo
                                shortName={pTeam.shortName}
                                primaryColor={pTeam.primaryColor}
                                size="xs"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="truncate font-bold text-white">{p.displayName}</p>
                              <p className="text-[10px] text-slate-400">
                                {p.role.toUpperCase()} {pTeam ? `• ${pTeam.name}` : ''}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              await fetch(`/api/rooms/${room.code}/participants`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  participantId: p.id,
                                  action: 'remove_participant',
                                }),
                              });
                              await onRefresh();
                            }}
                            className="flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] font-semibold text-red-300 hover:bg-red-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Remove
                          </button>
                        </div>
                      );
                    })}
                  {participants.filter((p) => p.role !== 'host').length === 0 && (
                    <p className="text-xs text-slate-500">No joined owners or spectators.</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Confirmation Modal for Undo Last Sale */}
      {confirmUndo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-[#0D1424] p-6">
            <div className="flex items-center gap-3 text-amber-400">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h3 className="font-[family-name:var(--font-space)] text-lg font-bold text-white">
                Confirm Auction Correction
              </h3>
            </div>
            <p className="mt-3 text-sm text-slate-300">
              This will revert the last completed sale, refund the winning team&apos;s purse, remove
              the player from their squad, and place that player back on the auction block.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmUndo(false)}
                className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setConfirmUndo(false);
                  await onHostAction('undo_last_sale');
                }}
                className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Yes, Undo Last Sale
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
