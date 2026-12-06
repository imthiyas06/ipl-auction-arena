import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { DatabaseSync as SqliteDatabaseSync } from 'node:sqlite';
import playersSeed from '@/data/ipl2027-players.json';
import { hashPassword } from '../auth';
import { canUseLocalSqlite, isVercelRuntime } from '../env';

type DatabaseSync = SqliteDatabaseSync;

const globalForSqlite = globalThis as unknown as {
  __iplSqliteDb?: DatabaseSync;
  __iplSqliteDbPath?: string;
};

function getDbPath(): string {
  return process.env.SQLITE_DB_PATH || path.join(process.cwd(), 'data', 'auction.db');
}

export function getSqliteDb(): DatabaseSync {
  if (isVercelRuntime() || !canUseLocalSqlite()) {
    throw new Error(
      'SQLite database access is disabled in production and serverless environments. Configure Supabase environment variables instead.'
    );
  }

  const targetPath = getDbPath();
  if (globalForSqlite.__iplSqliteDb && globalForSqlite.__iplSqliteDbPath === targetPath) {
    return globalForSqlite.__iplSqliteDb;
  }

  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const getBuiltinModule = (
    process as unknown as {
      getBuiltinModule?: (id: string) => typeof import('node:sqlite') | undefined;
    }
  ).getBuiltinModule;
  const sqliteModule = getBuiltinModule?.('node:sqlite');
  if (!sqliteModule?.DatabaseSync) {
    throw new Error(
      'Local SQLite mode requires Node.js 22+ (`node:sqlite` unavailable in current runtime).'
    );
  }
  const db = new sqliteModule.DatabaseSync(targetPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
  `);

  initSchema(db);
  seedInitialData(db);

  globalForSqlite.__iplSqliteDb = db;
  globalForSqlite.__iplSqliteDbPath = targetPath;
  return db;
}

export function withImmediateTx<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback error
    }
    throw err;
  }
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      avatar_url TEXT,
      role TEXT NOT NULL DEFAULT 'user',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY,
      room_id TEXT NULL,
      external_id TEXT,
      cricviz_id TEXT,
      serial_no INTEGER,
      set_number INTEGER NOT NULL DEFAULT 1,
      set_code TEXT NOT NULL DEFAULT 'SET1',
      first_name TEXT,
      surname TEXT,
      full_name TEXT NOT NULL,
      country TEXT NOT NULL,
      state_association TEXT,
      dob TEXT,
      age INTEGER,
      photo_url TEXT,
      role TEXT NOT NULL,
      batting_style TEXT,
      bowling_style TEXT,
      capped_status TEXT NOT NULL DEFAULT 'Uncapped',
      is_capped INTEGER NOT NULL DEFAULT 0,
      is_overseas INTEGER NOT NULL DEFAULT 0,
      base_price_lakhs INTEGER NOT NULL,
      previous_team TEXT,
      category TEXT NOT NULL DEFAULT 'Auction',
      is_legend INTEGER NOT NULL DEFAULT 0,
      is_retained INTEGER NOT NULL DEFAULT 0,
      retained_team TEXT,
      is_custom INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS player_statistics (
      player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
      test_caps INTEGER NOT NULL DEFAULT 0,
      odi_caps INTEGER NOT NULL DEFAULT 0,
      t20_caps INTEGER NOT NULL DEFAULT 0,
      ipl_matches INTEGER NOT NULL DEFAULT 0,
      ipl_2026_matches INTEGER NOT NULL DEFAULT 0,
      runs INTEGER,
      batting_average REAL,
      strike_rate REAL,
      wickets INTEGER,
      bowling_economy REAL,
      previous_auction_price_lakhs INTEGER
    );

    CREATE TABLE IF NOT EXISTS auction_rooms (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      host_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      auction_type TEXT NOT NULL DEFAULT 'custom',
      status TEXT NOT NULL DEFAULT 'waiting',
      max_teams INTEGER NOT NULL DEFAULT 10,
      team_budget_lakhs INTEGER NOT NULL DEFAULT 12000,
      max_squad_size INTEGER NOT NULL DEFAULT 25,
      min_squad_size INTEGER NOT NULL DEFAULT 18,
      min_indian_players INTEGER NOT NULL DEFAULT 10,
      min_overseas_players INTEGER NOT NULL DEFAULT 0,
      max_overseas_players INTEGER NOT NULL DEFAULT 8,
      min_bid_increment_lakhs INTEGER NOT NULL DEFAULT 25,
      bid_increment_brackets TEXT NOT NULL,
      timer_duration_sec INTEGER NOT NULL DEFAULT 20,
      auto_bid_enabled INTEGER NOT NULL DEFAULT 0,
      enforce_rules INTEGER NOT NULL DEFAULT 1,
      auto_approve_teams INTEGER NOT NULL DEFAULT 1,
      room_password_hash TEXT,
      current_queue_id TEXT,
      current_player_id TEXT REFERENCES players(id) ON DELETE SET NULL,
      current_bid_lakhs INTEGER NOT NULL DEFAULT 0,
      current_bidder_team_id TEXT,
      previous_bidder_team_id TEXT,
      bidding_status TEXT NOT NULL DEFAULT 'idle',
      timer_ends_at TEXT,
      timer_remaining_ms INTEGER,
      last_sale_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS teams (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
      owner_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      logo_key TEXT NOT NULL DEFAULT 'CUSTOM',
      primary_color TEXT NOT NULL DEFAULT '#F59E0B',
      secondary_color TEXT NOT NULL DEFAULT '#0F172A',
      total_purse_lakhs INTEGER NOT NULL,
      spent_lakhs INTEGER NOT NULL DEFAULT 0,
      remaining_purse_lakhs INTEGER NOT NULL,
      retained_count INTEGER NOT NULL DEFAULT 0,
      retained_overseas_count INTEGER NOT NULL DEFAULT 0,
      players_count INTEGER NOT NULL DEFAULT 0,
      overseas_count INTEGER NOT NULL DEFAULT 0,
      indian_count INTEGER NOT NULL DEFAULT 0,
      is_franchise_preset INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE (room_id, short_name)
    );

    CREATE TABLE IF NOT EXISTS room_participants (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'owner',
      status TEXT NOT NULL DEFAULT 'approved',
      is_ready INTEGER NOT NULL DEFAULT 0,
      team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
      joined_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      UNIQUE (room_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS auction_queue (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
      player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      set_number INTEGER NOT NULL DEFAULT 1,
      set_code TEXT NOT NULL DEFAULT 'SET1',
      order_index INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      created_at TEXT NOT NULL,
      UNIQUE (room_id, player_id)
    );

    CREATE TABLE IF NOT EXISTS bids (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
      queue_id TEXT NOT NULL REFERENCES auction_queue(id) ON DELETE CASCADE,
      player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      amount_lakhs INTEGER NOT NULL,
      is_auto_bid INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purchases (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
      queue_id TEXT NOT NULL REFERENCES auction_queue(id) ON DELETE CASCADE,
      player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
      base_price_lakhs INTEGER NOT NULL,
      final_price_lakhs INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      bid_count INTEGER NOT NULL DEFAULT 0,
      bid_history_snapshot TEXT NOT NULL DEFAULT '[]',
      sold_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_sqlite_unique_sold_player
      ON purchases (room_id, player_id)
      WHERE status = 'sold';

    CREATE TABLE IF NOT EXISTS auction_events (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
      actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      event_type TEXT NOT NULL,
      payload TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS team_squads (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      player_id TEXT REFERENCES players(id) ON DELETE SET NULL,
      player_name TEXT NOT NULL,
      country TEXT NOT NULL DEFAULT 'India',
      role TEXT NOT NULL,
      is_overseas INTEGER NOT NULL DEFAULT 0,
      is_capped INTEGER NOT NULL DEFAULT 1,
      acquisition_type TEXT NOT NULL,
      purchase_price_lakhs INTEGER NOT NULL DEFAULT 0,
      purchase_id TEXT REFERENCES purchases(id) ON DELETE CASCADE,
      is_playing_xi INTEGER NOT NULL DEFAULT 0,
      batting_order INTEGER,
      acquired_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sq_players_room ON players(room_id);
    CREATE INDEX IF NOT EXISTS idx_sq_queue_room ON auction_queue(room_id, order_index);
    CREATE INDEX IF NOT EXISTS idx_sq_bids_queue ON bids(queue_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_sq_purchases_room ON purchases(room_id, sold_at);
    CREATE INDEX IF NOT EXISTS idx_sq_squads_team ON team_squads(room_id, team_id);
  `);

  // Safe migration for pre-existing local SQLite databases
  const cols = (db.prepare('PRAGMA table_info(players)').all() as Array<{ name: string }>).map((c) => c.name);
  if (!cols.includes('category')) {
    db.exec("ALTER TABLE players ADD COLUMN category TEXT NOT NULL DEFAULT 'Auction'");
  }
  if (!cols.includes('is_legend')) {
    db.exec('ALTER TABLE players ADD COLUMN is_legend INTEGER NOT NULL DEFAULT 0');
  }
  if (!cols.includes('is_retained')) {
    db.exec('ALTER TABLE players ADD COLUMN is_retained INTEGER NOT NULL DEFAULT 0');
  }
  if (!cols.includes('retained_team')) {
    db.exec('ALTER TABLE players ADD COLUMN retained_team TEXT');
  }
}

