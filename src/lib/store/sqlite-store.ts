import crypto from 'node:crypto';
import franchisesSeed from '@/data/ipl2027-franchises.json';
import samplePlayersSeed from '@/data/sample-players.json';
import { hashPassword, verifyPassword } from '../auth';
import {
  DEFAULT_BID_BRACKETS,
  calculateNextMinBidLakhs,
  validateTeamBid,
} from '../auction-rules';
import type {
  ActiveRoomSummary,
  AuctionEventRecord,
  AuctionRoom,
  BidIncrementBracket,
  BidRecord,
  CreateRoomInput,
  Player,
  PlayerRole,
  PurchaseRecord,
  QueueCategoryKey,
  QueueItem,
  RoomParticipant,
  RoomSnapshot,
  Team,
  TeamSquadItem,
  UserSession,
} from '../types';
import type {
  AuctionStore,
  CustomPlayerInput,
  HostActionType,
  JoinRoomInput,
  PlayerFilterParams,
} from './interface';
import { getSqliteDb, newUuid, withImmediateTx } from './sqlite-db';

interface FranchiseSeed {
  id: string;
  shortName: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  purseTotalLakhs: number;
  purseSpentLakhs: number;
  purseRemainingLakhs: number;
  retainedCount: number;
  retainedOverseasCount: number;
  retainedPlayers: Array<{
    id: string;
    fullName: string;
    country: string;
    isOverseas: boolean;
    role: PlayerRole;
    isCapped: boolean;
    retainedPriceLakhs: number;
  }>;
}

function rowToPlayer(row: Record<string, unknown>): Player {
  return {
    id: String(row.id),
    roomId: row.room_id ? String(row.room_id) : null,
    externalId: row.external_id ? String(row.external_id) : null,
    cricvizId: row.cricviz_id ? String(row.cricviz_id) : null,
    serialNo: row.serial_no !== null && row.serial_no !== undefined ? Number(row.serial_no) : null,
    setNumber: Number(row.set_number || 1),
    setCode: String(row.set_code || 'SET1'),
    firstName: row.first_name ? String(row.first_name) : null,
    surname: row.surname ? String(row.surname) : null,
    fullName: String(row.full_name),
    country: String(row.country),
    stateAssociation: row.state_association ? String(row.state_association) : null,
    dob: row.dob ? String(row.dob) : null,
    age: row.age !== null && row.age !== undefined ? Number(row.age) : null,
    photoUrl: row.photo_url ? String(row.photo_url) : null,
    role: row.role as PlayerRole,
    battingStyle: row.batting_style ? String(row.batting_style) : null,
    bowlingStyle: row.bowling_style ? String(row.bowling_style) : null,
    cappedStatus: (row.capped_status as Player['cappedStatus']) || 'Uncapped',
    isCapped: Boolean(row.is_capped),
    isOverseas: Boolean(row.is_overseas),
    basePriceLakhs: Number(row.base_price_lakhs),
    previousTeam: row.previous_team ? String(row.previous_team) : null,
    category: (row.category as Player['category']) || 'Auction',
    isLegend: Boolean(row.is_legend),
    isRetained: Boolean(row.is_retained),
    retainedTeam: row.retained_team ? String(row.retained_team) : null,
    isCustom: Boolean(row.is_custom),
    stats: {
      testCaps: Number(row.test_caps || 0),
      odiCaps: Number(row.odi_caps || 0),
      t20Caps: Number(row.t20_caps || 0),
      iplMatches: Number(row.ipl_matches || 0),
      ipl2026Matches: Number(row.ipl_2026_matches || 0),
      runs: row.runs !== null && row.runs !== undefined ? Number(row.runs) : null,
      battingAverage:
        row.batting_average !== null && row.batting_average !== undefined
          ? Number(row.batting_average)
          : null,
      strikeRate:
        row.strike_rate !== null && row.strike_rate !== undefined
          ? Number(row.strike_rate)
          : null,
      wickets: row.wickets !== null && row.wickets !== undefined ? Number(row.wickets) : null,
      bowlingEconomy:
        row.bowling_economy !== null && row.bowling_economy !== undefined
          ? Number(row.bowling_economy)
          : null,
      previousAuctionPriceLakhs:
        row.previous_auction_price_lakhs !== null && row.previous_auction_price_lakhs !== undefined
          ? Number(row.previous_auction_price_lakhs)
          : null,
    },
  };
}

