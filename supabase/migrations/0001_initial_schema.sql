-- IPL AUCTION ARENA - 0001_initial_schema.sql
-- Complete relational PostgreSQL schema for Supabase

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. users
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'host', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. players (master catalog + room-specific custom players)
CREATE TABLE IF NOT EXISTS public.players (
  id TEXT PRIMARY KEY,
  room_id UUID NULL, -- NULL for global IPL 2027 catalog, room UUID for room-custom players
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
  role TEXT NOT NULL CHECK (role IN ('Batter', 'Wicketkeeper Batter', 'All-Rounder', 'Bowler')),
  batting_style TEXT,
  bowling_style TEXT,
  capped_status TEXT NOT NULL DEFAULT 'Uncapped' CHECK (capped_status IN ('Capped', 'Uncapped', 'Associate')),
  is_capped BOOLEAN NOT NULL DEFAULT FALSE,
  is_overseas BOOLEAN NOT NULL DEFAULT FALSE,
  base_price_lakhs INTEGER NOT NULL CHECK (base_price_lakhs > 0),
  previous_team TEXT,
  category TEXT NOT NULL DEFAULT 'Auction' CHECK (category IN ('Auction', 'Retained', 'Legend', 'Custom')),
  is_legend BOOLEAN NOT NULL DEFAULT FALSE,
  is_retained BOOLEAN NOT NULL DEFAULT FALSE,
  retained_team TEXT,
  is_custom BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. player_statistics
CREATE TABLE IF NOT EXISTS public.player_statistics (
  player_id TEXT PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE,
  test_caps INTEGER NOT NULL DEFAULT 0,
  odi_caps INTEGER NOT NULL DEFAULT 0,
  t20_caps INTEGER NOT NULL DEFAULT 0,
  ipl_matches INTEGER NOT NULL DEFAULT 0,
  ipl_2026_matches INTEGER NOT NULL DEFAULT 0,
  runs INTEGER,
  batting_average NUMERIC(6,2),
  strike_rate NUMERIC(6,2),
  wickets INTEGER,
  bowling_economy NUMERIC(5,2),
  previous_auction_price_lakhs INTEGER
);

-- 4. auction_rooms
CREATE TABLE IF NOT EXISTS public.auction_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  host_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  auction_type TEXT NOT NULL DEFAULT 'custom' CHECK (auction_type IN ('custom', 'ipl_2027')),
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'live', 'paused', 'completed')),
  max_teams INTEGER NOT NULL DEFAULT 10 CHECK (max_teams BETWEEN 1 AND 10),
  team_budget_lakhs INTEGER NOT NULL DEFAULT 12000 CHECK (team_budget_lakhs > 0),
  max_squad_size INTEGER NOT NULL DEFAULT 25 CHECK (max_squad_size BETWEEN 11 AND 30),
  min_squad_size INTEGER NOT NULL DEFAULT 18 CHECK (min_squad_size BETWEEN 1 AND 25),
  min_indian_players INTEGER NOT NULL DEFAULT 10 CHECK (min_indian_players >= 0),
  min_overseas_players INTEGER NOT NULL DEFAULT 0 CHECK (min_overseas_players >= 0),
  max_overseas_players INTEGER NOT NULL DEFAULT 8 CHECK (max_overseas_players BETWEEN 0 AND 12),
  min_bid_increment_lakhs INTEGER NOT NULL DEFAULT 25 CHECK (min_bid_increment_lakhs > 0),
  bid_increment_brackets JSONB NOT NULL DEFAULT '[{"upToLakhs":100,"incrementLakhs":5},{"upToLakhs":200,"incrementLakhs":10},{"upToLakhs":500,"incrementLakhs":20},{"upToLakhs":null,"incrementLakhs":25}]'::jsonb,
  timer_duration_sec INTEGER NOT NULL DEFAULT 20 CHECK (timer_duration_sec BETWEEN 5 AND 120),
  auto_bid_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  enforce_rules BOOLEAN NOT NULL DEFAULT TRUE,
  auto_approve_teams BOOLEAN NOT NULL DEFAULT TRUE,
  room_password_hash TEXT,
  current_queue_id UUID,
  current_player_id TEXT REFERENCES public.players(id) ON DELETE SET NULL,
  current_bid_lakhs INTEGER NOT NULL DEFAULT 0,
  current_bidder_team_id UUID,
  previous_bidder_team_id UUID,
  bidding_status TEXT NOT NULL DEFAULT 'idle' CHECK (bidding_status IN ('idle', 'bidding', 'paused', 'sold', 'unsold')),
  timer_ends_at TIMESTAMPTZ,
  timer_remaining_ms INTEGER,
  last_sale_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Add room_id FK for custom players now that auction_rooms exists