interface SeedPlayer {
  id: string;
  externalId: string;
  cricvizId: string | null;
  serialNo: number;
  setNumber: number;
  setCode: string;
  firstName: string;
  surname: string;
  fullName: string;
  country: string;
  stateAssociation: string | null;
  dob: string | null;
  age: number | null;
  role: string;
  battingStyle: string | null;
  bowlingStyle: string | null;
  cappedStatus: string;
  isCapped: boolean;
  isOverseas: boolean;
  basePriceLakhs: number;
  previousTeam: string | null;
  category?: string;
  isLegend?: boolean;
  isRetained?: boolean;
  retainedTeam?: string | null;
  photoUrl: string | null;
  stats: {
    testCaps: number;
    odiCaps: number;
    t20Caps: number;
    iplMatches: number;
    ipl2026Matches: number;
    runs: number | null;
    battingAverage: number | null;
    strikeRate: number | null;
    wickets: number | null;
    bowlingEconomy: number | null;
    previousAuctionPriceLakhs: number | null;
  };
}

function seedInitialData(db: DatabaseSync): void {
  const seedHash = crypto.createHash('sha256').update(JSON.stringify(playersSeed)).digest('hex');
  const storedHash = (
    db.prepare("SELECT value FROM app_meta WHERE key = 'catalog_seed_hash'").get() as { value: string } | undefined
  )?.value;
  const existingCount = (db.prepare('SELECT COUNT(*) as cnt FROM players WHERE is_custom = 0').get() as { cnt: number }).cnt;
  const legendCount = (db.prepare('SELECT COUNT(*) as cnt FROM players WHERE is_legend = 1').get() as { cnt: number }).cnt;
  const photoCount = (db.prepare('SELECT COUNT(*) as cnt FROM players WHERE photo_url IS NOT NULL AND is_custom = 0').get() as { cnt: number }).cnt;
  const runsCount = (db.prepare('SELECT COUNT(*) as cnt FROM player_statistics WHERE runs IS NOT NULL').get() as { cnt: number }).cnt;
  if (
    storedHash !== seedHash ||
    existingCount !== (playersSeed as SeedPlayer[]).length ||
    legendCount === 0 ||
    photoCount === 0 ||
    runsCount === 0
  ) {
    const now = new Date().toISOString();
    const keepIds = new Set((playersSeed as SeedPlayer[]).map((p) => p.id));

    const insertPlayer = db.prepare(`
      INSERT INTO players (
        id, room_id, external_id, cricviz_id, serial_no, set_number, set_code,
        first_name, surname, full_name, country, state_association, dob, age,
        photo_url, role, batting_style, bowling_style, capped_status, is_capped,
        is_overseas, base_price_lakhs, previous_team, category, is_legend, is_retained, retained_team, is_custom, created_at
      ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
      ON CONFLICT(id) DO UPDATE SET
        photo_url = excluded.photo_url,
        set_number = excluded.set_number,
        set_code = excluded.set_code,
        capped_status = excluded.capped_status,
        is_capped = excluded.is_capped,
        base_price_lakhs = excluded.base_price_lakhs,
        previous_team = excluded.previous_team,
        category = excluded.category,
        is_legend = excluded.is_legend,
        is_retained = excluded.is_retained,
        retained_team = excluded.retained_team
    `);
    const insertStats = db.prepare(`
      INSERT INTO player_statistics (
        player_id, test_caps, odi_caps, t20_caps, ipl_matches, ipl_2026_matches,
        runs, batting_average, strike_rate, wickets, bowling_economy, previous_auction_price_lakhs
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(player_id) DO UPDATE SET
        ipl_matches = excluded.ipl_matches,
        runs = excluded.runs,
        batting_average = excluded.batting_average,
        strike_rate = excluded.strike_rate,
        wickets = excluded.wickets,
        bowling_economy = excluded.bowling_economy,
        previous_auction_price_lakhs = excluded.previous_auction_price_lakhs
    `);

    withImmediateTx(db, () => {
      // Remove stale unreferenced domestic players outside the 250-player curated pool
      const existingBuiltins = db
        .prepare('SELECT id FROM players WHERE is_custom = 0 AND room_id IS NULL')
        .all() as Array<{ id: string }>;
      for (const row of existingBuiltins) {
        if (!keepIds.has(row.id)) {
          const used = db
            .prepare(
              `SELECT 1 FROM auction_queue WHERE player_id = ?
               UNION ALL SELECT 1 FROM purchases WHERE player_id = ?
               UNION ALL SELECT 1 FROM team_squads WHERE player_id = ?
               LIMIT 1`
            )
            .get(row.id, row.id, row.id);
          if (!used) {
            db.prepare('DELETE FROM players WHERE id = ?').run(row.id);
          }
        }
      }

      for (const p of playersSeed as SeedPlayer[]) {
        insertPlayer.run(
          p.id,
          p.externalId,
          p.cricvizId,
          p.serialNo,
          p.setNumber,
          p.setCode,
          p.firstName,
          p.surname,
          p.fullName,
          p.country,
          p.stateAssociation,
          p.dob,
          p.age,
          p.photoUrl,
          p.role,
          p.battingStyle,
          p.bowlingStyle,
          p.cappedStatus,
          p.isCapped ? 1 : 0,
          p.isOverseas ? 1 : 0,
          p.basePriceLakhs,
          p.previousTeam,
          p.category || 'Auction',
          p.isLegend ? 1 : 0,
          p.isRetained ? 1 : 0,
          p.retainedTeam ?? null,
          now
        );
        insertStats.run(
          p.id,
          p.stats.testCaps,
          p.stats.odiCaps,
          p.stats.t20Caps,
          p.stats.iplMatches,
          p.stats.ipl2026Matches,
          p.stats.runs,
          p.stats.battingAverage,
          p.stats.strikeRate,
          p.stats.wickets,
          p.stats.bowlingEconomy,
          p.stats.previousAuctionPriceLakhs
        );
      }
      db.prepare(
        "INSERT INTO app_meta (key, value) VALUES ('catalog_seed_hash', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      ).run(seedHash);
    });
  }

  // Seed safe dev/demo accounts if not already present
  const userCount = (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number }).cnt;
  if (userCount === 0) {
    const now = new Date().toISOString();
    const devHash = hashPassword('auction2027');
    const insertUser = db.prepare(`
      INSERT OR IGNORE INTO users (id, email, password_hash, display_name, role, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const demoAccounts = [
      { id: '00000000-0000-4000-8000-000000000001', email: 'host@iplarena.dev', name: 'Auctioneer Host', role: 'host' },
      { id: '00000000-0000-4000-8000-000000000002', email: 'csk@iplarena.dev', name: 'CSK Owner', role: 'user' },
      { id: '00000000-0000-4000-8000-000000000003', email: 'mi@iplarena.dev', name: 'MI Owner', role: 'user' },
      { id: '00000000-0000-4000-8000-000000000004', email: 'rcb@iplarena.dev', name: 'RCB Owner', role: 'user' },
    ];
    for (const acc of demoAccounts) {
      insertUser.run(acc.id, acc.email, devHash, acc.name, acc.role, now);
    }
  }
}

export function newUuid(): string {
  return crypto.randomUUID();
}
