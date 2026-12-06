'use client';

import { Suspense, use, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BarChart3,
  Gavel,
  History,
  LogOut,
  QrCode,
  RefreshCw,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { AuthCard } from '@/components/AuthCard';
import { useAuth } from '@/components/AuthProvider';
import { HistoryTab } from '@/components/room/HistoryTab';
import { InviteQrCard } from '@/components/room/InviteQrCard';
import { LeaderboardTab } from '@/components/room/LeaderboardTab';
import { LiveAuctionStage } from '@/components/room/LiveAuctionStage';
import { TeamDashboardTab } from '@/components/room/TeamDashboardTab';
import { WaitingLobby } from '@/components/room/WaitingLobby';
import { playBidSound, playSoldSound, playUnsoldSound } from '@/lib/sound';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import type { RoomSnapshot } from '@/lib/types';

type TabKey = 'stage' | 'team' | 'leaderboard' | 'history';

function AuctionRoomInner({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const cleanCode = code.toUpperCase();
  const router = useRouter();
  const {
    user,
    activeRoom,
    storageMode,
    supabaseConfig,
    loading: authLoading,
    leaveActiveRoom,
    refreshSession,
  } = useAuth();

  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<TabKey>('stage');
  const [muted, setMuted] = useState(false);
  const [connected, setConnected] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [confirmLeaveModal, setConfirmLeaveModal] = useState(false);

  const prevBidRef = useRef<number>(0);
  const prevStatusRef = useRef<string>('idle');

  const userId = user?.id;
  const activeRoomCode = activeRoom?.code;

  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await fetch(`/api/rooms/${cleanCode}`, { cache: 'no-store' });
      const data = (await res.json()) as { snapshot?: RoomSnapshot; error?: string };
      if (!res.ok || !data.snapshot) {
        setError(data.error || 'Auction room not found');
        return;
      }

      const snap = data.snapshot;
      const offset = new Date(snap.serverTime).getTime() - Date.now();
      setServerOffsetMs(offset);

      // Trigger optional sound cues on real transitions
      if (snap.room.currentBidLakhs > prevBidRef.current && prevBidRef.current >= 0) {
        if (prevBidRef.current !== 0 || snap.room.currentBidLakhs > 0) {
          playBidSound(muted);
        }
      }
      if (snap.room.biddingStatus === 'sold' && prevStatusRef.current !== 'sold') {
        playSoldSound(muted);
      } else if (snap.room.biddingStatus === 'unsold' && prevStatusRef.current !== 'unsold') {
        playUnsoldSound(muted);
      }
      prevBidRef.current = snap.room.currentBidLakhs;
      prevStatusRef.current = snap.room.biddingStatus;

      setSnapshot(snap);
      setError(null);
      if (
        activeRoomCode === cleanCode &&
        (snap.room.status === 'completed' ||
          (userId && snap.room.hostId !== userId && !snap.viewer.participant))
      ) {
        refreshSession().catch(() => {});
      }
    } catch {
      setError('Connection error — retrying');
    } finally {
      setLoading(false);
    }
  }, [activeRoomCode, cleanCode, muted, refreshSession, userId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await fetchSnapshot();
      await refreshSession();
      if (cancelled) return;
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchSnapshot, refreshSession, user?.id]);

  const snapshotRoomId = snapshot?.room.id;
  const autoBidEnabled = snapshot?.room.autoBidEnabled;
  const biddingStatus = snapshot?.room.biddingStatus;
  const currentBidLakhs = snapshot?.room.currentBidLakhs;
  const roomHostId = snapshot?.room.hostId;
  const roomStatus = snapshot?.room.status;
  const isViewerInActiveRoom = Boolean(
    user &&
      snapshot &&
      snapshot.room.status !== 'completed' &&
      (snapshot.room.hostId === user.id || snapshot.viewer.participant)
  );

  // Warn before closing tab/window while inside an active auction room
  useEffect(() => {
    if (!isViewerInActiveRoom) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isViewerInActiveRoom]);

  // Real-time subscription (Supabase Realtime OR Local SSE + reconnect fallback)
  useEffect(() => {
    if (!snapshotRoomId) return;

    if (storageMode === 'supabase') {
      const supabase = createSupabaseBrowserClient(supabaseConfig);
      const isFallbackCookieUser = user?.authMode === 'local';
      let channelCleanup: (() => void) | undefined;

      if (supabase && !isFallbackCookieUser) {
        const channel = supabase
          .channel(`room-${snapshotRoomId}`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'auction_rooms', filter: `id=eq.${snapshotRoomId}` },
            () => fetchSnapshot()
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'bids', filter: `room_id=eq.${snapshotRoomId}` },
            () => fetchSnapshot()
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'teams', filter: `room_id=eq.${snapshotRoomId}` },
            () => fetchSnapshot()
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'auction_queue', filter: `room_id=eq.${snapshotRoomId}` },
            () => fetchSnapshot()
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'purchases', filter: `room_id=eq.${snapshotRoomId}` },
            () => fetchSnapshot()
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'room_participants', filter: `room_id=eq.${snapshotRoomId}` },
            () => fetchSnapshot()
          )
          .subscribe((status) => {
            setConnected(status === 'SUBSCRIBED');
          });

        channelCleanup = () => {
          supabase.removeChannel(channel);
        };
      }

      // Polling fallback if running via signed guest cookie (auth.uid() = null for RLS Realtime)
      // or before browser Supabase client config resolves
      const pollInterval =
        !supabase || isFallbackCookieUser
          ? setInterval(() => {
              fetchSnapshot();
            }, 2500)
          : null;

      const onFocus = () => fetchSnapshot();
      window.addEventListener('focus', onFocus);

      return () => {
        channelCleanup?.();
        if (pollInterval) clearInterval(pollInterval);
        window.removeEventListener('focus', onFocus);
      };
    }

    if (storageMode !== 'local') {
      return;
    }

    const es = new EventSource(`/api/rooms/${cleanCode}/events`);
    es.addEventListener('connected', () => setConnected(true));
    es.addEventListener('sync', () => {
      fetchSnapshot();
    });
    es.onerror = () => {
      setConnected(false);
    };

    const onFocus = () => fetchSnapshot();
    window.addEventListener('focus', onFocus);

    return () => {
      es.close();
      window.removeEventListener('focus', onFocus);
    };
  }, [cleanCode, fetchSnapshot, snapshotRoomId, storageMode, supabaseConfig, user?.authMode]);

  // Host-driven optional Auto-Bid pulse when enabled
  useEffect(() => {
    const isHost = user?.id === roomHostId;
    if (
      !isHost ||
      !autoBidEnabled ||
      roomStatus !== 'live' ||
      biddingStatus !== 'bidding'
    ) {
      return;
    }

    const t = setTimeout(() => {
      fetch(`/api/rooms/${cleanCode}/autobid`, { method: 'POST' }).catch(() => {});
    }, 1800);

    return () => clearTimeout(t);
  }, [
    cleanCode,
    autoBidEnabled,
    biddingStatus,
    currentBidLakhs,
    roomHostId,
    roomStatus,
    user?.id,
  ]);

  async function handleHostAction(action: string, extra?: Record<string, unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/rooms/${cleanCode}/host`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = (await res.json()) as { snapshot?: RoomSnapshot; error?: string };
      if (!res.ok) throw new Error(data.error || 'Action failed');
      if (data.snapshot) setSnapshot(data.snapshot);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Host action failed');
    } finally {
      setBusy(false);
    }
  }

  async function handlePlaceBid(amountLakhs?: number) {
    if (!snapshot?.viewer.myTeam) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/rooms/${cleanCode}/bid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId: snapshot.viewer.myTeam.id, amountLakhs }),
      });
      const data = (await res.json()) as { snapshot?: RoomSnapshot; error?: string };
      if (!res.ok) throw new Error(data.error || 'Bid rejected');
      if (data.snapshot) setSnapshot(data.snapshot);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Bid rejected');
    } finally {
      setBusy(false);
    }
  }

  if (loading || authLoading) {
    return (
      <div className="stadium-bg flex flex-1 items-center justify-center py-20 text-sm text-slate-400">
        Connecting to Auction Room {cleanCode}...
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="stadium-bg flex flex-1 flex-col items-center justify-center px-4 py-20 text-center">
        <p className="text-lg font-bold text-red-400">{error || 'Room not found'}</p>
        <Link
          href="/join"
          className="mt-4 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950"
        >
          Back to Join Auction
        </Link>
      </div>
    );
  }

  // If not signed in, prompt inline auth so invite links work seamlessly
  if (!user) {
    return (
      <div className="stadium-bg flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md space-y-4">
          <div className="text-center">
            <span className="font-mono text-xs font-bold text-amber-400">ROOM {cleanCode}</span>
            <h1 className="mt-1 font-[family-name:var(--font-space)] text-2xl font-bold text-white">
              {snapshot.room.name}
            </h1>
            <p className="mt-1 text-xs text-slate-400">Sign in to enter this auction room.</p>
          </div>
          <AuthCard onSuccess={() => fetchSnapshot()} />
        </div>
      </div>
    );
  }

  const isHost = snapshot.room.hostId === user.id;
  const isMember = isHost || Boolean(snapshot.viewer.participant);
  const isLiveSynced = connected || (storageMode === 'supabase' && user.authMode === 'local');

  if (!isMember) {
    return (
      <div className="stadium-bg flex flex-1 flex-col items-center justify-center px-4 py-16 text-center">
        <span className="font-mono text-xs font-bold text-amber-400">INVITE CODE {cleanCode}</span>
        <h1 className="mt-1 font-[family-name:var(--font-space)] text-3xl font-extrabold text-white">
          {snapshot.room.name}
        </h1>
        <p className="mt-2 max-w-md text-sm text-slate-400">
          Select your franchise or join as a spectator to participate in this room.
        </p>
        <Link
          href={`/join?code=${cleanCode}`}
          className="mt-6 rounded-xl bg-amber-500 px-6 py-3 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
        >
          Select Team & Join Room →
        </Link>
      </div>
    );
  }

  return (
    <div className="stadium-bg flex-1 py-6">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Top Room Header Bar */}
        <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0D1424]/95 px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 font-mono text-xs font-extrabold text-amber-300">
              {snapshot.room.code}
            </span>
            <h1 className="font-[family-name:var(--font-space)] text-base font-bold text-white sm:text-lg">
              {snapshot.room.name}
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                snapshot.room.status === 'live'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : snapshot.room.status === 'paused'
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {snapshot.room.status}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                isLiveSynced
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              <Wifi className="h-3 w-3" />
              {isLiveSynced ? 'Live Sync' : 'Syncing'}
            </span>
            <button
              onClick={() => setShowInviteModal(true)}
              className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-300 hover:bg-amber-500/25"
              title="Show QR code and share link"
            >
              <QrCode className="h-3.5 w-3.5" /> Invite QR
            </button>
            <button
              onClick={() => fetchSnapshot()}
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
              title="Refresh room state"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              onClick={() => setMuted((m) => !m)}
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
              title={muted ? 'Unmute sounds' : 'Mute sounds'}
            >
              {muted ? <VolumeX className="h-4 w-4 text-slate-500" /> : <Volume2 className="h-4 w-4 text-amber-400" />}
            </button>
            <button
              disabled={busy}
              onClick={() => setConfirmLeaveModal(true)}
              className="flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs font-bold text-red-300 hover:bg-red-500/25"
            >
              <LogOut className="h-3.5 w-3.5" /> {isHost ? 'Close & Leave' : 'Leave Room'}
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="no-print mb-5 flex flex-wrap gap-2">
          {[
            { id: 'stage', label: snapshot.room.status === 'waiting' ? 'Lobby & Queue' : 'Live Auction', icon: Gavel },
            { id: 'team', label: 'Team Dashboard', icon: Users },
            { id: 'leaderboard', label: 'Leaderboard & Compare', icon: BarChart3 },
            { id: 'history', label: 'Auction History', icon: History },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as TabKey)}
                className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                  active
                    ? 'bg-amber-500 text-slate-950'
                    : 'border border-slate-800 bg-[#0D1424] text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Active View */}
        {tab === 'stage' &&
          (snapshot.room.status === 'waiting' ? (
            <WaitingLobby
              snapshot={snapshot}
              isHost={isHost}
              onRefresh={fetchSnapshot}
              onHostAction={handleHostAction}
            />
          ) : (
            <LiveAuctionStage
              snapshot={snapshot}
              serverOffsetMs={serverOffsetMs}
              isHost={isHost}
              busy={busy}
              actionError={actionError}
              onRefresh={fetchSnapshot}
              onPlaceBid={handlePlaceBid}
              onHostAction={handleHostAction}
            />
          ))}

        {tab === 'team' && <TeamDashboardTab snapshot={snapshot} onRefresh={fetchSnapshot} />}
        {tab === 'leaderboard' && <LeaderboardTab snapshot={snapshot} />}
        {tab === 'history' && <HistoryTab snapshot={snapshot} />}
      </div>

      {/* Invite QR Code Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-2xl border border-slate-700 bg-[#0D1424] p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-[family-name:var(--font-space)] text-lg font-bold text-white">
                Invite Owners & Spectators
              </h3>
              <button
                onClick={() => setShowInviteModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <InviteQrCard roomCode={snapshot.room.code} />
          </div>
        </div>
      )}

      {/* Mandatory Leave Confirmation Modal */}
      {confirmLeaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-red-500/40 bg-[#0D1424] p-6 shadow-2xl">
            <h3 className="font-[family-name:var(--font-space)] text-lg font-bold text-white">
              {isHost ? 'Close & Leave Auction Room?' : 'Leave Auction Room?'}
            </h3>
            <p className="mt-2 text-sm text-slate-300">
              {isHost
                ? 'As the Host, leaving will end/close this room for all participants so everyone can join or create another auction.'
                : 'Leaving removes your name from the room and releases your claimed team slot so someone else can take it.'}
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmLeaveModal(false)}
                className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Stay in Room
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await leaveActiveRoom(cleanCode);
                    router.push('/');
                  } catch (e) {
                    setActionError(e instanceof Error ? e.message : 'Failed to leave');
                    setConfirmLeaveModal(false);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="rounded-xl bg-red-500 px-4 py-2 text-xs font-bold text-white hover:bg-red-400"
              >
                {isHost ? 'Yes, Close & Leave' : 'Yes, Leave Room'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AuctionRoomPage(props: {
  params: Promise<{ code: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="stadium-bg flex flex-1 items-center justify-center py-20 text-sm text-slate-400">
          Loading Auction Room...
        </div>
      }
    >
      <AuctionRoomInner params={props.params} />
    </Suspense>
  );
}