function rowToRoom(row: Record<string, unknown>): AuctionRoom {
  let brackets: BidIncrementBracket[] = DEFAULT_BID_BRACKETS;
  try {
    brackets = JSON.parse(String(row.bid_increment_brackets));
  } catch {
    brackets = DEFAULT_BID_BRACKETS;
  }

  return {
    id: String(row.id),
    code: String(row.code),
    name: String(row.name),
    hostId: String(row.host_id),
    auctionType: row.auction_type as AuctionRoom['auctionType'],
    status: row.status as AuctionRoom['status'],
    maxTeams: Number(row.max_teams),
    teamBudgetLakhs: Number(row.team_budget_lakhs),
    maxSquadSize: Number(row.max_squad_size),
    minSquadSize: Number(row.min_squad_size),
    minIndianPlayers: Number(row.min_indian_players),
    minOverseasPlayers: Number(row.min_overseas_players),
    maxOverseasPlayers: Number(row.max_overseas_players),
    minBidIncrementLakhs: Number(row.min_bid_increment_lakhs),
    bidIncrementBrackets: brackets,
    timerDurationSec: Number(row.timer_duration_sec),
    autoBidEnabled: Boolean(row.auto_bid_enabled),
    enforceRules: Boolean(row.enforce_rules),
    hasPassword: Boolean(row.room_password_hash),
    currentQueueId: row.current_queue_id ? String(row.current_queue_id) : null,
    currentPlayerId: row.current_player_id ? String(row.current_player_id) : null,
    currentBidLakhs: Number(row.current_bid_lakhs || 0),
    currentBidderTeamId: row.current_bidder_team_id ? String(row.current_bidder_team_id) : null,
    previousBidderTeamId: row.previous_bidder_team_id ? String(row.previous_bidder_team_id) : null,
    biddingStatus: row.bidding_status as AuctionRoom['biddingStatus'],
    timerEndsAt: row.timer_ends_at ? String(row.timer_ends_at) : null,
    timerRemainingMs:
      row.timer_remaining_ms !== null && row.timer_remaining_ms !== undefined
        ? Number(row.timer_remaining_ms)
        : null,
    lastSaleId: row.last_sale_id ? String(row.last_sale_id) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function rowToTeam(row: Record<string, unknown>): Team {
  return {
    id: String(row.id),
    roomId: String(row.room_id),
    ownerUserId: row.owner_user_id ? String(row.owner_user_id) : null,
    name: String(row.name),
    shortName: String(row.short_name),
    logoKey: String(row.logo_key),
    primaryColor: String(row.primary_color),
    secondaryColor: String(row.secondary_color),
    totalPurseLakhs: Number(row.total_purse_lakhs),
    spentLakhs: Number(row.spent_lakhs),
    remainingPurseLakhs: Number(row.remaining_purse_lakhs),
    retainedCount: Number(row.retained_count),
    retainedOverseasCount: Number(row.retained_overseas_count),
    playersCount: Number(row.players_count),
    overseasCount: Number(row.overseas_count),
    indianCount: Number(row.indian_count),
    isFranchisePreset: Boolean(row.is_franchise_preset),
    createdAt: String(row.created_at),
  };
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export class SqliteAuctionStore implements AuctionStore {
  async syncUser(user: UserSession): Promise<void> {
    const db = getSqliteDb();
    db.prepare(
      'INSERT OR IGNORE INTO users (id, email, password_hash, display_name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      user.id,
      user.email,
      hashPassword('auction2027'),
      user.displayName,
      user.role,
      new Date().toISOString()
    );
  }

  async signInOrRegisterLocal(params: {
    email: string;
    password?: string;
    displayName?: string;
    mode: 'signin' | 'register' | 'demo';
  }): Promise<UserSession> {
    const db = getSqliteDb();
    const email = params.email.trim().toLowerCase();
    if (!email) throw new Error('Email is required');

    const existing = db
      .prepare('SELECT id, email, password_hash, display_name, role FROM users WHERE email = ?')
      .get(email) as
      | { id: string; email: string; password_hash: string; display_name: string; role: string }
      | undefined;

    if (params.mode === 'demo') {
      if (existing) {
        return {
          id: existing.id,
          email: existing.email,
          displayName: existing.display_name,
          role: existing.role as UserSession['role'],
          authMode: 'local',
        };
      }
      const id = newUuid();
      const name = params.displayName?.trim() || email.split('@')[0];
      const now = new Date().toISOString();
      db.prepare(
        'INSERT INTO users (id, email, password_hash, display_name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(id, email, hashPassword('auction2027'), name, 'user', now);
      return { id, email, displayName: name, role: 'user', authMode: 'local' };
    }

    if (params.mode === 'register') {
      if (existing) throw new Error('An account with this email already exists');
      if (!params.password || params.password.length < 4) {
        throw new Error('Password must be at least 4 characters');
      }
      const id = newUuid();
      const name = params.displayName?.trim() || email.split('@')[0];
      const now = new Date().toISOString();
      db.prepare(
        'INSERT INTO users (id, email, password_hash, display_name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(id, email, hashPassword(params.password), name, 'user', now);
      return { id, email, displayName: name, role: 'user', authMode: 'local' };
    }

    // signin
    if (!existing) throw new Error('Invalid email or password');
    if (!params.password || !verifyPassword(params.password, existing.password_hash)) {
      throw new Error('Invalid email or password');
    }
    return {
      id: existing.id,
      email: existing.email,
      displayName: existing.display_name,
      role: existing.role as UserSession['role'],
      authMode: 'local',
    };
  }

  async listPlayers(params: PlayerFilterParams): Promise<{ players: Player[]; total: number }> {
    const db = getSqliteDb();
    const conditions: string[] = [];
    const args: Array<string | number> = [];

    if (params.roomId) {
      conditions.push('(p.room_id IS NULL OR p.room_id = ?)');
      args.push(params.roomId);
    } else {
      conditions.push('p.room_id IS NULL');
    }

    if (params.search?.trim()) {
      const q = `%${params.search.trim().toLowerCase()}%`;
      conditions.push('(LOWER(p.full_name) LIKE ? OR LOWER(p.country) LIKE ? OR LOWER(p.set_code) LIKE ?)');
      args.push(q, q, q);
    }
    if (params.nationality === 'indian') {
      conditions.push('p.is_overseas = 0');
    } else if (params.nationality === 'overseas') {
      conditions.push('p.is_overseas = 1');
    }
    if (params.role && params.role !== 'all') {
      conditions.push('p.role = ?');
      args.push(params.role);
    }
    if (params.category && params.category !== 'all') {
      conditions.push('p.category = ?');
      args.push(params.category);
    }
    if (params.capped === 'capped') {
      conditions.push('p.is_capped = 1');
    } else if (params.capped === 'uncapped') {
      conditions.push('p.is_capped = 0');
    }
    if (params.setCode && params.setCode !== 'all') {
      conditions.push('p.set_code = ?');
      args.push(params.setCode);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const total = (
      db.prepare(`SELECT COUNT(*) as cnt FROM players p ${where}`).get(...args) as { cnt: number }
    ).cnt;

    const limit = Math.min(300, Math.max(1, params.limit ?? 100));
    const offset = Math.max(0, params.offset ?? 0);

    const rows = db
      .prepare(
        `SELECT p.*, s.test_caps, s.odi_caps, s.t20_caps, s.ipl_matches, s.ipl_2026_matches,
                s.runs, s.batting_average, s.strike_rate, s.wickets, s.bowling_economy, s.previous_auction_price_lakhs
         FROM players p
         LEFT JOIN player_statistics s ON s.player_id = p.id
         ${where}
         ORDER BY p.set_number ASC, COALESCE(p.serial_no, 9999) ASC, p.full_name ASC
         LIMIT ? OFFSET ?`
      )
      .all(...args, limit, offset) as Array<Record<string, unknown>>;

    return { players: rows.map(rowToPlayer), total };
  }

  private insertPlayerRecord(
    roomId: string | null,
    input: CustomPlayerInput
  ): Player {
    const db = getSqliteDb();
    const id = `custom-${newUuid().slice(0, 12)}`;
    const now = new Date().toISOString();
    const isOverseas = input.country.trim().toLowerCase() !== 'india';
    const isCapped = input.cappedStatus === 'Capped';
    const parts = input.fullName.trim().split(/\s+/);
    const firstName = parts[0] || input.fullName.trim();
    const surname = parts.slice(1).join(' ') || '';

    db.prepare(
      `INSERT INTO players (
        id, room_id, external_id, cricviz_id, serial_no, set_number, set_code,
        first_name, surname, full_name, country, state_association, dob, age,
        photo_url, role, batting_style, bowling_style, capped_status, is_capped,
        is_overseas, base_price_lakhs, previous_team, category, is_legend, is_retained, retained_team, is_custom, created_at
      ) VALUES (?, ?, NULL, NULL, NULL, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Custom', 0, 0, NULL, 1, ?)`
    ).run(
      id,
      roomId,
      99,
      input.setCode || 'CUSTOM',
      firstName,
      surname,
      input.fullName.trim(),
      input.country.trim(),
      input.photoUrl || null,
      input.role,
      input.battingStyle || null,
      input.bowlingStyle || null,
      input.cappedStatus,
      isCapped ? 1 : 0,
      isOverseas ? 1 : 0,
      Math.max(10, Math.round(input.basePriceLakhs)),
      input.previousTeam || null,
      now
    );

    db.prepare(
      `INSERT INTO player_statistics (
        player_id, test_caps, odi_caps, t20_caps, ipl_matches, ipl_2026_matches,
        runs, batting_average, strike_rate, wickets, bowling_economy, previous_auction_price_lakhs
      ) VALUES (?, 0, 0, 0, ?, 0, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.iplMatches ?? 0,
      input.runs ?? null,
      input.battingAverage ?? null,
      input.strikeRate ?? null,
      input.wickets ?? null,
      input.bowlingEconomy ?? null,
      input.previousAuctionPriceLakhs ?? null
    );

    const row = db
      .prepare(
        `SELECT p.*, s.test_caps, s.odi_caps, s.t20_caps, s.ipl_matches, s.ipl_2026_matches,
                s.runs, s.batting_average, s.strike_rate, s.wickets, s.bowling_economy, s.previous_auction_price_lakhs
         FROM players p LEFT JOIN player_statistics s ON s.player_id = p.id WHERE p.id = ?`
      )
      .get(id) as Record<string, unknown>;
    return rowToPlayer(row);
  }

  async addCustomPlayer(
    roomCode: string | null,
    userId: string,
    input: CustomPlayerInput
  ): Promise<Player> {
    const db = getSqliteDb();
    let roomId: string | null = null;
    if (roomCode) {
      const room = db
        .prepare('SELECT id, host_id FROM auction_rooms WHERE code = ?')
        .get(roomCode.toUpperCase()) as { id: string; host_id: string } | undefined;
      if (!room) throw new Error('Room not found');
      if (room.host_id !== userId) throw new Error('Only host can add custom players to a room');
      roomId = room.id;
    }

    return withImmediateTx(db, () => {
      const player = this.insertPlayerRecord(roomId, input);
      if (roomId) {
        const maxOrder = (
          db
            .prepare('SELECT COALESCE(MAX(order_index), 0) as m FROM auction_queue WHERE room_id = ?')
            .get(roomId) as { m: number }
        ).m;
        db.prepare(
          `INSERT INTO auction_queue (id, room_id, player_id, set_number, set_code, order_index, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'queued', ?)`
        ).run(newUuid(), roomId, player.id, player.setNumber, player.setCode, maxOrder + 1, new Date().toISOString());
      }
      return player;
    });
  }

  async importPlayers(
    roomCode: string | null,
    userId: string,
    players: CustomPlayerInput[]
  ): Promise<{ importedCount: number; players: Player[] }> {
    const db = getSqliteDb();
    let roomId: string | null = null;
    if (roomCode) {
      const room = db
        .prepare('SELECT id, host_id FROM auction_rooms WHERE code = ?')
        .get(roomCode.toUpperCase()) as { id: string; host_id: string } | undefined;
      if (!room) throw new Error('Room not found');
      if (room.host_id !== userId) throw new Error('Only host can import players into a room');
      roomId = room.id;
    }

    const created: Player[] = [];
    withImmediateTx(db, () => {
      let maxOrder = roomId
        ? (
            db
              .prepare('SELECT COALESCE(MAX(order_index), 0) as m FROM auction_queue WHERE room_id = ?')
              .get(roomId) as { m: number }
          ).m
        : 0;
      for (const item of players) {
        if (!item.fullName?.trim()) continue;
        const p = this.insertPlayerRecord(roomId, item);
        created.push(p);
        if (roomId) {
          maxOrder += 1;
          db.prepare(
            `INSERT INTO auction_queue (id, room_id, player_id, set_number, set_code, order_index, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, 'queued', ?)`
          ).run(newUuid(), roomId, p.id, p.setNumber, p.setCode, maxOrder, new Date().toISOString());
        }
      }
    });
    return { importedCount: created.length, players: created };
  }

  private ensureLocalUserExists(user: UserSession): void {
    const db = getSqliteDb();
    const exists = db.prepare('SELECT id FROM users WHERE id = ?').get(user.id);
    if (!exists) {
      db.prepare(
        'INSERT OR IGNORE INTO users (id, email, password_hash, display_name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(user.id, user.email, hashPassword('auction2027'), user.displayName, user.role, new Date().toISOString());
    }
  }

  async getActiveRoomForUser(userId: string): Promise<ActiveRoomSummary | null> {
    const db = getSqliteDb();
    const row = db
      .prepare(
        `SELECT r.code, r.name, rp.role, r.status
         FROM room_participants rp
         JOIN auction_rooms r ON r.id = rp.room_id
         WHERE rp.user_id = ? AND rp.status <> 'rejected' AND r.status <> 'completed'
         ORDER BY rp.joined_at DESC
         LIMIT 1`
      )
      .get(userId) as
      | { code: string; name: string; role: ActiveRoomSummary['role']; status: ActiveRoomSummary['status'] }
      | undefined;
    return row || null;
  }

  async createRoom(host: UserSession, input: CreateRoomInput): Promise<RoomSnapshot> {
    const db = getSqliteDb();
    this.ensureLocalUserExists(host);

    const active = await this.getActiveRoomForUser(host.id);
    if (active) {
      throw new Error(
        `You are currently in active room ${active.code} (${active.name}). Please click Leave Room before creating another room.`
      );
    }

    const roomId = newUuid();
    let code = generateRoomCode();
    while (db.prepare('SELECT id FROM auction_rooms WHERE code = ?').get(code)) {
      code = generateRoomCode();
    }

    const now = new Date().toISOString();
    const passwordHash = input.password?.trim() ? hashPassword(input.password.trim()) : null;
    const autoApprove = input.autoApproveTeams !== false ? 1 : 0;

    withImmediateTx(db, () => {
      db.prepare(
        `INSERT INTO auction_rooms (
          id, code, name, host_id, auction_type, status, max_teams, team_budget_lakhs,
          max_squad_size, min_squad_size, min_indian_players, min_overseas_players,
          max_overseas_players, min_bid_increment_lakhs, bid_increment_brackets,
          timer_duration_sec, auto_bid_enabled, enforce_rules, auto_approve_teams,
          room_password_hash, current_bid_lakhs, bidding_status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'waiting', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'idle', ?, ?)`
      ).run(
        roomId,
        code,
        input.name.trim() || 'IPL Auction Arena',
        host.id,
        input.auctionType,
        Math.min(10, Math.max(1, input.maxTeams)),
        Math.max(100, input.teamBudgetLakhs),
        Math.min(30, Math.max(11, input.maxSquadSize)),
        Math.min(input.maxSquadSize, Math.max(1, input.minSquadSize)),
        Math.max(0, input.minIndianPlayers),
        Math.max(0, input.minOverseasPlayers),
        Math.min(12, Math.max(0, input.maxOverseasPlayers)),
        Math.max(5, input.minBidIncrementLakhs),
        JSON.stringify(DEFAULT_BID_BRACKETS),
        Math.min(120, Math.max(5, input.timerDurationSec)),
        input.autoBidEnabled ? 1 : 0,
        input.enforceRules ? 1 : 0,
        autoApprove,
        passwordHash,
        now,
        now
      );

      // Host participant entry
      db.prepare(
        `INSERT INTO room_participants (id, room_id, user_id, display_name, role, status, is_ready, team_id, joined_at, last_seen_at)
         VALUES (?, ?, ?, ?, 'host', 'approved', 1, NULL, ?, ?)`
      ).run(newUuid(), roomId, host.id, host.displayName, now, now);

      // If IPL 2027 Franchise Mode, seed the 10 franchises (up to maxTeams) and their retained squads
      if (input.auctionType === 'ipl_2027') {
        const franchises = (franchisesSeed as FranchiseSeed[]).slice(
          0,
          Math.min(10, Math.max(1, input.maxTeams))
        );
        const insertTeam = db.prepare(
          `INSERT INTO teams (
            id, room_id, owner_user_id, name, short_name, logo_key, primary_color, secondary_color,
            total_purse_lakhs, spent_lakhs, remaining_purse_lakhs, retained_count, retained_overseas_count,
            players_count, overseas_count, indian_count, is_franchise_preset, created_at
          ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
        );
        const insertSquad = db.prepare(
          `INSERT INTO team_squads (
            id, room_id, team_id, player_id, player_name, country, role, is_overseas, is_capped,
            acquisition_type, purchase_price_lakhs, purchase_id, is_playing_xi, batting_order, acquired_at
          ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, 'retained', ?, NULL, 0, NULL, ?)`
        );

        for (const fr of franchises) {
          const teamId = newUuid();
          const indianCount = fr.retainedCount - fr.retainedOverseasCount;
          insertTeam.run(
            teamId,
            roomId,
            fr.name,
            fr.shortName,
            fr.shortName,
            fr.primaryColor,
            fr.secondaryColor,
            fr.purseTotalLakhs,
            fr.purseSpentLakhs,
            fr.purseRemainingLakhs,
            fr.retainedCount,
            fr.retainedOverseasCount,
            fr.retainedCount,
            fr.retainedOverseasCount,
            indianCount,
            now
          );

          for (const rp of fr.retainedPlayers) {
            insertSquad.run(
              newUuid(),
              roomId,
              teamId,
              rp.fullName,
              rp.country,
              rp.role,
              rp.isOverseas ? 1 : 0,
              rp.isCapped ? 1 : 0,
              rp.retainedPriceLakhs,
              now
            );
          }
        }
      }

      // Populate initial player queue
      let poolPlayerIds: string[] = [];
      const excludeRetained = input.auctionType === 'ipl_2027';

      if (input.playerPoolMode === 'custom_selection' && input.selectedPlayerIds?.length) {
        poolPlayerIds = Array.from(new Set(input.selectedPlayerIds));
      } else if (input.playerPoolMode === 'sample_32') {
        poolPlayerIds = (samplePlayersSeed as Array<{ id: string; isRetained?: boolean }>)
          .filter((p) => !excludeRetained || !p.isRetained)
          .map((p) => p.id);
      } else if (input.playerPoolMode === 'legends_only') {
        const rows = db
          .prepare('SELECT id FROM players WHERE room_id IS NULL AND is_legend = 1 ORDER BY serial_no ASC')
          .all() as Array<{ id: string }>;
        poolPlayerIds = rows.map((r) => r.id);
      } else if (input.playerPoolMode === 'auction_only') {
        const rows = db
          .prepare(
            `SELECT id FROM players WHERE room_id IS NULL AND is_legend = 0 AND is_retained = 0
             ORDER BY set_number ASC, COALESCE(serial_no, 9999) ASC`
          )
          .all() as Array<{ id: string }>;
        poolPlayerIds = rows.map((r) => r.id);
      } else if (input.playerPoolMode === 'auction_with_legends' || excludeRetained) {
        const rows = db
          .prepare(
            `SELECT id FROM players WHERE room_id IS NULL AND is_retained = 0
             ORDER BY set_number ASC, COALESCE(serial_no, 9999) ASC`
          )
          .all() as Array<{ id: string }>;
        poolPlayerIds = rows.map((r) => r.id);
      } else {
        const rows = db
          .prepare(
            `SELECT id FROM players WHERE room_id IS NULL
             ORDER BY set_number ASC, COALESCE(serial_no, 9999) ASC`
          )
          .all() as Array<{ id: string }>;
        poolPlayerIds = rows.map((r) => r.id);
      }

      const selectPlayerMeta = db.prepare('SELECT id, set_number, set_code FROM players WHERE id = ?');
      const insertQueue = db.prepare(
        `INSERT OR IGNORE INTO auction_queue (id, room_id, player_id, set_number, set_code, order_index, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'queued', ?)`
      );
      poolPlayerIds.forEach((pid, idx) => {
        const pMeta = selectPlayerMeta.get(pid) as
          | { id: string; set_number: number; set_code: string }
          | undefined;
        if (pMeta) {
          insertQueue.run(newUuid(), roomId, pMeta.id, pMeta.set_number, pMeta.set_code, idx + 1, now);
        }
      });

      this.logEvent(roomId, host.id, 'room_created', { code, name: input.name, auctionType: input.auctionType });
    });

    const snap = await this.getRoomSnapshot(code, host);
    if (!snap) throw new Error('Failed to load newly created room');
    return snap;
  }

  private logEvent(
    roomId: string,
    actorUserId: string | null,
    eventType: string,
    payload: Record<string, unknown>
  ): void {
    const db = getSqliteDb();
    db.prepare(
      'INSERT INTO auction_events (id, room_id, actor_user_id, event_type, payload, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(newUuid(), roomId, actorUserId, eventType, JSON.stringify(payload), new Date().toISOString());
  }

  async getRoomSnapshot(code: string, viewer: UserSession | null): Promise<RoomSnapshot | null> {
    const db = getSqliteDb();
    const roomRow = db
      .prepare('SELECT * FROM auction_rooms WHERE code = ?')
      .get(code.toUpperCase()) as Record<string, unknown> | undefined;

    if (!roomRow) return null;
    const room = rowToRoom(roomRow);

    const participantRows = db
      .prepare('SELECT * FROM room_participants WHERE room_id = ? ORDER BY joined_at ASC')
      .all(room.id) as Array<Record<string, unknown>>;
    const participants: RoomParticipant[] = participantRows.map((r) => ({
      id: String(r.id),
      roomId: String(r.room_id),
      userId: String(r.user_id),
      displayName: String(r.display_name),
      role: r.role as RoomParticipant['role'],
      status: r.status as RoomParticipant['status'],
      isReady: Boolean(r.is_ready),
      teamId: r.team_id ? String(r.team_id) : null,
      joinedAt: String(r.joined_at),
      lastSeenAt: String(r.last_seen_at),
    }));

    const teamRows = db
      .prepare('SELECT * FROM teams WHERE room_id = ? ORDER BY created_at ASC')
      .all(room.id) as Array<Record<string, unknown>>;
    const teams = teamRows.map(rowToTeam);

    let currentPlayer: Player | null = null;
    if (room.currentPlayerId) {
      const pRow = db
        .prepare(
          `SELECT p.*, s.test_caps, s.odi_caps, s.t20_caps, s.ipl_matches, s.ipl_2026_matches,
                  s.runs, s.batting_average, s.strike_rate, s.wickets, s.bowling_economy, s.previous_auction_price_lakhs
           FROM players p LEFT JOIN player_statistics s ON s.player_id = p.id WHERE p.id = ?`
        )
        .get(room.currentPlayerId) as Record<string, unknown> | undefined;
      if (pRow) currentPlayer = rowToPlayer(pRow);
    }

    let currentBids: BidRecord[] = [];
    if (room.currentQueueId) {
      const bidRows = db
        .prepare(
          `SELECT b.*, t.name as team_name, t.short_name as team_short_name, t.primary_color as team_primary_color
           FROM bids b JOIN teams t ON t.id = b.team_id
           WHERE b.queue_id = ? ORDER BY b.created_at DESC LIMIT 30`
        )
        .all(room.currentQueueId) as Array<Record<string, unknown>>;
      currentBids = bidRows.map((b) => ({
        id: String(b.id),
        roomId: String(b.room_id),
        queueId: String(b.queue_id),
        playerId: String(b.player_id),
        teamId: String(b.team_id),
        teamName: String(b.team_name),
        teamShortName: String(b.team_short_name),
        teamPrimaryColor: String(b.team_primary_color),
        userId: b.user_id ? String(b.user_id) : null,
        amountLakhs: Number(b.amount_lakhs),
        isAutoBid: Boolean(b.is_auto_bid),
        createdAt: String(b.created_at),
      }));
    }

    const queueRows = db
      .prepare(
        `SELECT q.id as q_id, q.room_id as q_room_id, q.player_id as q_player_id,
                q.set_number as q_set_number, q.set_code as q_set_code,
                q.order_index as q_order_index, q.status as q_status,
                p.*, s.test_caps, s.odi_caps, s.t20_caps, s.ipl_matches, s.ipl_2026_matches,
                s.runs, s.batting_average, s.strike_rate, s.wickets, s.bowling_economy, s.previous_auction_price_lakhs
         FROM auction_queue q
         JOIN players p ON p.id = q.player_id
         LEFT JOIN player_statistics s ON s.player_id = p.id
         WHERE q.room_id = ?
         ORDER BY q.order_index ASC`
      )
      .all(room.id) as Array<Record<string, unknown>>;

    const queue: QueueItem[] = queueRows.map((r) => ({
      id: String(r.q_id),
      roomId: String(r.q_room_id),
      playerId: String(r.q_player_id),
      setNumber: Number(r.q_set_number),
      setCode: String(r.q_set_code),
      orderIndex: Number(r.q_order_index),
      status: r.q_status as QueueItem['status'],
      player: rowToPlayer(r),
    }));

    const purchaseRows = db
      .prepare(
        `SELECT pu.*, p.full_name as player_name, p.role as player_role, p.country as player_country, p.is_overseas,
                t.name as team_name, t.short_name as team_short_name, t.primary_color as team_primary_color
         FROM purchases pu
         JOIN players p ON p.id = pu.player_id
         LEFT JOIN teams t ON t.id = pu.team_id
         WHERE pu.room_id = ?
         ORDER BY pu.sold_at DESC`
      )
      .all(room.id) as Array<Record<string, unknown>>;

    const purchases: PurchaseRecord[] = purchaseRows.map((r) => {
      let snapshot: PurchaseRecord['bidHistorySnapshot'] = [];
      try {
        snapshot = JSON.parse(String(r.bid_history_snapshot || '[]'));
      } catch {
        snapshot = [];
      }
      return {
        id: String(r.id),
        roomId: String(r.room_id),
        queueId: String(r.queue_id),
        playerId: String(r.player_id),
        playerName: String(r.player_name),
        playerRole: r.player_role as PlayerRole,
        playerCountry: String(r.player_country),
        isOverseas: Boolean(r.is_overseas),
        teamId: r.team_id ? String(r.team_id) : null,
        teamName: r.team_name ? String(r.team_name) : null,
        teamShortName: r.team_short_name ? String(r.team_short_name) : null,
        teamPrimaryColor: r.team_primary_color ? String(r.team_primary_color) : null,
        basePriceLakhs: Number(r.base_price_lakhs),
        finalPriceLakhs: Number(r.final_price_lakhs),
        status: r.status as PurchaseRecord['status'],
        bidCount: Number(r.bid_count),
        bidHistorySnapshot: snapshot,
        soldAt: String(r.sold_at),
      };
    });

    const eventRows = db
      .prepare('SELECT * FROM auction_events WHERE room_id = ? ORDER BY created_at DESC LIMIT 40')
      .all(room.id) as Array<Record<string, unknown>>;

    const events: AuctionEventRecord[] = eventRows.map((r) => {
      let payload: Record<string, unknown> = {};
      try {
        payload = JSON.parse(String(r.payload || '{}'));
      } catch {
        payload = {};
      }
      return {
        id: String(r.id),
        roomId: String(r.room_id),
        actorUserId: r.actor_user_id ? String(r.actor_user_id) : null,
        eventType: String(r.event_type),
        payload,
        createdAt: String(r.created_at),
      };
    });

    const squadRows = db
      .prepare('SELECT * FROM team_squads WHERE room_id = ? ORDER BY acquisition_type DESC, purchase_price_lakhs DESC')
      .all(room.id) as Array<Record<string, unknown>>;

    const squads: TeamSquadItem[] = squadRows.map((r) => ({
      id: String(r.id),
      roomId: String(r.room_id),
      teamId: String(r.team_id),
      playerId: r.player_id ? String(r.player_id) : null,
      playerName: String(r.player_name),
      country: String(r.country),
      role: r.role as PlayerRole,
      isOverseas: Boolean(r.is_overseas),
      isCapped: Boolean(r.is_capped),
      acquisitionType: r.acquisition_type as TeamSquadItem['acquisitionType'],
      purchasePriceLakhs: Number(r.purchase_price_lakhs),
      purchaseId: r.purchase_id ? String(r.purchase_id) : null,
      isPlayingXi: Boolean(r.is_playing_xi),
      battingOrder:
        r.batting_order !== null && r.batting_order !== undefined ? Number(r.batting_order) : null,
      acquiredAt: String(r.acquired_at),
    }));

    const viewerParticipant = viewer
      ? participants.find((p) => p.userId === viewer.id) || null
      : null;
    const myTeam =
      viewer && viewerParticipant?.teamId
        ? teams.find((t) => t.id === viewerParticipant.teamId) || null
        : viewer
        ? teams.find((t) => t.ownerUserId === viewer.id) || null
        : null;

    return {
      serverTime: new Date().toISOString(),
      room,
      participants,
      teams,
      currentPlayer,
      currentBids,
      queue,
      purchases,
      events,
      squads,
      viewer: {
        user: viewer,
        participant: viewerParticipant,
        myTeam,
      },
    };
  }

  async joinRoom(input: JoinRoomInput): Promise<RoomSnapshot> {
    const db = getSqliteDb();
    this.ensureLocalUserExists(input.user);
    const code = input.code.trim().toUpperCase();
    const now = new Date().toISOString();

    withImmediateTx(db, () => {
      const roomRow = db.prepare('SELECT * FROM auction_rooms WHERE code = ?').get(code) as
        | Record<string, unknown>
        | undefined;
      if (!roomRow) throw new Error('Auction room not found');

      if (roomRow.room_password_hash) {
        if (!input.password || !verifyPassword(input.password, String(roomRow.room_password_hash))) {
          throw new Error('Incorrect room password');
        }
      }

      const roomId = String(roomRow.id);
      const existingPart = db
        .prepare('SELECT * FROM room_participants WHERE room_id = ? AND user_id = ?')
        .get(roomId, input.user.id) as Record<string, unknown> | undefined;

      if (existingPart) {
        db.prepare('UPDATE room_participants SET last_seen_at = ? WHERE id = ?').run(
          now,
          String(existingPart.id)
        );
        return;
      }

      const activeElsewhere = db
        .prepare(
          `SELECT r.code, r.name
           FROM room_participants rp
           JOIN auction_rooms r ON r.id = rp.room_id
           WHERE rp.user_id = ? AND rp.status <> 'rejected' AND r.status <> 'completed' AND r.id <> ?
           LIMIT 1`
        )
        .get(input.user.id, roomId) as { code: string; name: string } | undefined;
      if (activeElsewhere) {
        throw new Error(
          `You are currently in active room ${activeElsewhere.code} (${activeElsewhere.name}). Please click Leave Room before joining another room.`
        );
      }

      if (input.role === 'host') {
        throw new Error('Only the room creator can act as Host');
      }

      const autoApprove = Boolean(roomRow.auto_approve_teams);
      const status = input.role === 'spectator' ? 'approved' : autoApprove ? 'approved' : 'pending';
      let assignedTeamId: string | null = null;

      if (input.role === 'owner') {
        const currentTeamsCount = (
          db.prepare('SELECT COUNT(*) as cnt FROM teams WHERE room_id = ?').get(roomId) as {
            cnt: number;
          }
        ).cnt;

        if (roomRow.auction_type === 'ipl_2027') {
          let targetTeam: Record<string, unknown> | undefined;
          if (input.teamId) {
            targetTeam = db
              .prepare('SELECT * FROM teams WHERE id = ? AND room_id = ?')
              .get(input.teamId, roomId) as Record<string, unknown> | undefined;
          } else {
            targetTeam = db
              .prepare('SELECT * FROM teams WHERE room_id = ? AND owner_user_id IS NULL LIMIT 1')
              .get(roomId) as Record<string, unknown> | undefined;
          }

          if (!targetTeam) throw new Error('All IPL 2027 franchises in this room are already claimed');
          if (targetTeam.owner_user_id && String(targetTeam.owner_user_id) !== input.user.id) {
            throw new Error('Selected franchise is already claimed by another owner');
          }
          assignedTeamId = String(targetTeam.id);
          db.prepare('UPDATE teams SET owner_user_id = ? WHERE id = ?').run(input.user.id, assignedTeamId);
        } else {
          // Custom mode: join existing unowned team or create a new team up to max_teams
          if (input.teamId) {
            const existingTeam = db
              .prepare('SELECT * FROM teams WHERE id = ? AND room_id = ?')
              .get(input.teamId, roomId) as Record<string, unknown> | undefined;
            if (!existingTeam) throw new Error('Selected team not found');
            if (existingTeam.owner_user_id && String(existingTeam.owner_user_id) !== input.user.id) {
              throw new Error('Team already owned');
            }
            assignedTeamId = String(existingTeam.id);
            db.prepare('UPDATE teams SET owner_user_id = ? WHERE id = ?').run(input.user.id, assignedTeamId);
          } else {
            if (currentTeamsCount >= Number(roomRow.max_teams)) {
              throw new Error(`Room is full (maximum ${roomRow.max_teams} teams reached)`);
            }
            const rawName = (input.customTeamName || `${input.user.displayName} XI`).trim();
            const rawShort = (
              input.customTeamShortName ||
              rawName
                .split(/\s+/)
                .map((w) => w[0])
                .join('')
                .slice(0, 4)
            )
              .toUpperCase()
              .replace(/[^A-Z0-9]/g, '');

            let shortName = rawShort || `T${currentTeamsCount + 1}`;
            if (
              db
                .prepare('SELECT id FROM teams WHERE room_id = ? AND short_name = ?')
                .get(roomId, shortName)
            ) {
              shortName = `${shortName.slice(0, 3)}${currentTeamsCount + 1}`;
            }

            assignedTeamId = newUuid();
            const budget = Number(roomRow.team_budget_lakhs);
            db.prepare(
              `INSERT INTO teams (
                id, room_id, owner_user_id, name, short_name, logo_key, primary_color, secondary_color,
                total_purse_lakhs, spent_lakhs, remaining_purse_lakhs, retained_count, retained_overseas_count,
                players_count, overseas_count, indian_count, is_franchise_preset, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, '#0F172A', ?, 0, ?, 0, 0, 0, 0, 0, 0, ?)`
            ).run(
              assignedTeamId,
              roomId,
              input.user.id,
              rawName,
              shortName,
              shortName,
              input.customTeamColor || '#F59E0B',
              budget,
              budget,
              now
            );
          }
        }
      }

      db.prepare(
        `INSERT INTO room_participants (id, room_id, user_id, display_name, role, status, is_ready, team_id, joined_at, last_seen_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        newUuid(),
        roomId,
        input.user.id,
        input.user.displayName,
        input.role,
        status,
        input.role === 'spectator' ? 1 : 0,
        assignedTeamId,
        now,
        now
      );

      this.logEvent(roomId, input.user.id, 'participant_joined', {
        displayName: input.user.displayName,
        role: input.role,
        status,
      });
    });

    const snap = await this.getRoomSnapshot(code, input.user);
    if (!snap) throw new Error('Room not found');
    return snap;
  }

  async leaveRoom(code: string, user: UserSession): Promise<{ closedRoom: boolean }> {
    const db = getSqliteDb();
    const cleanCode = code.trim().toUpperCase();
    let closedRoom = false;

    withImmediateTx(db, () => {
      const room = db.prepare('SELECT * FROM auction_rooms WHERE code = ?').get(cleanCode) as
        | Record<string, unknown>
        | undefined;
      if (!room) throw new Error('Room not found');
      const roomId = String(room.id);

      if (String(room.host_id) === user.id) {
        db.prepare(
          `UPDATE auction_rooms
           SET status = 'completed', bidding_status = 'idle', timer_ends_at = NULL, timer_remaining_ms = NULL, updated_at = ?
           WHERE id = ?`
        ).run(new Date().toISOString(), roomId);
        this.logEvent(roomId, user.id, 'room_closed_by_host', { hostName: user.displayName });
        closedRoom = true;
        return;
      }

      const part = db
        .prepare('SELECT * FROM room_participants WHERE room_id = ? AND user_id = ?')
        .get(roomId, user.id) as Record<string, unknown> | undefined;
      if (!part) return;

      if (part.team_id) {
        const teamId = String(part.team_id);
        const hasActivity = (
          db
            .prepare(
              `SELECT (SELECT COUNT(*) FROM purchases WHERE team_id = ?) + (SELECT COUNT(*) FROM bids WHERE team_id = ?) as cnt`
            )
            .get(teamId, teamId) as { cnt: number }
        ).cnt;

        if (room.auction_type === 'custom' && hasActivity === 0) {
          db.prepare('DELETE FROM teams WHERE id = ?').run(teamId);
        } else {
          db.prepare('UPDATE teams SET owner_user_id = NULL WHERE id = ?').run(teamId);
        }
      }

      db.prepare('DELETE FROM room_participants WHERE id = ?').run(String(part.id));
      this.logEvent(roomId, user.id, 'participant_left', { displayName: user.displayName });
    });

    return { closedRoom };
  }

  async manageParticipant(params: {
    code: string;
    actor: UserSession;
    participantId: string;
    action: 'approve' | 'reject' | 'toggle_ready' | 'assign_team' | 'remove_participant';
    teamId?: string | null;
  }): Promise<RoomSnapshot> {
    const db = getSqliteDb();
    const code = params.code.toUpperCase();

    withImmediateTx(db, () => {
      const room = db.prepare('SELECT * FROM auction_rooms WHERE code = ?').get(code) as
        | Record<string, unknown>
        | undefined;
      if (!room) throw new Error('Room not found');
      const roomId = String(room.id);

      const participant = db
        .prepare('SELECT * FROM room_participants WHERE id = ? AND room_id = ?')
        .get(params.participantId, roomId) as Record<string, unknown> | undefined;
      if (!participant) throw new Error('Participant not found');

      if (params.action === 'toggle_ready') {
        if (String(participant.user_id) !== params.actor.id && String(room.host_id) !== params.actor.id) {
          throw new Error('Unauthorized');
        }
        const nextReady = participant.is_ready ? 0 : 1;
        db.prepare('UPDATE room_participants SET is_ready = ? WHERE id = ?').run(
          nextReady,
          params.participantId
        );
        return;
      }

      if (String(room.host_id) !== params.actor.id) {
        throw new Error('Only the host can manage room participants');
      }

      if (params.action === 'approve') {
        db.prepare("UPDATE room_participants SET status = 'approved' WHERE id = ?").run(
          params.participantId
        );
      } else if (params.action === 'reject') {
        db.prepare("UPDATE room_participants SET status = 'rejected', team_id = NULL WHERE id = ?").run(
          params.participantId
        );
        if (participant.team_id) {
          db.prepare('UPDATE teams SET owner_user_id = NULL WHERE id = ?').run(
            String(participant.team_id)
          );
        }
      } else if (params.action === 'remove_participant') {
        if (String(participant.role) === 'host') {
          throw new Error('Cannot remove the room host');
        }
        if (participant.team_id) {
          const teamId = String(participant.team_id);
          const hasActivity = (
            db
              .prepare(
                `SELECT (SELECT COUNT(*) FROM purchases WHERE team_id = ?) + (SELECT COUNT(*) FROM bids WHERE team_id = ?) as cnt`
              )
              .get(teamId, teamId) as { cnt: number }
          ).cnt;
          if (room.auction_type === 'custom' && hasActivity === 0) {
            db.prepare('DELETE FROM teams WHERE id = ?').run(teamId);
          } else {
            db.prepare('UPDATE teams SET owner_user_id = NULL WHERE id = ?').run(teamId);
          }
        }
        db.prepare('DELETE FROM room_participants WHERE id = ?').run(params.participantId);
        this.logEvent(roomId, params.actor.id, 'participant_removed', {
          removedName: String(participant.display_name),
        });
      } else if (params.action === 'assign_team') {
        const prevTeamId = participant.team_id ? String(participant.team_id) : null;
        if (prevTeamId) {
          db.prepare('UPDATE teams SET owner_user_id = NULL WHERE id = ?').run(prevTeamId);
        }
        if (params.teamId) {
          const team = db
            .prepare('SELECT * FROM teams WHERE id = ? AND room_id = ?')
            .get(params.teamId, roomId) as Record<string, unknown> | undefined;
          if (!team) throw new Error('Team not found');
          // Unlink any previous owner from that team
          db.prepare('UPDATE room_participants SET team_id = NULL WHERE room_id = ? AND team_id = ?').run(
            roomId,
            params.teamId
          );
          db.prepare('UPDATE teams SET owner_user_id = ? WHERE id = ?').run(
            String(participant.user_id),
            params.teamId
          );
          db.prepare('UPDATE room_participants SET team_id = ? WHERE id = ?').run(
            params.teamId,
            params.participantId
          );
        } else {
          db.prepare('UPDATE room_participants SET team_id = NULL WHERE id = ?').run(
            params.participantId
          );
        }
      }
    });

    const snap = await this.getRoomSnapshot(code, params.actor);
    if (!snap) throw new Error('Room not found');
    return snap;
  }

  async manageQueue(params: {
    code: string;
    actor: UserSession;
    action: 'add_players' | 'remove_player' | 'reorder' | 'reorder_categories' | 'move_to_set' | 'reset_unsold';
    playerIds?: string[];
    queueId?: string;
    direction?: 'up' | 'down';
    categoryOrder?: QueueCategoryKey[];
    setNumber?: number;
    setCode?: string;
  }): Promise<RoomSnapshot> {
    const db = getSqliteDb();
    const code = params.code.toUpperCase();

    withImmediateTx(db, () => {
      const room = db.prepare('SELECT * FROM auction_rooms WHERE code = ?').get(code) as
        | Record<string, unknown>
        | undefined;
      if (!room) throw new Error('Room not found');
      if (String(room.host_id) !== params.actor.id) {
        throw new Error('Only the host can modify the auction queue');
      }
      const roomId = String(room.id);
      const now = new Date().toISOString();

      if (params.action === 'add_players' && params.playerIds?.length) {
        let maxOrder = (
          db
            .prepare('SELECT COALESCE(MAX(order_index), 0) as m FROM auction_queue WHERE room_id = ?')
            .get(roomId) as { m: number }
        ).m;
        const getP = db.prepare('SELECT id, set_number, set_code FROM players WHERE id = ?');
        const ins = db.prepare(
          `INSERT OR IGNORE INTO auction_queue (id, room_id, player_id, set_number, set_code, order_index, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'queued', ?)`
        );
        for (const pid of params.playerIds) {
          const p = getP.get(pid) as { id: string; set_number: number; set_code: string } | undefined;
          if (p) {
            maxOrder += 1;
            ins.run(newUuid(), roomId, p.id, p.set_number, p.set_code, maxOrder, now);
          }
        }
      } else if (params.action === 'remove_player' && params.queueId) {
        const q = db
          .prepare('SELECT status FROM auction_queue WHERE id = ? AND room_id = ?')
          .get(params.queueId, roomId) as { status: string } | undefined;
        if (!q) throw new Error('Queue item not found');
        if (q.status === 'sold' || q.status === 'active') {
          throw new Error('Cannot remove an active or sold player');
        }
        db.prepare('DELETE FROM auction_queue WHERE id = ?').run(params.queueId);
      } else if (params.action === 'reorder' && params.queueId && params.direction) {
        const items = db
          .prepare("SELECT id, order_index FROM auction_queue WHERE room_id = ? AND status = 'queued' ORDER BY order_index ASC")
          .all(roomId) as Array<{ id: string; order_index: number }>;
        const idx = items.findIndex((i) => i.id === params.queueId);
        if (idx !== -1) {
          const swapIdx = params.direction === 'up' ? idx - 1 : idx + 1;
          if (swapIdx >= 0 && swapIdx < items.length) {
            const a = items[idx];
            const b = items[swapIdx];
            db.prepare('UPDATE auction_queue SET order_index = ? WHERE id = ?').run(b.order_index, a.id);
            db.prepare('UPDATE auction_queue SET order_index = ? WHERE id = ?').run(a.order_index, b.id);
          }
        }
      } else if (params.action === 'reorder_categories' && params.categoryOrder?.length) {
        const queuedItems = db
          .prepare(
            `SELECT q.id, q.order_index, p.is_legend, p.role
             FROM auction_queue q
             JOIN players p ON p.id = q.player_id
             WHERE q.room_id = ? AND q.status = 'queued'
             ORDER BY q.order_index ASC`
          )
          .all(roomId) as Array<{ id: string; order_index: number; is_legend: number; role: string }>;

        if (queuedItems.length > 0) {
          const slots = queuedItems.map((x) => x.order_index).sort((a, b) => a - b);
          const rankMap = new Map<string, number>();
          params.categoryOrder.forEach((cat, idx) => rankMap.set(cat, idx));

          const sorted = [...queuedItems].sort((a, b) => {
            const catA = a.is_legend ? 'Legend' : a.role;
            const catB = b.is_legend ? 'Legend' : b.role;
            const rA = rankMap.get(catA) ?? 999;
            const rB = rankMap.get(catB) ?? 999;
            if (rA !== rB) return rA - rB;
            return a.order_index - b.order_index;
          });

          const upd = db.prepare('UPDATE auction_queue SET order_index = ? WHERE id = ?');
          sorted.forEach((item, idx) => {
            upd.run(slots[idx], item.id);
          });
          this.logEvent(roomId, params.actor.id, 'queue_categories_reordered', {
            categoryOrder: params.categoryOrder,
          });
        }
      } else if (params.action === 'move_to_set' && params.queueId) {
        db.prepare('UPDATE auction_queue SET set_number = ?, set_code = ? WHERE id = ? AND room_id = ?').run(
          params.setNumber ?? 1,
          params.setCode || 'CUSTOM',
          params.queueId,
          roomId
        );
      } else if (params.action === 'reset_unsold') {
        db.prepare("UPDATE auction_queue SET status = 'queued' WHERE room_id = ? AND status IN ('unsold', 'skipped')").run(
          roomId
        );
        this.logEvent(roomId, params.actor.id, 'accelerated_round_queued', {});
      }
    });

    const snap = await this.getRoomSnapshot(code, params.actor);
    if (!snap) throw new Error('Room not found');
    return snap;
  }

  private introduceNextInTx(
    roomId: string,
    targetQueueId?: string
  ): { queueId: string; playerId: string } | null {
    const db = getSqliteDb();
    let nextRow: { id: string; player_id: string } | undefined;

    if (targetQueueId) {
      nextRow = db
        .prepare("SELECT id, player_id FROM auction_queue WHERE id = ? AND room_id = ? AND status IN ('queued', 'unsold', 'skipped')")
        .get(targetQueueId, roomId) as { id: string; player_id: string } | undefined;
    } else {
      nextRow = db
        .prepare("SELECT id, player_id FROM auction_queue WHERE room_id = ? AND status = 'queued' ORDER BY order_index ASC LIMIT 1")
        .get(roomId) as { id: string; player_id: string } | undefined;
    }

    if (!nextRow) {
      db.prepare(
        `UPDATE auction_rooms
         SET current_queue_id = NULL, current_player_id = NULL, current_bid_lakhs = 0,
             current_bidder_team_id = NULL, previous_bidder_team_id = NULL,
             bidding_status = 'idle', timer_ends_at = NULL, timer_remaining_ms = NULL, updated_at = ?
         WHERE id = ?`
      ).run(new Date().toISOString(), roomId);
      return null;
    }

    // Demote any currently active item back to queued if it wasn't finalized
    db.prepare("UPDATE auction_queue SET status = 'queued' WHERE room_id = ? AND status = 'active'").run(roomId);
    db.prepare("UPDATE auction_queue SET status = 'active' WHERE id = ?").run(nextRow.id);
    db.prepare(
      `UPDATE auction_rooms
       SET current_queue_id = ?, current_player_id = ?, current_bid_lakhs = 0,
           current_bidder_team_id = NULL, previous_bidder_team_id = NULL,
           bidding_status = 'idle', timer_ends_at = NULL, timer_remaining_ms = NULL, updated_at = ?
       WHERE id = ?`
    ).run(nextRow.id, nextRow.player_id, new Date().toISOString(), roomId);

    return { queueId: nextRow.id, playerId: nextRow.player_id };
  }

  async hostAction(params: {
    code: string;
    actor: UserSession;
    action: HostActionType;
    playerId?: string;
    queueId?: string;
  }): Promise<RoomSnapshot> {
    const db = getSqliteDb();
    const code = params.code.toUpperCase();
    const now = new Date();
    const nowIso = now.toISOString();

    withImmediateTx(db, () => {
      const roomRow = db.prepare('SELECT * FROM auction_rooms WHERE code = ?').get(code) as
        | Record<string, unknown>
        | undefined;
      if (!roomRow) throw new Error('Room not found');
      if (String(roomRow.host_id) !== params.actor.id) {
        throw new Error('Only the host can perform auction controls');
      }

      const room = rowToRoom(roomRow);
      const roomId = room.id;

      switch (params.action) {
        case 'start_auction': {
          const queuedCount = (
            db
              .prepare("SELECT COUNT(*) as cnt FROM auction_queue WHERE room_id = ? AND status IN ('queued', 'active')")
              .get(roomId) as { cnt: number }
          ).cnt;
          if (queuedCount === 0) throw new Error('Add at least one player to the auction queue before starting');

          db.prepare("UPDATE auction_rooms SET status = 'live', updated_at = ? WHERE id = ?").run(
            nowIso,
            roomId
          );
          if (!room.currentQueueId) {
            this.introduceNextInTx(roomId);
          }
          this.logEvent(roomId, params.actor.id, 'auction_started', {});
          break;
        }

        case 'introduce_player': {
          let targetQueueId = params.queueId;
          if (!targetQueueId && params.playerId) {
            const q = db
              .prepare('SELECT id FROM auction_queue WHERE room_id = ? AND player_id = ?')
              .get(roomId, params.playerId) as { id: string } | undefined;
            targetQueueId = q?.id;
          }
          const introduced = this.introduceNextInTx(roomId, targetQueueId);
          if (introduced) {
            this.logEvent(roomId, params.actor.id, 'player_introduced', introduced);
          }
          break;
        }

        case 'start_bidding': {
          if (!room.currentPlayerId || !room.currentQueueId) {
            const intro = this.introduceNextInTx(roomId);
            if (!intro) throw new Error('No queued players remaining');
          }
          const endsAt = new Date(now.getTime() + room.timerDurationSec * 1000).toISOString();
          db.prepare(
            `UPDATE auction_rooms
             SET status = 'live', bidding_status = 'bidding', timer_ends_at = ?, timer_remaining_ms = NULL, updated_at = ?
             WHERE id = ?`
          ).run(endsAt, nowIso, roomId);
          this.logEvent(roomId, params.actor.id, 'bidding_started', { timerEndsAt: endsAt });
          break;
        }

        case 'pause': {
          const remMs = room.timerEndsAt
            ? Math.max(1000, new Date(room.timerEndsAt).getTime() - now.getTime())
            : room.timerDurationSec * 1000;
          db.prepare(
            `UPDATE auction_rooms
             SET status = 'paused', bidding_status = 'paused', timer_ends_at = NULL, timer_remaining_ms = ?, updated_at = ?
             WHERE id = ?`
          ).run(remMs, nowIso, roomId);
          this.logEvent(roomId, params.actor.id, 'auction_paused', { remainingMs: remMs });
          break;
        }

        case 'resume': {
          const remMs = room.timerRemainingMs ?? room.timerDurationSec * 1000;
          const endsAt = new Date(now.getTime() + remMs).toISOString();
          db.prepare(
            `UPDATE auction_rooms
             SET status = 'live', bidding_status = 'bidding', timer_ends_at = ?, timer_remaining_ms = NULL, updated_at = ?
             WHERE id = ?`
          ).run(endsAt, nowIso, roomId);
          this.logEvent(roomId, params.actor.id, 'auction_resumed', { timerEndsAt: endsAt });
          break;
        }

        case 'reset_timer': {
          const endsAt = new Date(now.getTime() + room.timerDurationSec * 1000).toISOString();
          db.prepare(
            'UPDATE auction_rooms SET timer_ends_at = ?, timer_remaining_ms = NULL, updated_at = ? WHERE id = ?'
          ).run(endsAt, nowIso, roomId);
          this.logEvent(roomId, params.actor.id, 'timer_reset', { timerEndsAt: endsAt });
          break;
        }

        case 'skip_player': {
          if (room.currentQueueId) {
            db.prepare("UPDATE auction_queue SET status = 'skipped' WHERE id = ?").run(room.currentQueueId);
            this.logEvent(roomId, params.actor.id, 'player_skipped', { playerId: room.currentPlayerId });
          }
          this.introduceNextInTx(roomId);
          break;
        }

        case 'declare_sold': {
          if (!room.currentQueueId || !room.currentPlayerId) throw new Error('No active player');
          if (!room.currentBidderTeamId || room.currentBidLakhs <= 0) {
            throw new Error('No bids placed on this player; declare unsold instead');
          }

          const teamRow = db
            .prepare('SELECT * FROM teams WHERE id = ? AND room_id = ?')
            .get(room.currentBidderTeamId, roomId) as Record<string, unknown> | undefined;
          if (!teamRow) throw new Error('Highest bidder team not found');
          const team = rowToTeam(teamRow);

          const pRow = db.prepare('SELECT * FROM players WHERE id = ?').get(room.currentPlayerId) as Record<
            string,
            unknown
          >;
          const player = rowToPlayer(pRow);

          if (team.remainingPurseLakhs < room.currentBidLakhs) {
            throw new Error('Winning team does not have sufficient purse remaining');
          }

          const existingSold = db
            .prepare("SELECT id FROM purchases WHERE room_id = ? AND player_id = ? AND status = 'sold'")
            .get(roomId, player.id);
          if (existingSold) throw new Error('Player has already been sold in this auction');

          const bidRows = db
            .prepare(
              `SELECT b.team_id, t.short_name as team_short_name, b.amount_lakhs, b.created_at
               FROM bids b JOIN teams t ON t.id = b.team_id
               WHERE b.queue_id = ? ORDER BY b.created_at ASC`
            )
            .all(room.currentQueueId) as Array<Record<string, unknown>>;

          const snapshot = bidRows.map((b) => ({
            teamId: String(b.team_id),
            teamShortName: String(b.team_short_name),
            amountLakhs: Number(b.amount_lakhs),
            createdAt: String(b.created_at),
          }));

          const purchaseId = newUuid();
          db.prepare(
            `INSERT INTO purchases (
              id, room_id, queue_id, player_id, team_id, base_price_lakhs, final_price_lakhs,
              status, bid_count, bid_history_snapshot, sold_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'sold', ?, ?, ?)`
          ).run(
            purchaseId,
            roomId,
            room.currentQueueId,
            player.id,
            team.id,
            player.basePriceLakhs,
            room.currentBidLakhs,
            snapshot.length,
            JSON.stringify(snapshot),
            nowIso
          );

          db.prepare(
            `UPDATE teams
             SET spent_lakhs = spent_lakhs + ?,
                 remaining_purse_lakhs = remaining_purse_lakhs - ?,
                 players_count = players_count + 1,
                 overseas_count = overseas_count + ?,
                 indian_count = indian_count + ?
             WHERE id = ?`
          ).run(
            room.currentBidLakhs,
            room.currentBidLakhs,
            player.isOverseas ? 1 : 0,
            player.isOverseas ? 0 : 1,
            team.id
          );

          db.prepare(
            `INSERT INTO team_squads (
              id, room_id, team_id, player_id, player_name, country, role, is_overseas, is_capped,
              acquisition_type, purchase_price_lakhs, purchase_id, is_playing_xi, batting_order, acquired_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'bought', ?, ?, 0, NULL, ?)`
          ).run(
            newUuid(),
            roomId,
            team.id,
            player.id,
            player.fullName,
            player.country,
            player.role,
            player.isOverseas ? 1 : 0,
            player.isCapped ? 1 : 0,
            room.currentBidLakhs,
            purchaseId,
            nowIso
          );

          db.prepare("UPDATE auction_queue SET status = 'sold' WHERE id = ?").run(room.currentQueueId);
          db.prepare(
            `UPDATE auction_rooms
             SET bidding_status = 'sold', timer_ends_at = NULL, timer_remaining_ms = NULL,
                 last_sale_id = ?, updated_at = ?
             WHERE id = ?`
          ).run(purchaseId, nowIso, roomId);

          this.logEvent(roomId, params.actor.id, 'player_sold', {
            purchaseId,
            playerId: player.id,
            playerName: player.fullName,
            teamId: team.id,
            teamShortName: team.shortName,
            finalPriceLakhs: room.currentBidLakhs,
          });
          break;
        }

        case 'declare_unsold': {
          if (!room.currentQueueId || !room.currentPlayerId) throw new Error('No active player');
          const pRow = db.prepare('SELECT * FROM players WHERE id = ?').get(room.currentPlayerId) as Record<
            string,
            unknown
          >;
          const player = rowToPlayer(pRow);

          const purchaseId = newUuid();
          db.prepare(
            `INSERT INTO purchases (
              id, room_id, queue_id, player_id, team_id, base_price_lakhs, final_price_lakhs,
              status, bid_count, bid_history_snapshot, sold_at
            ) VALUES (?, ?, ?, ?, NULL, ?, 0, 'unsold', 0, '[]', ?)`
          ).run(purchaseId, roomId, room.currentQueueId, player.id, player.basePriceLakhs, nowIso);

          db.prepare("UPDATE auction_queue SET status = 'unsold' WHERE id = ?").run(room.currentQueueId);
          db.prepare(
            `UPDATE auction_rooms
             SET bidding_status = 'unsold', timer_ends_at = NULL, timer_remaining_ms = NULL, updated_at = ?
             WHERE id = ?`
          ).run(nowIso, roomId);

          this.logEvent(roomId, params.actor.id, 'player_unsold', {
            purchaseId,
            playerId: player.id,
            playerName: player.fullName,
          });
          break;
        }

        case 'undo_last_sale': {
          if (!room.lastSaleId) throw new Error('No recent sale available to undo');
          const purchase = db
            .prepare('SELECT * FROM purchases WHERE id = ? AND room_id = ?')
            .get(room.lastSaleId, roomId) as Record<string, unknown> | undefined;
          if (!purchase || purchase.status !== 'sold') {
            throw new Error('Last sale cannot be reverted');
          }
          const playerRow = db
            .prepare('SELECT * FROM players WHERE id = ?')
            .get(String(purchase.player_id)) as Record<string, unknown>;
          const player = rowToPlayer(playerRow);
          const finalPrice = Number(purchase.final_price_lakhs);

          db.prepare(
            `UPDATE teams
             SET spent_lakhs = MAX(0, spent_lakhs - ?),
                 remaining_purse_lakhs = remaining_purse_lakhs + ?,
                 players_count = MAX(0, players_count - 1),
                 overseas_count = MAX(0, overseas_count - ?),
                 indian_count = MAX(0, indian_count - ?)
             WHERE id = ?`
          ).run(
            finalPrice,
            finalPrice,
            player.isOverseas ? 1 : 0,
            player.isOverseas ? 0 : 1,
            String(purchase.team_id)
          );

          db.prepare('DELETE FROM team_squads WHERE purchase_id = ?').run(String(purchase.id));
          db.prepare("UPDATE purchases SET status = 'reverted' WHERE id = ?").run(String(purchase.id));
          db.prepare('DELETE FROM bids WHERE queue_id = ?').run(String(purchase.queue_id));

          if (room.currentQueueId && room.currentQueueId !== String(purchase.queue_id)) {
            db.prepare("UPDATE auction_queue SET status = 'queued' WHERE id = ? AND status = 'active'").run(
              room.currentQueueId
            );
          }

          db.prepare("UPDATE auction_queue SET status = 'active' WHERE id = ?").run(String(purchase.queue_id));
          db.prepare(
            `UPDATE auction_rooms
             SET current_queue_id = ?, current_player_id = ?, current_bid_lakhs = 0,
                 current_bidder_team_id = NULL, previous_bidder_team_id = NULL,
                 bidding_status = 'idle', timer_ends_at = NULL, timer_remaining_ms = NULL,
                 last_sale_id = NULL, status = 'live', updated_at = ?
             WHERE id = ?`
          ).run(String(purchase.queue_id), player.id, nowIso, roomId);

          this.logEvent(roomId, params.actor.id, 'sale_reverted', {
            purchaseId: String(purchase.id),
            playerId: player.id,
            playerName: player.fullName,
          });
          break;
        }

        case 'restart_auction': {
          db.prepare('DELETE FROM bids WHERE room_id = ?').run(roomId);
          db.prepare('DELETE FROM purchases WHERE room_id = ?').run(roomId);
          db.prepare("DELETE FROM team_squads WHERE room_id = ? AND acquisition_type = 'bought'").run(roomId);

          if (room.auctionType === 'ipl_2027') {
            const franchises = franchisesSeed as FranchiseSeed[];
            for (const fr of franchises) {
              db.prepare(
                `UPDATE teams
                 SET spent_lakhs = ?, remaining_purse_lakhs = ?,
                     players_count = ?, overseas_count = ?, indian_count = ?
                 WHERE room_id = ? AND short_name = ?`
              ).run(
                fr.purseSpentLakhs,
                fr.purseRemainingLakhs,
                fr.retainedCount,
                fr.retainedOverseasCount,
                fr.retainedCount - fr.retainedOverseasCount,
                roomId,
                fr.shortName
              );
            }
          } else {
            db.prepare(
              `UPDATE teams
               SET spent_lakhs = 0, remaining_purse_lakhs = total_purse_lakhs,
                   players_count = 0, overseas_count = 0, indian_count = 0
               WHERE room_id = ?`
            ).run(roomId);
          }

          db.prepare("UPDATE auction_queue SET status = 'queued' WHERE room_id = ?").run(roomId);
          db.prepare(
            `UPDATE auction_rooms
             SET status = 'waiting', current_queue_id = NULL, current_player_id = NULL,
                 current_bid_lakhs = 0, current_bidder_team_id = NULL, previous_bidder_team_id = NULL,
                 bidding_status = 'idle', timer_ends_at = NULL, timer_remaining_ms = NULL,
                 last_sale_id = NULL, updated_at = ?
             WHERE id = ?`
          ).run(nowIso, roomId);

          this.logEvent(roomId, params.actor.id, 'auction_restarted', {});
          break;
        }

        case 'toggle_auto_bid': {
          const next = room.autoBidEnabled ? 0 : 1;
          db.prepare('UPDATE auction_rooms SET auto_bid_enabled = ?, updated_at = ? WHERE id = ?').run(
            next,
            nowIso,
            roomId
          );
          this.logEvent(roomId, params.actor.id, 'auto_bid_toggled', { enabled: Boolean(next) });
          break;
        }

        case 'end_auction': {
          db.prepare(
            `UPDATE auction_rooms
             SET status = 'completed', bidding_status = 'idle', timer_ends_at = NULL, timer_remaining_ms = NULL, updated_at = ?
             WHERE id = ?`
          ).run(nowIso, roomId);
          this.logEvent(roomId, params.actor.id, 'auction_completed', {});
          break;
        }
      }
    });

    const snap = await this.getRoomSnapshot(code, params.actor);
    if (!snap) throw new Error('Room not found');
    return snap;
  }

  async placeBid(params: {
    code: string;
    actor: UserSession;
    teamId: string;
    amountLakhs?: number;
    isAutoBid?: boolean;
  }): Promise<{ snapshot: RoomSnapshot; amountLakhs: number }> {
    const db = getSqliteDb();
    const code = params.code.toUpperCase();
    const now = new Date();
    const nowIso = now.toISOString();
    let placedAmount = 0;

    withImmediateTx(db, () => {
      const roomRow = db.prepare('SELECT * FROM auction_rooms WHERE code = ?').get(code) as
        | Record<string, unknown>
        | undefined;
      if (!roomRow) throw new Error('Auction room not found');
      const room = rowToRoom(roomRow);

      if (!room.currentQueueId || !room.currentPlayerId) {
        throw new Error('No player currently on the auction block');
      }

      const teamRow = db
        .prepare('SELECT * FROM teams WHERE id = ? AND room_id = ?')
        .get(params.teamId, room.id) as Record<string, unknown> | undefined;
      if (!teamRow) throw new Error('Team not found in this auction room');
      const team = rowToTeam(teamRow);

      if (!params.isAutoBid) {
        const part = db
          .prepare("SELECT * FROM room_participants WHERE room_id = ? AND user_id = ? AND status = 'approved'")
          .get(room.id, params.actor.id) as Record<string, unknown> | undefined;
        if (!part || (team.ownerUserId !== params.actor.id && String(part.team_id) !== team.id)) {
          throw new Error('You are not authorized to bid for this team');
        }
      }

      const pRow = db
        .prepare(
          `SELECT p.*, s.test_caps, s.odi_caps, s.t20_caps, s.ipl_matches, s.ipl_2026_matches,
                  s.runs, s.batting_average, s.strike_rate, s.wickets, s.bowling_economy, s.previous_auction_price_lakhs
           FROM players p LEFT JOIN player_statistics s ON s.player_id = p.id WHERE p.id = ?`
        )
        .get(room.currentPlayerId) as Record<string, unknown>;
      const player = rowToPlayer(pRow);

      const check = validateTeamBid({
        room,
        team,
        player,
        requestedAmountLakhs: params.amountLakhs,
        nowMs: now.getTime(),
      });

      if (!check.valid) {
        throw new Error(check.reason || 'Invalid bid');
      }

      placedAmount = params.amountLakhs ?? check.requiredMinBidLakhs;

      db.prepare(
        `INSERT INTO bids (id, room_id, queue_id, player_id, team_id, user_id, amount_lakhs, is_auto_bid, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        newUuid(),
        room.id,
        room.currentQueueId,
        player.id,
        team.id,
        params.isAutoBid ? null : params.actor.id,
        placedAmount,
        params.isAutoBid ? 1 : 0,
        nowIso
      );

      // Extend timer to at least min(timerDurationSec, 10) seconds
      const minWindowMs = Math.min(room.timerDurationSec, 10) * 1000;
      const currentEndMs = room.timerEndsAt ? new Date(room.timerEndsAt).getTime() : now.getTime();
      const nextEndIso = new Date(Math.max(currentEndMs, now.getTime() + minWindowMs)).toISOString();

      db.prepare(
        `UPDATE auction_rooms
         SET previous_bidder_team_id = current_bidder_team_id,
             current_bidder_team_id = ?,
             current_bid_lakhs = ?,
             timer_ends_at = ?,
             updated_at = ?
         WHERE id = ?`
      ).run(team.id, placedAmount, nextEndIso, nowIso, room.id);

      this.logEvent(room.id, params.isAutoBid ? null : params.actor.id, 'bid_placed', {
        teamId: team.id,
        teamShortName: team.shortName,
        playerId: player.id,
        amountLakhs: placedAmount,
        isAutoBid: Boolean(params.isAutoBid),
      });
    });

    const snapshot = await this.getRoomSnapshot(code, params.actor);
    if (!snapshot) throw new Error('Room not found');
    return { snapshot, amountLakhs: placedAmount };
  }

  async triggerAutoBidIfEligible(code: string): Promise<RoomSnapshot | null> {
    const snap = await this.getRoomSnapshot(code, null);
    if (!snap) return null;
    const { room, teams, currentPlayer } = snap;
    if (!room.autoBidEnabled || room.status !== 'live' || room.biddingStatus !== 'bidding' || !currentPlayer) {
      return null;
    }

    // Only unclaimed teams participate as CPU/Auto-bidders
    const aiTeams = teams.filter((t) => !t.ownerUserId && t.id !== room.currentBidderTeamId);
    if (aiTeams.length === 0) return null;

    // Deterministic valuation ceiling based strictly on verified base price + caps + IPL matches
    const matchBonus = Math.min(400, (currentPlayer.stats.iplMatches || 0) * 3);
    const cappedBonus = currentPlayer.isCapped ? 150 : 20;
    const valuationCeiling = Math.min(
      1400,
      currentPlayer.basePriceLakhs * 3 + matchBonus + cappedBonus
    );

    const nextBid = calculateNextMinBidLakhs(
      room.currentBidLakhs,
      currentPlayer.basePriceLakhs,
      room.minBidIncrementLakhs,
      room.bidIncrementBrackets,
      room.enforceRules
    );

    if (nextBid > valuationCeiling) return null;

    const eligible = aiTeams.filter(
      (team) =>
        validateTeamBid({
          room,
          team,
          player: currentPlayer,
          requestedAmountLakhs: nextBid,
        }).valid
    );

    if (eligible.length === 0) return null;
    // Pick team with highest remaining purse
    eligible.sort((a, b) => b.remainingPurseLakhs - a.remainingPurseLakhs);
    const chosen = eligible[0];

    try {
      const res = await this.placeBid({
        code,
        actor: {
          id: room.hostId,
          email: 'autobid@iplarena.dev',
          displayName: 'Auto Bid Engine',
          role: 'host',
          authMode: 'local',
        },
        teamId: chosen.id,
        amountLakhs: nextBid,
        isAutoBid: true,
      });
      return res.snapshot;
    } catch {
      return null;
    }
  }

  async updatePlayingXi(params: {
    code: string;
    actor: UserSession;
    teamId: string;
    squadIds: string[];
  }): Promise<RoomSnapshot> {
    const db = getSqliteDb();
    const code = params.code.toUpperCase();

    withImmediateTx(db, () => {
      const room = db.prepare('SELECT id FROM auction_rooms WHERE code = ?').get(code) as
        | { id: string }
        | undefined;
      if (!room) throw new Error('Room not found');

      const team = db
        .prepare('SELECT * FROM teams WHERE id = ? AND room_id = ?')
        .get(params.teamId, room.id) as Record<string, unknown> | undefined;
      if (!team) throw new Error('Team not found');
      if (String(team.owner_user_id) !== params.actor.id) {
        throw new Error('You can only edit Playing XI for your own team');
      }

      if (params.squadIds.length > 11) {
        throw new Error('Playing XI cannot exceed 11 players');
      }

      const uniqueIds = Array.from(new Set(params.squadIds));
      if (uniqueIds.length > 0) {
        const placeholders = uniqueIds.map(() => '?').join(',');
        const selected = db
          .prepare(
            `SELECT id, is_overseas FROM team_squads WHERE team_id = ? AND id IN (${placeholders})`
          )
          .all(params.teamId, ...uniqueIds) as Array<{ id: string; is_overseas: number }>;

        if (selected.length !== uniqueIds.length) {
          throw new Error('All selected players must belong to your team');
        }
        const osCount = selected.filter((s) => Boolean(s.is_overseas)).length;
        if (osCount > 4) {
          throw new Error('IPL Playing XI allows a maximum of 4 overseas players');
        }
      }

      db.prepare('UPDATE team_squads SET is_playing_xi = 0, batting_order = NULL WHERE team_id = ?').run(
        params.teamId
      );
      uniqueIds.forEach((sid, idx) => {
        db.prepare('UPDATE team_squads SET is_playing_xi = 1, batting_order = ? WHERE id = ?').run(
          idx + 1,
          sid
        );
      });
    });

    const snap = await this.getRoomSnapshot(code, params.actor);
    if (!snap) throw new Error('Room not found');
    return snap;
  }
}
