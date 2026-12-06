-- IPL AUCTION ARENA - 0003_atomic_auction_rpcs.sql
-- Atomic PostgreSQL RPCs using SELECT ... FOR UPDATE row locking to prevent race conditions

CREATE OR REPLACE FUNCTION public.calculate_next_min_bid(
  p_current_bid_lakhs INTEGER,
  p_base_price_lakhs INTEGER,
  p_min_increment_lakhs INTEGER,
  p_brackets JSONB,
  p_enforce_rules BOOLEAN
)
RETURNS INTEGER
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_bracket JSONB;
  v_inc INTEGER := COALESCE(p_min_increment_lakhs, 25);
  v_up_to INTEGER;
BEGIN
  IF COALESCE(p_current_bid_lakhs, 0) = 0 THEN
    RETURN p_base_price_lakhs;
  END IF;

  IF p_enforce_rules AND p_brackets IS NOT NULL AND jsonb_array_length(p_brackets) > 0 THEN
    FOR v_bracket IN SELECT * FROM jsonb_array_elements(p_brackets)
    LOOP
      v_up_to := (v_bracket->>'upToLakhs')::INTEGER;
      IF v_up_to IS NULL OR p_current_bid_lakhs < v_up_to THEN
        v_inc := GREATEST(1, (v_bracket->>'incrementLakhs')::INTEGER);
        EXIT;
      END IF;
    END LOOP;
  END IF;

  RETURN p_current_bid_lakhs + v_inc;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_place_bid(
  p_room_id UUID,
  p_team_id UUID,
  p_user_id UUID,
  p_amount_lakhs INTEGER DEFAULT NULL,
  p_is_auto_bid BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room RECORD;
  v_team RECORD;
  v_player RECORD;
  v_participant RECORD;
  v_min_next_bid INTEGER;
  v_bid_amount INTEGER;
  v_remaining_slots INTEGER;
  v_reserve_needed INTEGER;
  v_new_timer_end TIMESTAMPTZ;
  v_bid_id UUID;
BEGIN
  -- Lock room row first so simultaneous bids execute strictly sequentially
  SELECT * INTO v_room
  FROM public.auction_rooms
  WHERE id = p_room_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Auction room not found';
  END IF;

  IF v_room.status <> 'live' OR v_room.bidding_status <> 'bidding' THEN
    RAISE EXCEPTION 'Bidding is not currently active';
  END IF;

  IF v_room.current_player_id IS NULL OR v_room.current_queue_id IS NULL THEN
    RAISE EXCEPTION 'No active player on the auction block';
  END IF;

  IF v_room.timer_ends_at IS NOT NULL AND v_room.timer_ends_at < NOW() THEN
    RAISE EXCEPTION 'Countdown timer has expired';
  END IF;

  -- Verify team & lock team row
  SELECT * INTO v_team
  FROM public.teams
  WHERE id = p_team_id AND room_id = p_room_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team not found in this room';
  END IF;

  IF NOT p_is_auto_bid THEN
    SELECT * INTO v_participant
    FROM public.room_participants
    WHERE room_id = p_room_id AND user_id = p_user_id AND status = 'approved';

    IF NOT FOUND OR (v_team.owner_user_id <> p_user_id AND v_participant.team_id <> p_team_id) THEN
      RAISE EXCEPTION 'You are not authorized to bid for this team';
    END IF;
  END IF;

  IF v_room.current_bidder_team_id = p_team_id THEN
    RAISE EXCEPTION 'You already hold the highest bid';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE id = v_room.current_player_id;

  -- Compute authoritative minimum next bid
  v_min_next_bid := public.calculate_next_min_bid(
    v_room.current_bid_lakhs,
    v_player.base_price_lakhs,
    v_room.min_bid_increment_lakhs,
    v_room.bid_increment_brackets,
    v_room.enforce_rules
  );

  v_bid_amount := COALESCE(p_amount_lakhs, v_min_next_bid);
  IF v_bid_amount < v_min_next_bid THEN
    RAISE EXCEPTION 'Bid must be at least % lakhs', v_min_next_bid;
  END IF;

  -- Purse validation
  IF v_team.remaining_purse_lakhs < v_bid_amount THEN
    RAISE EXCEPTION 'Insufficient purse remaining';
  END IF;

  -- Squad and overseas limits
  IF v_team.players_count >= v_room.max_squad_size THEN
    RAISE EXCEPTION 'Squad limit reached (% players)', v_room.max_squad_size;
  END IF;

  IF v_player.is_overseas AND v_team.overseas_count >= v_room.max_overseas_players THEN
    RAISE EXCEPTION 'Overseas player limit reached (% overseas)', v_room.max_overseas_players;
  END IF;

  IF v_room.enforce_rules THEN
    v_remaining_slots := GREATEST(0, v_room.min_squad_size - v_team.players_count - 1);
    v_reserve_needed := v_remaining_slots * 30; -- 30L minimum base price reserve per remaining minimum slot
    IF (v_team.remaining_purse_lakhs - v_bid_amount) < v_reserve_needed THEN
      RAISE EXCEPTION 'Must retain at least % lakhs to fulfill minimum squad size', v_reserve_needed;
    END IF;
  END IF;

  -- Record bid
  INSERT INTO public.bids (room_id, queue_id, player_id, team_id, user_id, amount_lakhs, is_auto_bid)
  VALUES (p_room_id, v_room.current_queue_id, v_room.current_player_id, p_team_id, p_user_id, v_bid_amount, p_is_auto_bid)
  RETURNING id INTO v_bid_id;

  -- Extend timer to at least 10 seconds or full duration if lower
  v_new_timer_end := GREATEST(
    COALESCE(v_room.timer_ends_at, NOW()),
    NOW() + make_interval(secs => LEAST(v_room.timer_duration_sec, 10))
  );

  UPDATE public.auction_rooms
  SET previous_bidder_team_id = current_bidder_team_id,
      current_bidder_team_id = p_team_id,
      current_bid_lakhs = v_bid_amount,
      timer_ends_at = v_new_timer_end,
      updated_at = NOW()
  WHERE id = p_room_id;

  INSERT INTO public.auction_events (room_id, actor_user_id, event_type, payload)
  VALUES (p_room_id, p_user_id, 'bid_placed', jsonb_build_object(
    'bidId', v_bid_id,
    'teamId', p_team_id,
    'teamShortName', v_team.short_name,
    'playerId', v_room.current_player_id,
    'amountLakhs', v_bid_amount
  ));

  RETURN jsonb_build_object('bidId', v_bid_id, 'amountLakhs', v_bid_amount, 'teamId', p_team_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_declare_sold(
  p_room_id UUID,
  p_host_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room RECORD;
  v_team RECORD;
  v_player RECORD;
  v_purchase_id UUID;
  v_bid_snapshot JSONB;
  v_bid_count INTEGER;
BEGIN
  SELECT * INTO v_room FROM public.auction_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND OR v_room.host_id <> p_host_id THEN
    RAISE EXCEPTION 'Unauthorized or room not found';
  END IF;

  IF v_room.current_player_id IS NULL OR v_room.current_queue_id IS NULL THEN
    RAISE EXCEPTION 'No active player';
  END IF;

  IF v_room.current_bidder_team_id IS NULL OR v_room.current_bid_lakhs <= 0 THEN
    RAISE EXCEPTION 'No bids placed; declare player unsold instead';
  END IF;

  SELECT * INTO v_team FROM public.teams WHERE id = v_room.current_bidder_team_id FOR UPDATE;
  SELECT * INTO v_player FROM public.players WHERE id = v_room.current_player_id;

  IF v_team.remaining_purse_lakhs < v_room.current_bid_lakhs THEN
    RAISE EXCEPTION 'Winning team no longer has sufficient purse';
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'teamId', b.team_id,
    'amountLakhs', b.amount_lakhs,
    'createdAt', b.created_at
  ) ORDER BY b.created_at ASC), '[]'::jsonb), COUNT(*)
  INTO v_bid_snapshot, v_bid_count
  FROM public.bids b
  WHERE b.queue_id = v_room.current_queue_id;

  INSERT INTO public.purchases (
    room_id, queue_id, player_id, team_id, base_price_lakhs, final_price_lakhs, status, bid_count, bid_history_snapshot
  ) VALUES (
    p_room_id, v_room.current_queue_id, v_room.current_player_id, v_team.id,
    v_player.base_price_lakhs, v_room.current_bid_lakhs, 'sold', v_bid_count, v_bid_snapshot
  )
  RETURNING id INTO v_purchase_id;

  UPDATE public.teams
  SET spent_lakhs = spent_lakhs + v_room.current_bid_lakhs,
      remaining_purse_lakhs = remaining_purse_lakhs - v_room.current_bid_lakhs,
      players_count = players_count + 1,
      overseas_count = overseas_count + CASE WHEN v_player.is_overseas THEN 1 ELSE 0 END,
      indian_count = indian_count + CASE WHEN v_player.is_overseas THEN 0 ELSE 1 END
  WHERE id = v_team.id;

  INSERT INTO public.team_squads (
    room_id, team_id, player_id, player_name, country, role, is_overseas, is_capped,
    acquisition_type, purchase_price_lakhs, purchase_id
  ) VALUES (
    p_room_id, v_team.id, v_player.id, v_player.full_name, v_player.country, v_player.role,
    v_player.is_overseas, v_player.is_capped, 'bought', v_room.current_bid_lakhs, v_purchase_id
  );

  UPDATE public.auction_queue SET status = 'sold' WHERE id = v_room.current_queue_id;

  UPDATE public.auction_rooms
  SET bidding_status = 'sold',
      timer_ends_at = NULL,
      timer_remaining_ms = NULL,
      last_sale_id = v_purchase_id,
      updated_at = NOW()
  WHERE id = p_room_id;

  INSERT INTO public.auction_events (room_id, actor_user_id, event_type, payload)
  VALUES (p_room_id, p_host_id, 'player_sold', jsonb_build_object(
    'purchaseId', v_purchase_id,
    'playerId', v_player.id,
    'playerName', v_player.full_name,
    'teamId', v_team.id,
    'teamShortName', v_team.short_name,
    'finalPriceLakhs', v_room.current_bid_lakhs
  ));

  RETURN jsonb_build_object('purchaseId', v_purchase_id, 'finalPriceLakhs', v_room.current_bid_lakhs);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_undo_last_sale(
  p_room_id UUID,
  p_host_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room RECORD;
  v_purchase RECORD;
  v_player RECORD;
BEGIN
  SELECT * INTO v_room FROM public.auction_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND OR v_room.host_id <> p_host_id THEN
    RAISE EXCEPTION 'Unauthorized or room not found';
  END IF;

  IF v_room.last_sale_id IS NULL THEN
    RAISE EXCEPTION 'No recent sale available to undo';
  END IF;

  SELECT * INTO v_purchase FROM public.purchases WHERE id = v_room.last_sale_id FOR UPDATE;
  IF NOT FOUND OR v_purchase.status <> 'sold' THEN
    RAISE EXCEPTION 'Last sale cannot be reverted';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE id = v_purchase.player_id;

  -- Refund purse and remove squad entry
  UPDATE public.teams
  SET spent_lakhs = GREATEST(0, spent_lakhs - v_purchase.final_price_lakhs),
      remaining_purse_lakhs = remaining_purse_lakhs + v_purchase.final_price_lakhs,
      players_count = GREATEST(0, players_count - 1),
      overseas_count = GREATEST(0, overseas_count - CASE WHEN v_player.is_overseas THEN 1 ELSE 0 END),
      indian_count = GREATEST(0, indian_count - CASE WHEN v_player.is_overseas THEN 0 ELSE 1 END)
  WHERE id = v_purchase.team_id;

  DELETE FROM public.team_squads WHERE purchase_id = v_purchase.id;
  UPDATE public.purchases SET status = 'reverted' WHERE id = v_purchase.id;
  DELETE FROM public.bids WHERE queue_id = v_purchase.queue_id;
  UPDATE public.auction_queue SET status = 'active' WHERE id = v_purchase.queue_id;

  -- Put any previously active queue item back to queued if different
  IF v_room.current_queue_id IS NOT NULL AND v_room.current_queue_id <> v_purchase.queue_id THEN
    UPDATE public.auction_queue SET status = 'queued' WHERE id = v_room.current_queue_id AND status = 'active';
  END IF;

  UPDATE public.auction_rooms
  SET current_queue_id = v_purchase.queue_id,
      current_player_id = v_purchase.player_id,
      current_bid_lakhs = 0,
      current_bidder_team_id = NULL,
      previous_bidder_team_id = NULL,
      bidding_status = 'idle',
      timer_ends_at = NULL,
      timer_remaining_ms = NULL,
      last_sale_id = NULL,
      updated_at = NOW()
  WHERE id = p_room_id;

  INSERT INTO public.auction_events (room_id, actor_user_id, event_type, payload)
  VALUES (p_room_id, p_host_id, 'sale_reverted', jsonb_build_object(
    'purchaseId', v_purchase.id,
    'playerId', v_purchase.player_id,
    'playerName', v_player.full_name
  ));

  RETURN jsonb_build_object('revertedPurchaseId', v_purchase.id, 'playerId', v_purchase.player_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_declare_unsold(
  p_room_id UUID,
  p_host_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room RECORD;
  v_player RECORD;
  v_purchase_id UUID;
BEGIN
  SELECT * INTO v_room FROM public.auction_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND OR v_room.host_id <> p_host_id THEN
    RAISE EXCEPTION 'Unauthorized or room not found';
  END IF;

  IF v_room.current_player_id IS NULL OR v_room.current_queue_id IS NULL THEN
    RAISE EXCEPTION 'No active player';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE id = v_room.current_player_id;

  INSERT INTO public.purchases (
    room_id, queue_id, player_id, team_id, base_price_lakhs, final_price_lakhs, status, bid_count, bid_history_snapshot
  ) VALUES (
    p_room_id, v_room.current_queue_id, v_room.current_player_id, NULL,
    v_player.base_price_lakhs, 0, 'unsold', 0, '[]'::jsonb
  )
  RETURNING id INTO v_purchase_id;

  UPDATE public.auction_queue SET status = 'unsold' WHERE id = v_room.current_queue_id;

  UPDATE public.auction_rooms
  SET bidding_status = 'unsold',
      timer_ends_at = NULL,
      timer_remaining_ms = NULL,
      updated_at = NOW()
  WHERE id = p_room_id;

  INSERT INTO public.auction_events (room_id, actor_user_id, event_type, payload)
  VALUES (p_room_id, p_host_id, 'player_unsold', jsonb_build_object(
    'purchaseId', v_purchase_id,
    'playerId', v_player.id,
    'playerName', v_player.full_name
  ));

  RETURN jsonb_build_object('purchaseId', v_purchase_id);
END;
$$;

-- Lock down SECURITY DEFINER RPCs so clients cannot spoof p_user_id or p_host_id via PostgREST.
-- Next.js server routes authenticate callers and invoke these via service_role.
REVOKE ALL ON FUNCTION public.rpc_place_bid(UUID, UUID, UUID, INTEGER, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_place_bid(UUID, UUID, UUID, INTEGER, BOOLEAN) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_declare_sold(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_declare_sold(UUID, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_undo_last_sale(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_undo_last_sale(UUID, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_declare_unsold(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_declare_unsold(UUID, UUID) TO service_role;