ALTER TABLE public.players
  ADD CONSTRAINT fk_players_room
  FOREIGN KEY (room_id) REFERENCES public.auction_rooms(id) ON DELETE CASCADE;

-- 5. teams
CREATE TABLE IF NOT EXISTS public.teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.auction_rooms(id) ON DELETE CASCADE,
  owner_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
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
  is_franchise_preset BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, short_name)
);

-- 6. room_participants
CREATE TABLE IF NOT EXISTS public.room_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.auction_rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('host', 'owner', 'spectator')),
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'rejected')),
  is_ready BOOLEAN NOT NULL DEFAULT FALSE,
  team_id UUID REFERENCES public.teams(id) ON DELETE SET NULL,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, user_id)
);

-- 7. auction_queue
CREATE TABLE IF NOT EXISTS public.auction_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.auction_rooms(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  set_number INTEGER NOT NULL DEFAULT 1,
  set_code TEXT NOT NULL DEFAULT 'SET1',
  order_index INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'active', 'sold', 'unsold', 'skipped')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, player_id)
);

-- 8. bids
CREATE TABLE IF NOT EXISTS public.bids (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.auction_rooms(id) ON DELETE CASCADE,
  queue_id UUID NOT NULL REFERENCES public.auction_queue(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  amount_lakhs INTEGER NOT NULL CHECK (amount_lakhs > 0),
  is_auto_bid BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. purchases
CREATE TABLE IF NOT EXISTS public.purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.auction_rooms(id) ON DELETE CASCADE,
  queue_id UUID NOT NULL REFERENCES public.auction_queue(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  team_id UUID REFERENCES public.teams(id) ON DELETE SET NULL,
  base_price_lakhs INTEGER NOT NULL,
  final_price_lakhs INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('sold', 'unsold', 'reverted')),
  bid_count INTEGER NOT NULL DEFAULT 0,
  bid_history_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  sold_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent duplicate active SOLD purchase of the same player in the same room
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_sold_player_per_room
  ON public.purchases (room_id, player_id)
  WHERE status = 'sold';

-- 10. auction_events
CREATE TABLE IF NOT EXISTS public.auction_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.auction_rooms(id) ON DELETE CASCADE,
  actor_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. team_squads
CREATE TABLE IF NOT EXISTS public.team_squads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.auction_rooms(id) ON DELETE CASCADE,
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  player_id TEXT REFERENCES public.players(id) ON DELETE SET NULL,
  player_name TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'India',
  role TEXT NOT NULL,
  is_overseas BOOLEAN NOT NULL DEFAULT FALSE,
  is_capped BOOLEAN NOT NULL DEFAULT TRUE,
  acquisition_type TEXT NOT NULL CHECK (acquisition_type IN ('retained', 'bought')),
  purchase_price_lakhs INTEGER NOT NULL DEFAULT 0,
  purchase_id UUID REFERENCES public.purchases(id) ON DELETE CASCADE,
  is_playing_xi BOOLEAN NOT NULL DEFAULT FALSE,
  batting_order INTEGER,
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance indexes
CREATE INDEX IF NOT EXISTS idx_players_role_country ON public.players (role, is_overseas, is_capped);
CREATE INDEX IF NOT EXISTS idx_players_room ON public.players (room_id);
CREATE INDEX IF NOT EXISTS idx_room_participants_room ON public.room_participants (room_id, user_id);
CREATE INDEX IF NOT EXISTS idx_teams_room ON public.teams (room_id);
CREATE INDEX IF NOT EXISTS idx_queue_room_order ON public.auction_queue (room_id, status, order_index);
CREATE INDEX IF NOT EXISTS idx_bids_room_queue ON public.bids (room_id, queue_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_purchases_room ON public.purchases (room_id, sold_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_room ON public.auction_events (room_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_squads_team ON public.team_squads (room_id, team_id);

-- Enable Realtime for live synchronization
ALTER PUBLICATION supabase_realtime ADD TABLE public.auction_rooms;
ALTER PUBLICATION supabase_realtime ADD TABLE public.room_participants;
ALTER PUBLICATION supabase_realtime ADD TABLE public.teams;
ALTER PUBLICATION supabase_realtime ADD TABLE public.auction_queue;
ALTER PUBLICATION supabase_realtime ADD TABLE public.bids;
ALTER PUBLICATION supabase_realtime ADD TABLE public.purchases;
ALTER PUBLICATION supabase_realtime ADD TABLE public.auction_events;
ALTER PUBLICATION supabase_realtime ADD TABLE public.team_squads;
