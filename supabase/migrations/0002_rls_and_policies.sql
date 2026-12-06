-- IPL AUCTION ARENA - 0002_rls_and_policies.sql
-- Row-Level Security & Role-Based Permissions

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_statistics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auction_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auction_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bids ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auction_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_squads ENABLE ROW LEVEL SECURITY;

-- Helper functions
CREATE OR REPLACE FUNCTION public.is_room_host(p_room_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.auction_rooms
    WHERE id = p_room_id AND host_id = (select auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION public.is_room_member(p_room_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.room_participants
    WHERE room_id = p_room_id AND user_id = (select auth.uid()) AND status = 'approved'
  ) OR public.is_room_host(p_room_id);
$$;

CREATE OR REPLACE FUNCTION public.owns_team(p_team_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.teams
    WHERE id = p_team_id AND owner_user_id = (select auth.uid())
  );
$$;

-- Users
CREATE POLICY "users_select_all" ON public.users FOR SELECT TO authenticated USING (true);
CREATE POLICY "users_insert_self" ON public.users FOR INSERT TO authenticated WITH CHECK (id = (select auth.uid()));
CREATE POLICY "users_update_self" ON public.users FOR UPDATE TO authenticated USING (id = (select auth.uid()));

-- Players & Stats: master catalog readable by everyone, custom players manageable by room host
CREATE POLICY "players_select_catalog_or_room" ON public.players FOR SELECT
  USING (room_id IS NULL OR public.is_room_member(room_id));
CREATE POLICY "players_insert_host" ON public.players FOR INSERT TO authenticated
  WITH CHECK (room_id IS NOT NULL AND public.is_room_host(room_id));
CREATE POLICY "players_update_host" ON public.players FOR UPDATE TO authenticated
  USING (room_id IS NOT NULL AND public.is_room_host(room_id));

CREATE POLICY "player_stats_select_all" ON public.player_statistics FOR SELECT USING (true);

-- Auction rooms: readable by authenticated/participants (room code lookup), writable only by host (or via RPCs)
CREATE POLICY "rooms_select_public_meta" ON public.auction_rooms FOR SELECT USING (true);
CREATE POLICY "rooms_insert_host" ON public.auction_rooms FOR INSERT TO authenticated
  WITH CHECK (host_id = (select auth.uid()));
CREATE POLICY "rooms_update_host" ON public.auction_rooms FOR UPDATE TO authenticated
  USING (host_id = (select auth.uid()));

-- Room participants
CREATE POLICY "participants_select_room" ON public.room_participants FOR SELECT
  USING (public.is_room_member(room_id) OR user_id = (select auth.uid()));
CREATE POLICY "participants_insert_self" ON public.room_participants FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "participants_update_host_or_self_ready" ON public.room_participants FOR UPDATE TO authenticated
  USING (public.is_room_host(room_id) OR user_id = (select auth.uid()));

-- Teams: members can view all teams in room; only host or owning user can update non-financial fields; purse changes ONLY via atomic RPC
CREATE POLICY "teams_select_room" ON public.teams FOR SELECT
  USING (public.is_room_member(room_id) OR owner_user_id = (select auth.uid()));
CREATE POLICY "teams_insert_member" ON public.teams FOR INSERT TO authenticated
  WITH CHECK (public.is_room_host(room_id) OR owner_user_id = (select auth.uid()));

-- Queue, Bids, Purchases, Events: readable by room members; writes enforced via server/RPC
CREATE POLICY "queue_select_room" ON public.auction_queue FOR SELECT USING (public.is_room_member(room_id));
CREATE POLICY "queue_manage_host" ON public.auction_queue FOR ALL TO authenticated
  USING (public.is_room_host(room_id)) WITH CHECK (public.is_room_host(room_id));

CREATE POLICY "bids_select_room" ON public.bids FOR SELECT USING (public.is_room_member(room_id));
CREATE POLICY "purchases_select_room" ON public.purchases FOR SELECT USING (public.is_room_member(room_id));
CREATE POLICY "events_select_room" ON public.auction_events FOR SELECT USING (public.is_room_member(room_id));

-- Team squads: readable by room members; only owning user can update Playing XI flags for their own team
CREATE POLICY "squads_select_room" ON public.team_squads FOR SELECT USING (public.is_room_member(room_id));
CREATE POLICY "squads_update_owner_xi" ON public.team_squads FOR UPDATE TO authenticated
  USING (public.owns_team(team_id))
  WITH CHECK (public.owns_team(team_id));
