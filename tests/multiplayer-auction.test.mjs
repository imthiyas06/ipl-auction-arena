import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const PORT = 3456;
const BASE = `http://127.0.0.1:${PORT}`;
const TMP_DB = path.join(os.tmpdir(), `ipl-auction-test-${Date.now()}.db`);

let serverProc;

async function waitForServer(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/api/auth/session`);
      if (res.ok) return;
    } catch {
      // Wait
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Timed out waiting for Next.js server');
}

class ClientAgent {
  constructor(name) {
    this.name = name;
    this.cookie = '';
  }

  async req(urlPath, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (this.cookie) headers.Cookie = this.cookie;
    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(`${BASE}${urlPath}`, { ...options, headers });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      this.cookie = setCookie.split(';')[0];
    }
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    return { status: res.status, ok: res.ok, data: json, raw: text };
  }
}

test.before(async () => {
  serverProc = spawn(
    process.execPath,
    [path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-p', String(PORT)],
    {
      cwd: process.cwd(),
      env: { ...process.env, SQLITE_DB_PATH: TMP_DB },
      stdio: 'ignore',
    }
  );
  await waitForServer();
});

test.after(() => {
  if (serverProc && !serverProc.killed) {
    serverProc.kill();
  }
  try {
    if (fs.existsSync(TMP_DB)) fs.unlinkSync(TMP_DB);
    if (fs.existsSync(`${TMP_DB}-wal`)) fs.unlinkSync(`${TMP_DB}-wal`);
    if (fs.existsSync(`${TMP_DB}-shm`)) fs.unlinkSync(`${TMP_DB}-shm`);
  } catch {
    // Ignore cleanup errors on Windows
  }
});

test('10-team simultaneous IPL 2027 multiplayer auction, race-condition bidding, undo, and persistence', async () => {
  const host = new ClientAgent('Host');
  const owners = Array.from({ length: 10 }, (_, i) => new ClientAgent(`Owner-${i + 1}`));

  // 1. Authenticate Host & all 10 Owners
  const hostAuth = await host.req('/api/auth/session', {
    method: 'POST',
    body: JSON.stringify({ action: 'demo', email: 'host@iplarena.dev', displayName: 'Auctioneer Host' }),
  });
  assert.equal(hostAuth.ok, true);

  await Promise.all(
    owners.map((o, idx) =>
      o.req('/api/auth/session', {
        method: 'POST',
        body: JSON.stringify({
          action: 'demo',
          email: `team${idx + 1}@iplarena.dev`,
          displayName: `Owner ${idx + 1}`,
        }),
      })
    )
  );

  // 2. Verify curated 250-player cap, Legends, official photos & IPL-only stats
  const playersRes = await host.req('/api/players?limit=300');
  assert.equal(playersRes.ok, true);
  assert.equal(playersRes.data.total, 250);
  const withPhotoCount = playersRes.data.players.filter((p) => Boolean(p.photoUrl)).length;
  assert.ok(withPhotoCount >= 200, `Expected >=200 real photos, got ${withPhotoCount}`);

  // Verify guest quick-enter authentication flow (used on phones via QR scan)
  const phoneGuest = new ClientAgent('PhoneGuest');
  const guestAuth = await phoneGuest.req('/api/auth/session', {
    method: 'POST',
    body: JSON.stringify({ action: 'guest', displayName: 'Mobile Friend' }),
  });
  assert.equal(guestAuth.ok, true);
  assert.equal(guestAuth.data.user.displayName, 'Mobile Friend');

  const kohli = playersRes.data.players.find((p) => p.fullName === 'Virat Kohli');
  assert.ok(kohli, 'Virat Kohli should exist in 250-player catalog');
  assert.ok(kohli.photoUrl && kohli.photoUrl.startsWith('https://'), 'Virat Kohli must have official photoUrl');
  assert.ok(kohli.stats.iplMatches > 200 && (kohli.stats.runs || 0) > 7000, 'Virat Kohli must have real IPL career stats');

  const msDhoni = playersRes.data.players.find((p) => p.fullName === 'MS Dhoni');
  assert.ok(msDhoni && msDhoni.isLegend, 'MS Dhoni should be tagged as Legend');
  assert.ok(msDhoni.photoUrl && msDhoni.photoUrl.startsWith('https://'), 'MS Dhoni must have official photoUrl');
  assert.ok(msDhoni.stats.iplMatches > 200 && (msDhoni.stats.runs || 0) > 4000, 'MS Dhoni must have real IPL career stats');

  const legendsRes = await host.req('/api/players?category=Legend&limit=50');
  assert.equal(legendsRes.ok, true);
  assert.equal(legendsRes.data.total, 16);
  for (const leg of legendsRes.data.players) {
    assert.ok(leg.photoUrl && leg.photoUrl.startsWith('https://'), `Legend missing photoUrl: ${leg.fullName}`);
  }
  const legendNames = legendsRes.data.players.map((p) => p.fullName);
  for (const requiredLegend of ['Yuvraj Singh', 'MS Dhoni', 'Suresh Raina', 'Chris Gayle']) {
    assert.ok(legendNames.includes(requiredLegend), `Missing legend: ${requiredLegend}`);
  }

  // Verify network-info endpoint provides a shareable invite base URL
  const netInfoRes = await host.req('/api/network-info');
  assert.equal(netInfoRes.ok, true);
  assert.ok(typeof netInfoRes.data.shareBaseUrl === 'string' && netInfoRes.data.shareBaseUrl.startsWith('http'));

  // Verify Custom Fantasy Auction with Full 250 Dream Pool includes Retained + Legends + Auction
  const customRoomRes = await host.req('/api/rooms', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Custom 250 Dream Draft',
      auctionType: 'custom',
      maxTeams: 4,
      teamBudgetLakhs: 12000,
      maxSquadSize: 25,
      minSquadSize: 18,
      minIndianPlayers: 10,
      minOverseasPlayers: 0,
      maxOverseasPlayers: 8,
      minBidIncrementLakhs: 25,
      timerDurationSec: 20,
      autoBidEnabled: false,
      enforceRules: true,
      playerPoolMode: 'full_250',
    }),
  });
  assert.equal(customRoomRes.ok, true);
  assert.equal(customRoomRes.data.snapshot.queue.length, 250);
  const customCode = customRoomRes.data.snapshot.room.code;

  // Verify category box drag-drop reordering: move Bowlers first, Batters after Bowlers, Legends to bottom
  const reorderCatRes = await host.req(`/api/rooms/${customCode}/queue`, {
    method: 'POST',
    body: JSON.stringify({
      action: 'reorder_categories',
      categoryOrder: ['Bowler', 'Batter', 'All-Rounder', 'Wicketkeeper Batter', 'Legend'],
    }),
  });
  assert.equal(reorderCatRes.ok, true);
  const reorderedPlayers = reorderCatRes.data.snapshot.queue.map((q) => q.player);
  const firstBatterIdx = reorderedPlayers.findIndex((p) => !p.isLegend && p.role === 'Batter');
  const lastBowlerIdx = reorderedPlayers.findLastIndex((p) => !p.isLegend && p.role === 'Bowler');
  const firstLegendIdx = reorderedPlayers.findIndex((p) => p.isLegend);
  const lastNonLegendIdx = reorderedPlayers.findLastIndex((p) => !p.isLegend);
  assert.ok(lastBowlerIdx >= 0 && firstBatterIdx > lastBowlerIdx, 'All non-legend Batters must follow Bowlers');
  assert.ok(firstLegendIdx > lastNonLegendIdx, 'All Legends must be moved to the bottom');

  // Verify mandatory active-room lock prevents creating another room before explicit Leave
  const blockedCreate = await host.req('/api/rooms', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Blocked Room',
      auctionType: 'custom',
      maxTeams: 4,
      teamBudgetLakhs: 12000,
      maxSquadSize: 25,
      minSquadSize: 18,
      minIndianPlayers: 10,
      minOverseasPlayers: 0,
      maxOverseasPlayers: 8,
      minBidIncrementLakhs: 25,
      timerDurationSec: 20,
      autoBidEnabled: false,
      enforceRules: true,
      playerPoolMode: 'sample_32',
    }),
  });
  assert.equal(blockedCreate.ok, false);
  assert.match(blockedCreate.data.error, /leave/i);

  // Host explicitly leaves custom room so Host can create a new room
  const hostLeaveCustom = await host.req(`/api/rooms/${customCode}/leave`, { method: 'POST' });
  assert.equal(hostLeaveCustom.ok, true);
  assert.equal(hostLeaveCustom.data.closedRoom, true);

  // 3. Host creates IPL 2027 Franchise room
  const createRes = await host.req('/api/rooms', {
    method: 'POST',
    body: JSON.stringify({
      name: 'IPL 2027 Stress Arena',
      auctionType: 'ipl_2027',
      maxTeams: 10,
      teamBudgetLakhs: 13000,
      maxSquadSize: 25,
      minSquadSize: 18,
      minIndianPlayers: 10,
      minOverseasPlayers: 0,
      maxOverseasPlayers: 8,
      minBidIncrementLakhs: 25,
      timerDurationSec: 25,
      autoBidEnabled: false,
      enforceRules: true,
      playerPoolMode: 'sample_32',
    }),
  });
  assert.equal(createRes.ok, true);
  const roomCode = createRes.data.snapshot.room.code;
  const franchises = createRes.data.snapshot.teams;
  assert.equal(franchises.length, 10);

  // Verify official 184 retained players are loaded across 10 teams
  const totalRetained = franchises.reduce((acc, t) => acc + t.retainedCount, 0);
  assert.equal(totalRetained, 184);

  // 4. All 10 Team Owners join simultaneously claiming the 10 distinct franchises
  const joinResults = await Promise.all(
    owners.map((o, idx) =>
      o.req(`/api/rooms/${roomCode}/join`, {
        method: 'POST',
        body: JSON.stringify({ role: 'owner', teamId: franchises[idx].id }),
      })
    )
  );
  for (const jr of joinResults) {
    assert.equal(jr.ok, true, `Owner failed to join: ${jr.raw}`);
  }

  // Verify active-room lock stops an already-joined owner from creating a room before leaving
  const ownerBlockedCreate = await owners[9].req('/api/rooms', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Owner Cannot Double Dip',
      auctionType: 'custom',
      maxTeams: 4,
      teamBudgetLakhs: 12000,
      maxSquadSize: 25,
      minSquadSize: 18,
      minIndianPlayers: 10,
      minOverseasPlayers: 0,
      maxOverseasPlayers: 8,
      minBidIncrementLakhs: 25,
      timerDurationSec: 20,
      autoBidEnabled: false,
      enforceRules: true,
      playerPoolMode: 'sample_32',
    }),
  });
  assert.equal(ownerBlockedCreate.ok, false);
  assert.match(ownerBlockedCreate.data.error, /leave/i);

  // Verify Host can remove an owner and free their franchise slot, then they can re-join
  const owner10Participant = joinResults[9].data.snapshot.participants.find(
    (p) => p.teamId === franchises[9].id && p.role === 'owner'
  );
  assert.ok(owner10Participant);
  const removeOwnerRes = await host.req(`/api/rooms/${roomCode}/participants`, {
    method: 'POST',
    body: JSON.stringify({
      participantId: owner10Participant.id,
      action: 'remove_participant',
    }),
  });
  assert.equal(removeOwnerRes.ok, true);
  assert.equal(
    removeOwnerRes.data.snapshot.teams.find((t) => t.id === franchises[9].id)?.ownerUserId,
    null,
    'Removed owner franchise must be freed'
  );

  // Re-join Owner-10 before starting 10-team race-condition bidding
  const rejoinRes = await owners[9].req(`/api/rooms/${roomCode}/join`, {
    method: 'POST',
    body: JSON.stringify({ role: 'owner', teamId: franchises[9].id }),
  });
  assert.equal(rejoinRes.ok, true);

  // 5. Verify SSE real-time stream connects cleanly
  const sseController = new AbortController();
  const sseRes = await fetch(`${BASE}/api/rooms/${roomCode}/events`, {
    signal: sseController.signal,
  });
  assert.equal(sseRes.ok, true);
  assert.match(sseRes.headers.get('content-type') || '', /text\/event-stream/);
  sseController.abort();

  // 6. Host starts auction & starts bidding on first player
  const startRes = await host.req(`/api/rooms/${roomCode}/host`, {
    method: 'POST',
    body: JSON.stringify({ action: 'start_auction' }),
  });
  assert.equal(startRes.ok, true);
  assert.equal(startRes.data.snapshot.room.status, 'live');
  assert.ok(startRes.data.snapshot.currentPlayer);

  const bidStart = await host.req(`/api/rooms/${roomCode}/host`, {
    method: 'POST',
    body: JSON.stringify({ action: 'start_bidding' }),
  });
  assert.equal(bidStart.ok, true);
  assert.equal(bidStart.data.snapshot.room.biddingStatus, 'bidding');

  const firstPlayer = bidStart.data.snapshot.currentPlayer;
  const openingPrice = firstPlayer.basePriceLakhs;

  // 7. Simultaneous Race-Condition Bidding Test: all 10 owners bid exact openingPrice simultaneously!
  // Only ONE should win at openingPrice; the other 9 must be cleanly rejected without corrupting state!
  const raceBids = await Promise.all(
    owners.map((o, idx) =>
      o.req(`/api/rooms/${roomCode}/bid`, {
        method: 'POST',
        body: JSON.stringify({ teamId: franchises[idx].id, amountLakhs: openingPrice }),
      })
    )
  );

  const succeeded = raceBids.filter((r) => r.ok);
  const rejected = raceBids.filter((r) => !r.ok);
  assert.equal(succeeded.length, 1, 'Exactly one simultaneous bid at the same price must succeed');
  assert.equal(rejected.length, 9, 'Other 9 simultaneous bids at stale price must be rejected');

  const firstWinnerTeamId = succeeded[0].data.snapshot.room.currentBidderTeamId;
  const firstWinnerIdx = franchises.findIndex((t) => t.id === firstWinnerTeamId);
  const challengerIdx = (firstWinnerIdx + 1) % 10;

  // 8. Test self-outbidding rejection
  const selfBid = await owners[firstWinnerIdx].req(`/api/rooms/${roomCode}/bid`, {
    method: 'POST',
    body: JSON.stringify({ teamId: firstWinnerTeamId }),
  });
  assert.equal(selfBid.ok, false);
  assert.match(selfBid.data.error, /already holds the highest bid/i);

  // 9. Test invalid bid below minimum increment & oversized purse bid
  const tooLow = await owners[challengerIdx].req(`/api/rooms/${roomCode}/bid`, {
    method: 'POST',
    body: JSON.stringify({ teamId: franchises[challengerIdx].id, amountLakhs: openingPrice + 1 }),
  });
  assert.equal(tooLow.ok, false);

  const overPurse = await owners[challengerIdx].req(`/api/rooms/${roomCode}/bid`, {
    method: 'POST',
    body: JSON.stringify({ teamId: franchises[challengerIdx].id, amountLakhs: 99999 }),
  });
  assert.equal(overPurse.ok, false);

  // 10. Valid counter-bid from challenger (use LSG or high-purse team)
  const highPurseIdx = franchises.findIndex(
    (t, i) => i !== firstWinnerIdx && t.remainingPurseLakhs >= 2000
  );
  const counterBid = await owners[highPurseIdx].req(`/api/rooms/${roomCode}/bid`, {
    method: 'POST',
    body: JSON.stringify({ teamId: franchises[highPurseIdx].id }),
  });
  assert.equal(counterBid.ok, true);
  const winningTeam = franchises[highPurseIdx];
  const finalBidAmount = counterBid.data.amountLakhs;
  assert.ok(finalBidAmount > openingPrice);

  // 11. Host declares SOLD -> verify purse deduction & squad addition
  const soldRes = await host.req(`/api/rooms/${roomCode}/host`, {
    method: 'POST',
    body: JSON.stringify({ action: 'declare_sold' }),
  });
  assert.equal(soldRes.ok, true);
  assert.equal(soldRes.data.snapshot.room.biddingStatus, 'sold');

  const updatedWinningTeam = soldRes.data.snapshot.teams.find((t) => t.id === winningTeam.id);
  assert.equal(
    updatedWinningTeam.remainingPurseLakhs,
    winningTeam.remainingPurseLakhs - finalBidAmount
  );
  assert.equal(updatedWinningTeam.playersCount, winningTeam.playersCount + 1);

  // 12. Test Host Undo Sale Correction -> verify full refund & player back on block
  const undoRes = await host.req(`/api/rooms/${roomCode}/host`, {
    method: 'POST',
    body: JSON.stringify({ action: 'undo_last_sale' }),
  });
  assert.equal(undoRes.ok, true);
  const refundedTeam = undoRes.data.snapshot.teams.find((t) => t.id === winningTeam.id);
  assert.equal(refundedTeam.remainingPurseLakhs, winningTeam.remainingPurseLakhs);
  assert.equal(refundedTeam.playersCount, winningTeam.playersCount);
  assert.equal(undoRes.data.snapshot.currentPlayer.id, firstPlayer.id);

  // 13. Re-declare UNSOLD and verify history & CSV export
  const unsoldRes = await host.req(`/api/rooms/${roomCode}/host`, {
    method: 'POST',
    body: JSON.stringify({ action: 'declare_unsold' }),
  });
  assert.equal(unsoldRes.ok, true);
  assert.equal(unsoldRes.data.snapshot.room.biddingStatus, 'unsold');

  const exportRes = await host.req(`/api/rooms/${roomCode}/export?type=results`);
  assert.equal(exportRes.ok, true);
  assert.match(exportRes.raw, new RegExp(firstPlayer.fullName));

  // 14. Reconnection / Refresh persistence check: fresh uncached GET restores exact state
  const freshOwnerView = await owners[0].req(`/api/rooms/${roomCode}`);
  assert.equal(freshOwnerView.ok, true);
  assert.equal(freshOwnerView.data.snapshot.room.code, roomCode);
  assert.equal(freshOwnerView.data.snapshot.viewer.myTeam.id, franchises[0].id);

  // 15. Mandatory Leave Room check: Owner leaves explicitly -> removed from roster & franchise freed
  const ownerLeaveRes = await owners[0].req(`/api/rooms/${roomCode}/leave`, { method: 'POST' });
  assert.equal(ownerLeaveRes.ok, true);
  assert.equal(ownerLeaveRes.data.closedRoom, false);

  const afterLeaveHostView = await host.req(`/api/rooms/${roomCode}`);
  assert.equal(
    afterLeaveHostView.data.snapshot.teams.find((t) => t.id === franchises[0].id)?.ownerUserId,
    null
  );
  const ownerSessionAfterLeave = await owners[0].req('/api/auth/session');
  assert.equal(ownerSessionAfterLeave.data.activeRoom, null);

  // Host leaves -> room closes cleanly and clears remaining active room locks
  const hostCloseRes = await host.req(`/api/rooms/${roomCode}/leave`, { method: 'POST' });
  assert.equal(hostCloseRes.ok, true);
  assert.equal(hostCloseRes.data.closedRoom, true);
  const owner1SessionAfterClose = await owners[1].req('/api/auth/session');
  assert.equal(owner1SessionAfterClose.data.activeRoom, null);
});
