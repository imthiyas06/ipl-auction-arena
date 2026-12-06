-- IPL AUCTION ARENA - 0005_grants_and_api_privileges.sql
-- Ensure schema, table, sequence, and routine privileges are granted to Supabase Data API roles.
-- Existing RLS policies in 0002_rls_and_policies.sql remain active and enforce row authorization.

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Server-side administrative role & sb_secret_ keys
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL ROUTINES IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON ROUTINES TO service_role;

-- Public read access permitted by RLS
GRANT SELECT ON
  public.players,
  public.player_statistics,
  public.auction_rooms
TO anon;

-- Authenticated & Anonymous-signed-in users (governed by 0002 RLS & 0003 RPC restrictions)
GRANT SELECT, INSERT, UPDATE ON
  public.users,
  public.players,
  public.auction_rooms,
  public.room_participants,
  public.teams,
  public.auction_queue,
  public.team_squads
TO authenticated;

GRANT DELETE ON public.auction_queue TO authenticated;
GRANT SELECT ON
  public.player_statistics,
  public.bids,
  public.purchases,
  public.auction_events
TO authenticated;
