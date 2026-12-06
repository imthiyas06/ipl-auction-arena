import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import franchisesSeed from '@/data/ipl2027-franchises.json';
import samplePlayersSeed from '@/data/sample-players.json';
import { hashPassword, verifyPassword } from '../auth';
import { DEFAULT_BID_BRACKETS, calculateNextMinBidLakhs, validateTeamBid } from '../auction-rules';
import { getSupabaseSecretKey, getSupabaseUrl } from '../env';
import type {
  ActiveRoomSummary,
  AuctionEventRecord,
  AuctionRoom,
  BidRecord,
  CreateRoomInput,
  Player,
  PlayerCategory,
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

function getAdminClient(): SupabaseClient {
  const url = getSupabaseUrl();
  const serviceKey = getSupabaseSecretKey();
  if (!url || !serviceKey) {
    throw new Error(
      'Supabase server credentials are not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY).'
    );
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) out += chars[bytes[i] % chars.length];
  return out;
}

function mapSupabasePlayer(row: Record<string, unknown>): Player {
  const statsRaw = Array.isArray(row.player_statistics)
    ? (row.player_statistics[0] as Record<string, unknown> | undefined)
    : (row.player_statistics as Record<string, unknown> | undefined);

  return {
    id: String(row.id),
    roomId: row.room_id ? String(row.room_id) : null,
    externalId: row.external_id ? String(row.external_id) : null,
    cricvizId: row.cricviz_id ? String(row.cricviz_id) : null,
    serialNo: row.serial_no != null ? Number(row.serial_no) : null,
    setNumber: Number(row.set_number || 1),
    setCode: String(row.set_code || 'SET1'),
    firstName: row.first_name ? String(row.first_name) : null,
    surname: row.surname ? String(row.surname) : null,
    fullName: String(row.full_name),
    country: String(row.country),
    stateAssociation: row.state_association ? String(row.state_association) : null,
    dob: row.dob ? String(row.dob) : null,
    age: row.age != null ? Number(row.age) : null,
    photoUrl: row.photo_url ? String(row.photo_url) : null,
    role: row.role as PlayerRole,
    battingStyle: row.batting_style ? String(row.batting_style) : null,
    bowlingStyle: row.bowling_style ? String(row.bowling_style) : null,
    cappedStatus: (row.capped_status as Player['cappedStatus']) || 'Uncapped',
    isCapped: Boolean(row.is_capped),
    isOverseas: Boolean(row.is_overseas),
    basePriceLakhs: Number(row.base_price_lakhs),
    previousTeam: row.previous_team ? String(row.previous_team) : null,
    category: (row.category as PlayerCategory) || 'Auction',
    isLegend: Boolean(row.is_legend),
    isRetained: Boolean(row.is_retained),
    retainedTeam: row.retained_team ? String(row.retained_team) : null,
    isCustom: Boolean(row.is_custom),
    stats: {
      testCaps: Number(statsRaw?.test_caps || 0),
      odiCaps: Number(statsRaw?.odi_caps || 0),
      t20Caps: Number(statsRaw?.t20_caps || 0),
      iplMatches: Number(statsRaw?.ipl_matches || 0),
      ipl2026Matches: Number(statsRaw?.ipl_2026_matches || 0),
      runs: statsRaw?.runs != null ? Number(statsRaw.runs) : null,
      battingAverage: statsRaw?.batting_average != null ? Number(statsRaw.batting_average) : null,
      strikeRate: statsRaw?.strike_rate != null ? Number(statsRaw.strike_rate) : null,
      wickets: statsRaw?.wickets != null ? Number(statsRaw.wickets) : null,
      bowlingEconomy: statsRaw?.bowling_economy != null ? Number(statsRaw.bowling_economy) : null,
      previousAuctionPriceLakhs:
        statsRaw?.previous_auction_price_lakhs != null
          ? Number(statsRaw.previous_auction_price_lakhs)
          : null,
    },
  };
}

export class SupabaseAuctionStore implements AuctionStore {
  async syncUser(user: UserSession): Promise<void> {
    const db = getAdminClient();
    await this.ensureUserRow(db, user);
  }

  async signInOrRegisterLocal(): Promise<UserSession> {
    throw new Error('Use Supabase Auth client when Supabase mode is active');
  }

  private async ensureUserRow(db: SupabaseClient, user: UserSession): Promise<void> {
    const { error } = await db.from('users').upsert(
      {
        id: user.id,
        email: user.email,
        display_name: user.displayName,
        role: user.role,
      },
      { onConflict: 'id' }
    );
    if (error) {
      throw new Error(`Failed to persist user profile in Supabase: ${error.message}`);
    }
  }

  async listPlayers(params: PlayerFilterParams): Promise<{ players: Player[]; total: number }> {
    const db = getAdminClient();
    let query = db
      .from('players')
      .select('*, player_statistics(*)', { count: 'exact' });

    if (params.roomId) {
      query = query.or(`room_id.is.null,room_id.eq.${params.roomId}`);
    } else {
      query = query.is('room_id', null);
    }

    if (params.search?.trim()) {
      const q = params.search.trim();
      query = query.or(`full_name.ilike.%${q}%,country.ilike.%${q}%,set_code.ilike.%${q}%`);
    }
    if (params.nationality === 'indian') query = query.eq('is_overseas', false);
    if (params.nationality === 'overseas') query = query.eq('is_overseas', true);
    if (params.role && params.role !== 'all') query = query.eq('role', params.role);
    if (params.category && params.category !== 'all') query = query.eq('category', params.category);
    if (params.capped === 'capped') query = query.eq('is_capped', true);
    if (params.capped === 'uncapped') query = query.eq('is_capped', false);
    if (params.setCode && params.setCode !== 'all') query = query.eq('set_code', params.setCode);

    const limit = Math.min(300, Math.max(1, params.limit ?? 100));
    const offset = Math.max(0, params.offset ?? 0);

    const { data, count, error } = await query
      .order('set_number', { ascending: true })
      .order('serial_no', { ascending: true, nullsFirst: false })
      .range(offset, offset + limit - 1);

    if (error) throw new Error(error.message);
    return {
      players: (data || []).map((r) => mapSupabasePlayer(r as Record<string, unknown>)),
      total: count || 0,
    };
  }

  async addCustomPlayer(
    roomCode: string | null,
    userId: string,
    input: CustomPlayerInput
  ): Promise<Player> {
    const db = getAdminClient();
    let roomId: string | null = null;
    if (roomCode) {
      const { data: room } = await db
        .from('auction_rooms')
        .select('id, host_id')
        .eq('code', roomCode.toUpperCase())
        .single();
      if (!room) throw new Error('Room not found');
      if (room.host_id !== userId) throw new Error('Only host can add custom players');
      roomId = room.id;
    }

    const id = `custom-${crypto.randomUUID().slice(0, 12)}`;
    const isOverseas = input.country.trim().toLowerCase() !== 'india';
    const isCapped = input.cappedStatus === 'Capped';

    const { error } = await db.from('players').insert({
      id,
      room_id: roomId,
      set_number: 99,
      set_code: input.setCode || 'CUSTOM',
      full_name: input.fullName.trim(),
      country: input.country.trim(),
      photo_url: input.photoUrl || null,
      role: input.role,
      batting_style: input.battingStyle || null,
      bowling_style: input.bowlingStyle || null,
      capped_status: input.cappedStatus,
      is_capped: isCapped,
      is_overseas: isOverseas,
      base_price_lakhs: Math.max(10, Math.round(input.basePriceLakhs)),
      previous_team: input.previousTeam || null,
      category: 'Custom',
      is_legend: false,
      is_retained: false,
      retained_team: null,
      is_custom: true,
    });
    if (error) throw new Error(error.message);

    await db.from('player_statistics').insert({
      player_id: id,
      ipl_matches: input.iplMatches ?? 0,
      runs: input.runs ?? null,
      batting_average: input.battingAverage ?? null,
      strike_rate: input.strikeRate ?? null,
      wickets: input.wickets ?? null,
      bowling_economy: input.bowlingEconomy ?? null,
      previous_auction_price_lakhs: input.previousAuctionPriceLakhs ?? null,
    });

    if (roomId) {
      const { data: maxQ } = await db
        .from('auction_queue')
        .select('order_index')
        .eq('room_id', roomId)
        .order('order_index', { ascending: false })
        .limit(1);
      const nextOrder = (maxQ?.[0]?.order_index ?? 0) + 1;
      await db.from('auction_queue').insert({
        room_id: roomId,
        player_id: id,
        set_number: 99,
        set_code: input.setCode || 'CUSTOM',
        order_index: nextOrder,
        status: 'queued',
      });
    }

    const { data: created } = await db
      .from('players')
      .select('*, player_statistics(*)')
      .eq('id', id)
      .single();
    return mapSupabasePlayer(created as Record<string, unknown>);
  }

  async importPlayers(
    roomCode: string | null,
    userId: string,
    players: CustomPlayerInput[]
  ): Promise<{ importedCount: number; players: Player[] }> {
    const out: Player[] = [];
    for (const p of players) {
      if (!p.fullName?.trim()) continue;
      out.push(await this.addCustomPlayer(roomCode, userId, p));
    }
    return { importedCount: out.length, players: out };
  }

  async getActiveRoomForUser(userId: string): Promise<ActiveRoomSummary | null> {
    const db = getAdminClient();
    const { data } = await db
      .from('room_participants')
      .select('role, auction_rooms!inner(code, name, status)')
      .eq('user_id', userId)
      .neq('status', 'rejected')
      .neq('auction_rooms.status', 'completed')
      .order('joined_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!data) return null;
    const roomObj = (Array.isArray(data.auction_rooms) ? data.auction_rooms[0] : data.auction_rooms) as {
      code: string;
      name: string;
      status: ActiveRoomSummary['status'];
    } | null;
    if (!roomObj) return null;
    return {
      code: roomObj.code,
      name: roomObj.name,
      role: data.role as ActiveRoomSummary['role'],
      status: roomObj.status,
    };
  }

  async createRoom(host: UserSession, input: CreateRoomInput): Promise<RoomSnapshot> {
    const db = getAdminClient();
    await this.ensureUserRow(db, host);

    const active = await this.getActiveRoomForUser(host.id);
    if (active) {
      throw new Error(
        `You are currently in active room ${active.code} (${active.name}). Please click Leave Room before creating another room.`
      );
    }

    let code = generateRoomCode();
    for (let i = 0; i < 5; i++) {
      const { data } = await db.from('auction_rooms').select('id').eq('code', code).maybeSingle();
      if (!data) break;
      code = generateRoomCode();
    }

    const { data: room, error } = await db
      .from('auction_rooms')
      .insert({
        code,
        name: input.name.trim() || 'IPL Auction Arena',
        host_id: host.id,
        auction_type: input.auctionType,
        status: 'waiting',
        max_teams: Math.min(10, Math.max(1, input.maxTeams)),
        team_budget_lakhs: Math.max(100, input.teamBudgetLakhs),
        max_squad_size: Math.min(30, Math.max(11, input.maxSquadSize)),
        min_squad_size: Math.min(input.maxSquadSize, Math.max(1, input.minSquadSize)),
        min_indian_players: Math.max(0, input.minIndianPlayers),
        min_overseas_players: Math.max(0, input.minOverseasPlayers),
        max_overseas_players: Math.min(12, Math.max(0, input.maxOverseasPlayers)),
        min_bid_increment_lakhs: Math.max(5, input.minBidIncrementLakhs),
        bid_increment_brackets: DEFAULT_BID_BRACKETS,
        timer_duration_sec: Math.min(120, Math.max(5, input.timerDurationSec)),
        auto_bid_enabled: input.autoBidEnabled,
        enforce_rules: input.enforceRules,
        auto_approve_teams: input.autoApproveTeams !== false,
        room_password_hash: input.password?.trim() ? hashPassword(input.password.trim()) : null,
      })
      .select()
      .single();

    if (error || !room) throw new Error(error?.message || 'Failed to create room');

    await db.from('room_participants').insert({
      room_id: room.id,
      user_id: host.id,
      display_name: host.displayName,
      role: 'host',
      status: 'approved',
      is_ready: true,
    });

    if (input.auctionType === 'ipl_2027') {
      const franchises = (franchisesSeed as Array<{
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
          fullName: string;
          country: string;
          isOverseas: boolean;
          role: PlayerRole;
          isCapped: boolean;
          retainedPriceLakhs: number;
        }>;
      }>).slice(0, Math.min(10, Math.max(1, input.maxTeams)));

      for (const fr of franchises) {
        const { data: team } = await db
          .from('teams')
          .insert({
            room_id: room.id,
            name: fr.name,
            short_name: fr.shortName,
            logo_key: fr.shortName,
            primary_color: fr.primaryColor,
            secondary_color: fr.secondaryColor,
            total_purse_lakhs: fr.purseTotalLakhs,
            spent_lakhs: fr.purseSpentLakhs,
            remaining_purse_lakhs: fr.purseRemainingLakhs,
            retained_count: fr.retainedCount,
            retained_overseas_count: fr.retainedOverseasCount,
            players_count: fr.retainedCount,
            overseas_count: fr.retainedOverseasCount,
            indian_count: fr.retainedCount - fr.retainedOverseasCount,
            is_franchise_preset: true,
          })
          .select()
          .single();

        if (team && fr.retainedPlayers.length > 0) {
          await db.from('team_squads').insert(
            fr.retainedPlayers.map((rp) => ({
              room_id: room.id,
              team_id: team.id,
              player_name: rp.fullName,
              country: rp.country,
              role: rp.role,
              is_overseas: rp.isOverseas,
              is_capped: rp.isCapped,
              acquisition_type: 'retained',
              purchase_price_lakhs: rp.retainedPriceLakhs,
            }))
          );
        }
      }
    }

    // Queue setup
    let playerRows: Array<{ id: string; set_number: number; set_code: string }> = [];
    const excludeRetained = input.auctionType === 'ipl_2027';

    if (input.playerPoolMode === 'custom_selection' && input.selectedPlayerIds?.length) {
      const { data } = await db
        .from('players')
        .select('id, set_number, set_code')
        .in('id', input.selectedPlayerIds);
      playerRows = (data || []) as typeof playerRows;
    } else if (input.playerPoolMode === 'sample_32') {
      const ids = (samplePlayersSeed as Array<{ id: string; isRetained?: boolean }>)
        .filter((p) => !excludeRetained || !p.isRetained)
        .map((p) => p.id);
      const { data } = await db
        .from('players')
        .select('id, set_number, set_code')
        .in('id', ids)
        .order('set_number', { ascending: true });
      playerRows = (data || []) as typeof playerRows;
    } else if (input.playerPoolMode === 'legends_only') {
      const { data } = await db
        .from('players')
        .select('id, set_number, set_code')
        .is('room_id', null)
        .eq('is_legend', true)
        .order('serial_no', { ascending: true });
      playerRows = (data || []) as typeof playerRows;
    } else if (input.playerPoolMode === 'auction_only') {
      const { data } = await db
        .from('players')
        .select('id, set_number, set_code')
        .is('room_id', null)
        .eq('is_legend', false)
        .eq('is_retained', false)
        .order('set_number', { ascending: true })
        .order('serial_no', { ascending: true });
      playerRows = (data || []) as typeof playerRows;
    } else if (input.playerPoolMode === 'auction_with_legends' || excludeRetained) {
      const { data } = await db
        .from('players')
        .select('id, set_number, set_code')
        .is('room_id', null)
        .eq('is_retained', false)
        .order('set_number', { ascending: true })
        .order('serial_no', { ascending: true });
      playerRows = (data || []) as typeof playerRows;
    } else {
      const { data } = await db
        .from('players')
        .select('id, set_number, set_code')
        .is('room_id', null)
        .order('set_number', { ascending: true })
        .order('serial_no', { ascending: true });
      playerRows = (data || []) as typeof playerRows;
    }

    if (playerRows.length > 0) {
      await db.from('auction_queue').insert(
        playerRows.map((p, idx) => ({
          room_id: room.id,
          player_id: p.id,
          set_number: p.set_number,
          set_code: p.set_code,
          order_index: idx + 1,
          status: 'queued',
        }))
      );
    }

    const snap = await this.getRoomSnapshot(code, host);
    if (!snap) throw new Error('Failed to load room');
    return snap;
  }

  async getRoomSnapshot(code: string, viewer: UserSession | null): Promise<RoomSnapshot | null> {
    const db = getAdminClient();
    const { data: roomRow } = await db
      .from('auction_rooms')
      .select('*')
      .eq('code', code.toUpperCase())
      .maybeSingle();

    if (!roomRow) return null;

    const room: AuctionRoom = {
      id: roomRow.id,
      code: roomRow.code,
      name: roomRow.name,
      hostId: roomRow.host_id,
      auctionType: roomRow.auction_type,
      status: roomRow.status,
      maxTeams: roomRow.max_teams,
      teamBudgetLakhs: roomRow.team_budget_lakhs,
      maxSquadSize: roomRow.max_squad_size,
      minSquadSize: roomRow.min_squad_size,
      minIndianPlayers: roomRow.min_indian_players,
      minOverseasPlayers: roomRow.min_overseas_players,
      maxOverseasPlayers: roomRow.max_overseas_players,
      minBidIncrementLakhs: roomRow.min_bid_increment_lakhs,
      bidIncrementBrackets: roomRow.bid_increment_brackets || DEFAULT_BID_BRACKETS,
      timerDurationSec: roomRow.timer_duration_sec,
      autoBidEnabled: roomRow.auto_bid_enabled,
      enforceRules: roomRow.enforce_rules,
      hasPassword: Boolean(roomRow.room_password_hash),
      currentQueueId: roomRow.current_queue_id,
      currentPlayerId: roomRow.current_player_id,
      currentBidLakhs: roomRow.current_bid_lakhs,
      currentBidderTeamId: roomRow.current_bidder_team_id,
      previousBidderTeamId: roomRow.previous_bidder_team_id,
      biddingStatus: roomRow.bidding_status,
      timerEndsAt: roomRow.timer_ends_at,
      timerRemainingMs: roomRow.timer_remaining_ms,
      lastSaleId: roomRow.last_sale_id,
      createdAt: roomRow.created_at,
      updatedAt: roomRow.updated_at,
    };

    const [
      { data: partRows },
      { data: teamRows },
      { data: queueRows },
      { data: purchaseRows },
      { data: eventRows },
      { data: squadRows },
    ] = await Promise.all([
      db.from('room_participants').select('*').eq('room_id', room.id).order('joined_at'),
      db.from('teams').select('*').eq('room_id', room.id).order('created_at'),
      db
        .from('auction_queue')
        .select('*, players(*, player_statistics(*))')
        .eq('room_id', room.id)
        .order('order_index'),
      db
        .from('purchases')
        .select('*, players(full_name, role, country, is_overseas), teams(name, short_name, primary_color)')
        .eq('room_id', room.id)
        .order('sold_at', { ascending: false }),
      db
        .from('auction_events')
        .select('*')
        .eq('room_id', room.id)
        .order('created_at', { ascending: false })
        .limit(40),
      db
        .from('team_squads')
        .select('*')
        .eq('room_id', room.id)
        .order('purchase_price_lakhs', { ascending: false }),
    ]);

    const participants: RoomParticipant[] = (partRows || []).map((r) => ({
      id: r.id,
      roomId: r.room_id,
      userId: r.user_id,
      displayName: r.display_name,
      role: r.role,
      status: r.status,
      isReady: r.is_ready,
      teamId: r.team_id,
      joinedAt: r.joined_at,
      lastSeenAt: r.last_seen_at,
    }));

    const teams: Team[] = (teamRows || []).map((r) => ({
      id: r.id,
      roomId: r.room_id,
      ownerUserId: r.owner_user_id,
      name: r.name,
      shortName: r.short_name,
      logoKey: r.logo_key,
      primaryColor: r.primary_color,
      secondaryColor: r.secondary_color,
      totalPurseLakhs: r.total_purse_lakhs,
      spentLakhs: r.spent_lakhs,
      remainingPurseLakhs: r.remaining_purse_lakhs,
      retainedCount: r.retained_count,
      retainedOverseasCount: r.retained_overseas_count,
      playersCount: r.players_count,
      overseasCount: r.overseas_count,
      indianCount: r.indian_count,
      isFranchisePreset: r.is_franchise_preset,
      createdAt: r.created_at,
    }));

    const queue: QueueItem[] = (queueRows || []).map((r) => ({
      id: r.id,
      roomId: r.room_id,
      playerId: r.player_id,
      setNumber: r.set_number,
      setCode: r.set_code,
      orderIndex: r.order_index,
      status: r.status,
      player: mapSupabasePlayer(r.players as Record<string, unknown>),
    }));

    const currentPlayer = room.currentPlayerId
      ? queue.find((q) => q.playerId === room.currentPlayerId)?.player || null
      : null;

    let currentBids: BidRecord[] = [];
    if (room.currentQueueId) {
      const { data: bidRows } = await db
        .from('bids')
        .select('*, teams(name, short_name, primary_color)')
        .eq('queue_id', room.currentQueueId)
        .order('created_at', { ascending: false })
        .limit(30);
      currentBids = (bidRows || []).map((b) => {
        const t = b.teams as { name?: string; short_name?: string; primary_color?: string } | null;
        return {
          id: b.id,
          roomId: b.room_id,
          queueId: b.queue_id,
          playerId: b.player_id,
          teamId: b.team_id,
          teamName: t?.name || '',
          teamShortName: t?.short_name || '',
          teamPrimaryColor: t?.primary_color || '#F59E0B',
          userId: b.user_id,
          amountLakhs: b.amount_lakhs,
          isAutoBid: b.is_auto_bid,
          createdAt: b.created_at,
        };
      });
    }

    const purchases: PurchaseRecord[] = (purchaseRows || []).map((r) => {
      const p = r.players as { full_name: string; role: PlayerRole; country: string; is_overseas: boolean } | null;
      const t = r.teams as { name: string; short_name: string; primary_color: string } | null;
      return {
        id: r.id,
        roomId: r.room_id,
        queueId: r.queue_id,
        playerId: r.player_id,
        playerName: p?.full_name || '',
        playerRole: p?.role || 'Batter',
        playerCountry: p?.country || 'India',
        isOverseas: Boolean(p?.is_overseas),
        teamId: r.team_id,
        teamName: t?.name || null,
        teamShortName: t?.short_name || null,
        teamPrimaryColor: t?.primary_color || null,
        basePriceLakhs: r.base_price_lakhs,
        finalPriceLakhs: r.final_price_lakhs,
        status: r.status,
        bidCount: r.bid_count,
        bidHistorySnapshot: r.bid_history_snapshot || [],
        soldAt: r.sold_at,
      };
    });

    const events: AuctionEventRecord[] = (eventRows || []).map((r) => ({
      id: r.id,
      roomId: r.room_id,
      actorUserId: r.actor_user_id,
      eventType: r.event_type,
      payload: r.payload || {},
      createdAt: r.created_at,
    }));

    const squads: TeamSquadItem[] = (squadRows || []).map((r) => ({
      id: r.id,
      roomId: r.room_id,
      teamId: r.team_id,
      playerId: r.player_id,
      playerName: r.player_name,
      country: r.country,
      role: r.role,
      isOverseas: r.is_overseas,
      isCapped: r.is_capped,
      acquisitionType: r.acquisition_type,
      purchasePriceLakhs: r.purchase_price_lakhs,
      purchaseId: r.purchase_id,
      isPlayingXi: r.is_playing_xi,
      battingOrder: r.batting_order,
      acquiredAt: r.acquired_at,
    }));

    const viewerParticipant = viewer ? participants.find((p) => p.userId === viewer.id) || null : null;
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
      viewer: { user: viewer, participant: viewerParticipant, myTeam },
    };
  }

  async joinRoom(input: JoinRoomInput): Promise<RoomSnapshot> {
    const db = getAdminClient();
    await this.ensureUserRow(db, input.user);
    const code = input.code.trim().toUpperCase();

    const { data: room } = await db.from('auction_rooms').select('*').eq('code', code).single();
    if (!room) throw new Error('Auction room not found');

    if (room.room_password_hash) {
      if (!input.password || !verifyPassword(input.password, room.room_password_hash)) {
        throw new Error('Incorrect room password');
      }
    }

    const { data: existing } = await db
      .from('room_participants')
      .select('*')
      .eq('room_id', room.id)
      .eq('user_id', input.user.id)
      .maybeSingle();

    if (!existing) {
      const active = await this.getActiveRoomForUser(input.user.id);
      if (active && active.code !== code) {
        throw new Error(
          `You are currently in active room ${active.code} (${active.name}). Please click Leave Room before joining another room.`
        );
      }
      let teamId: string | null = null;
      if (input.role === 'owner') {
        if (room.auction_type === 'ipl_2027') {
          const query = input.teamId
            ? db.from('teams').select('*').eq('id', input.teamId).eq('room_id', room.id).single()
            : db.from('teams').select('*').eq('room_id', room.id).is('owner_user_id', null).limit(1).single();
          const { data: targetTeam } = await query;
          if (!targetTeam) throw new Error('No available franchise found');
          if (targetTeam.owner_user_id && targetTeam.owner_user_id !== input.user.id) {
            throw new Error('Selected franchise is already claimed');
          }
          teamId = targetTeam.id;
          await db.from('teams').update({ owner_user_id: input.user.id }).eq('id', teamId);
        } else {
          const { count } = await db
            .from('teams')
            .select('*', { count: 'exact', head: true })
            .eq('room_id', room.id);
          if ((count || 0) >= room.max_teams) throw new Error('Room is full');
          const rawName = (input.customTeamName || `${input.user.displayName} XI`).trim();
          const shortName = (input.customTeamShortName || rawName.slice(0, 4)).toUpperCase();
          const { data: createdTeam, error } = await db
            .from('teams')
            .insert({
              room_id: room.id,
              owner_user_id: input.user.id,
              name: rawName,
              short_name: shortName,
              logo_key: shortName,
              primary_color: input.customTeamColor || '#F59E0B',
              total_purse_lakhs: room.team_budget_lakhs,
              remaining_purse_lakhs: room.team_budget_lakhs,
            })
            .select()
            .single();
          if (error || !createdTeam) throw new Error(error?.message || 'Could not create team');
          teamId = createdTeam.id;
        }
      }

      const joinStatus =
        input.role === 'spectator' || room.auto_approve_teams !== false ? 'approved' : 'pending';
      await db.from('room_participants').insert({
        room_id: room.id,
        user_id: input.user.id,
        display_name: input.user.displayName,
        role: input.role,
        status: joinStatus,
        is_ready: input.role === 'spectator',
        team_id: teamId,
      });
    }

    const snap = await this.getRoomSnapshot(code, input.user);
    if (!snap) throw new Error('Room not found');
    return snap;
  }

  async leaveRoom(code: string, user: UserSession): Promise<{ closedRoom: boolean }> {
    const db = getAdminClient();
    const cleanCode = code.trim().toUpperCase();
    const { data: room } = await db.from('auction_rooms').select('*').eq('code', cleanCode).single();
    if (!room) throw new Error('Room not found');

    if (room.host_id === user.id) {
      await db
        .from('auction_rooms')
        .update({
          status: 'completed',
          bidding_status: 'idle',
          timer_ends_at: null,
          timer_remaining_ms: null,
        })
        .eq('id', room.id);
      await db.from('auction_events').insert({
        room_id: room.id,
        actor_user_id: user.id,
        event_type: 'room_closed_by_host',
        payload: { hostName: user.displayName },
      });
      return { closedRoom: true };
    }

    const { data: part } = await db
      .from('room_participants')
      .select('*')
      .eq('room_id', room.id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (part) {
      if (part.team_id) {
        const [{ count: pCnt }, { count: bCnt }] = await Promise.all([
          db.from('purchases').select('*', { count: 'exact', head: true }).eq('team_id', part.team_id),
          db.from('bids').select('*', { count: 'exact', head: true }).eq('team_id', part.team_id),
        ]);
        if (room.auction_type === 'custom' && (pCnt || 0) + (bCnt || 0) === 0) {
          await db.from('teams').delete().eq('id', part.team_id);
        } else {
          await db.from('teams').update({ owner_user_id: null }).eq('id', part.team_id);
        }
      }
      await db.from('room_participants').delete().eq('id', part.id);
      await db.from('auction_events').insert({
        room_id: room.id,
        actor_user_id: user.id,
        event_type: 'participant_left',
        payload: { displayName: user.displayName },
      });
    }

    return { closedRoom: false };
  }

  async manageParticipant(params: {
    code: string;
    actor: UserSession;
    participantId: string;
    action: 'approve' | 'reject' | 'toggle_ready' | 'assign_team' | 'remove_participant';
    teamId?: string | null;
  }): Promise<RoomSnapshot> {
    const db = getAdminClient();
    const code = params.code.toUpperCase();
    const { data: room } = await db.from('auction_rooms').select('*').eq('code', code).single();
    if (!room) throw new Error('Room not found');

    const { data: part } = await db
      .from('room_participants')
      .select('*')
      .eq('id', params.participantId)
      .eq('room_id', room.id)
      .single();
    if (!part) throw new Error('Participant not found');

    if (params.action === 'toggle_ready') {
      if (part.user_id !== params.actor.id && room.host_id !== params.actor.id) {
        throw new Error('Unauthorized');
      }
      await db.from('room_participants').update({ is_ready: !part.is_ready }).eq('id', part.id);
    } else {
      if (room.host_id !== params.actor.id) throw new Error('Only host can manage participants');
      if (params.action === 'approve') {
        await db.from('room_participants').update({ status: 'approved' }).eq('id', part.id);
      } else if (params.action === 'reject') {
        await db.from('room_participants').update({ status: 'rejected', team_id: null }).eq('id', part.id);
        if (part.team_id) await db.from('teams').update({ owner_user_id: null }).eq('id', part.team_id);
      } else if (params.action === 'remove_participant') {
        if (part.role === 'host') throw new Error('Cannot remove the room host');
        if (part.team_id) {
          const [{ count: pCnt }, { count: bCnt }] = await Promise.all([
            db.from('purchases').select('*', { count: 'exact', head: true }).eq('team_id', part.team_id),
            db.from('bids').select('*', { count: 'exact', head: true }).eq('team_id', part.team_id),
          ]);
          if (room.auction_type === 'custom' && (pCnt || 0) + (bCnt || 0) === 0) {
            await db.from('teams').delete().eq('id', part.team_id);
          } else {
            await db.from('teams').update({ owner_user_id: null }).eq('id', part.team_id);
          }
        }
        await db.from('room_participants').delete().eq('id', part.id);
      } else if (params.action === 'assign_team') {
        if (part.team_id) await db.from('teams').update({ owner_user_id: null }).eq('id', part.team_id);
        if (params.teamId) {
          await db.from('teams').update({ owner_user_id: part.user_id }).eq('id', params.teamId);
        }
        await db.from('room_participants').update({ team_id: params.teamId || null }).eq('id', part.id);
      }
    }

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
    const db = getAdminClient();
    const code = params.code.toUpperCase();
    const { data: room } = await db.from('auction_rooms').select('*').eq('code', code).single();
    if (!room || room.host_id !== params.actor.id) throw new Error('Unauthorized');

    if (params.action === 'remove_player' && params.queueId) {
      await db.from('auction_queue').delete().eq('id', params.queueId).eq('room_id', room.id);
    } else if (params.action === 'reorder' && params.queueId && params.direction) {
      const { data: items } = await db
        .from('auction_queue')
        .select('id, order_index')
        .eq('room_id', room.id)
        .eq('status', 'queued')
        .order('order_index');
      if (items) {
        const idx = items.findIndex((i) => i.id === params.queueId);
        const swapIdx = params.direction === 'up' ? idx - 1 : idx + 1;
        if (idx !== -1 && swapIdx >= 0 && swapIdx < items.length) {
          await db.from('auction_queue').update({ order_index: items[swapIdx].order_index }).eq('id', items[idx].id);
          await db.from('auction_queue').update({ order_index: items[idx].order_index }).eq('id', items[swapIdx].id);
        }
      }
    } else if (params.action === 'reorder_categories' && params.categoryOrder?.length) {
      const { data: queuedItems } = await db
        .from('auction_queue')
        .select('id, order_index, players(is_legend, role)')
        .eq('room_id', room.id)
        .eq('status', 'queued')
        .order('order_index');
      if (queuedItems && queuedItems.length > 0) {
        const slots = queuedItems.map((x) => x.order_index).sort((a, b) => a - b);
        const rankMap = new Map<string, number>();
        params.categoryOrder.forEach((c, idx) => rankMap.set(c, idx));
        const sorted = [...queuedItems].sort((a, b) => {
          const pA = a.players as unknown as { is_legend?: boolean; role?: string } | null;
          const pB = b.players as unknown as { is_legend?: boolean; role?: string } | null;
          const catA = pA?.is_legend ? 'Legend' : pA?.role || 'Batter';
          const catB = pB?.is_legend ? 'Legend' : pB?.role || 'Batter';
          const rA = rankMap.get(catA) ?? 999;
          const rB = rankMap.get(catB) ?? 999;
          if (rA !== rB) return rA - rB;
          return a.order_index - b.order_index;
        });
        for (let i = 0; i < sorted.length; i++) {
          await db.from('auction_queue').update({ order_index: slots[i] }).eq('id', sorted[i].id);
        }
      }
    } else if (params.action === 'move_to_set' && params.queueId) {
      await db
        .from('auction_queue')
        .update({ set_number: params.setNumber ?? 1, set_code: params.setCode || 'CUSTOM' })
        .eq('id', params.queueId)
        .eq('room_id', room.id);
    } else if (params.action === 'reset_unsold') {
      await db
        .from('auction_queue')
        .update({ status: 'queued' })
        .eq('room_id', room.id)
        .in('status', ['unsold', 'skipped']);
    } else if (params.action === 'add_players' && params.playerIds?.length) {
      const { data: maxQ } = await db
        .from('auction_queue')
        .select('order_index')
        .eq('room_id', room.id)
        .order('order_index', { ascending: false })
        .limit(1);
      let idx = maxQ?.[0]?.order_index ?? 0;
      const { data: players } = await db
        .from('players')
        .select('id, set_number, set_code')
        .in('id', params.playerIds);
      if (players?.length) {
        await db.from('auction_queue').upsert(
          players.map((p) => {
            idx += 1;
            return {
              room_id: room.id,
              player_id: p.id,
              set_number: p.set_number,
              set_code: p.set_code,
              order_index: idx,
              status: 'queued',
            };
          }),
          { onConflict: 'room_id,player_id', ignoreDuplicates: true }
        );
      }
    }

    const snap = await this.getRoomSnapshot(code, params.actor);
    if (!snap) throw new Error('Room not found');
    return snap;
  }

  async hostAction(params: {
    code: string;
    actor: UserSession;
    action: HostActionType;
    playerId?: string;
    queueId?: string;
  }): Promise<RoomSnapshot> {
    const db = getAdminClient();
    const code = params.code.toUpperCase();
    const { data: room } = await db.from('auction_rooms').select('*').eq('code', code).single();
    if (!room || room.host_id !== params.actor.id) throw new Error('Unauthorized');

    if (params.action === 'declare_sold') {
      const { error } = await db.rpc('rpc_declare_sold', { p_room_id: room.id, p_host_id: params.actor.id });
      if (error) throw new Error(error.message);
    } else if (params.action === 'declare_unsold') {
      const { error } = await db.rpc('rpc_declare_unsold', { p_room_id: room.id, p_host_id: params.actor.id });
      if (error) throw new Error(error.message);
    } else if (params.action === 'undo_last_sale') {
      const { error } = await db.rpc('rpc_undo_last_sale', { p_room_id: room.id, p_host_id: params.actor.id });
      if (error) throw new Error(error.message);
    } else if (params.action === 'start_auction' || params.action === 'introduce_player' || params.action === 'skip_player') {
      if (params.action === 'skip_player' && room.current_queue_id) {
        await db.from('auction_queue').update({ status: 'skipped' }).eq('id', room.current_queue_id);
      }
      const nextQ = params.queueId
        ? await db.from('auction_queue').select('*').eq('id', params.queueId).single()
        : await db
            .from('auction_queue')
            .select('*')
            .eq('room_id', room.id)
            .eq('status', 'queued')
            .order('order_index')
            .limit(1)
            .maybeSingle();

      if (nextQ.data) {
        await db.from('auction_queue').update({ status: 'queued' }).eq('room_id', room.id).eq('status', 'active');
        await db.from('auction_queue').update({ status: 'active' }).eq('id', nextQ.data.id);
        await db
          .from('auction_rooms')
          .update({
            status: 'live',
            current_queue_id: nextQ.data.id,
            current_player_id: nextQ.data.player_id,
            current_bid_lakhs: 0,
            current_bidder_team_id: null,
            previous_bidder_team_id: null,
            bidding_status: 'idle',
            timer_ends_at: null,
          })
          .eq('id', room.id);
      }
    } else if (params.action === 'start_bidding' || params.action === 'reset_timer') {
      const endsAt = new Date(Date.now() + room.timer_duration_sec * 1000).toISOString();
      await db
        .from('auction_rooms')
        .update({ status: 'live', bidding_status: 'bidding', timer_ends_at: endsAt, timer_remaining_ms: null })
        .eq('id', room.id);
    } else if (params.action === 'pause') {
      const rem = room.timer_ends_at ? Math.max(1000, new Date(room.timer_ends_at).getTime() - Date.now()) : room.timer_duration_sec * 1000;
      await db
        .from('auction_rooms')
        .update({ status: 'paused', bidding_status: 'paused', timer_ends_at: null, timer_remaining_ms: rem })
        .eq('id', room.id);
    } else if (params.action === 'resume') {
      const rem = room.timer_remaining_ms || room.timer_duration_sec * 1000;
      const endsAt = new Date(Date.now() + rem).toISOString();
      await db
        .from('auction_rooms')
        .update({ status: 'live', bidding_status: 'bidding', timer_ends_at: endsAt, timer_remaining_ms: null })
        .eq('id', room.id);
    } else if (params.action === 'toggle_auto_bid') {
      await db.from('auction_rooms').update({ auto_bid_enabled: !room.auto_bid_enabled }).eq('id', room.id);
    } else if (params.action === 'restart_auction') {
      await db.from('bids').delete().eq('room_id', room.id);
      await db.from('purchases').delete().eq('room_id', room.id);
      await db.from('team_squads').delete().eq('room_id', room.id).eq('acquisition_type', 'bought');
      if (room.auction_type === 'ipl_2027') {
        for (const fr of franchisesSeed as Array<{
          shortName: string;
          purseSpentLakhs: number;
          purseRemainingLakhs: number;
          retainedCount: number;
          retainedOverseasCount: number;
        }>) {
          await db
            .from('teams')
            .update({
              spent_lakhs: fr.purseSpentLakhs,
              remaining_purse_lakhs: fr.purseRemainingLakhs,
              players_count: fr.retainedCount,
              overseas_count: fr.retainedOverseasCount,
              indian_count: fr.retainedCount - fr.retainedOverseasCount,
            })
            .eq('room_id', room.id)
            .eq('short_name', fr.shortName);
        }
      } else {
        await db
          .from('teams')
          .update({
            spent_lakhs: 0,
            remaining_purse_lakhs: room.team_budget_lakhs,
            players_count: 0,
            overseas_count: 0,
            indian_count: 0,
          })
          .eq('room_id', room.id);
      }
      await db.from('auction_queue').update({ status: 'queued' }).eq('room_id', room.id);
      await db
        .from('auction_rooms')
        .update({
          status: 'waiting',
          current_queue_id: null,
          current_player_id: null,
          current_bid_lakhs: 0,
          current_bidder_team_id: null,
          previous_bidder_team_id: null,
          bidding_status: 'idle',
          timer_ends_at: null,
          timer_remaining_ms: null,
          last_sale_id: null,
        })
        .eq('id', room.id);
    } else if (params.action === 'end_auction') {
      await db
        .from('auction_rooms')
        .update({ status: 'completed', bidding_status: 'idle', timer_ends_at: null })
        .eq('id', room.id);
    }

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
    const db = getAdminClient();
    const code = params.code.toUpperCase();
    const { data: room } = await db.from('auction_rooms').select('id').eq('code', code).single();
    if (!room) throw new Error('Room not found');

    const { data, error } = await db.rpc('rpc_place_bid', {
      p_room_id: room.id,
      p_team_id: params.teamId,
      p_user_id: params.actor.id,
      p_amount_lakhs: params.amountLakhs ?? null,
      p_is_auto_bid: Boolean(params.isAutoBid),
    });

    if (error) throw new Error(error.message);
    const snapshot = await this.getRoomSnapshot(code, params.actor);
    if (!snapshot) throw new Error('Room not found');
    return {
      snapshot,
      amountLakhs: Number((data as { amountLakhs?: number })?.amountLakhs || 0),
    };
  }

  async triggerAutoBidIfEligible(code: string): Promise<RoomSnapshot | null> {
    const snap = await this.getRoomSnapshot(code, null);
    if (!snap || !snap.room.autoBidEnabled || !snap.currentPlayer || snap.room.biddingStatus !== 'bidding') {
      return null;
    }
    const aiTeams = snap.teams.filter((t) => !t.ownerUserId && t.id !== snap.room.currentBidderTeamId);
    if (aiTeams.length === 0) return null;

    const nextBid = calculateNextMinBidLakhs(
      snap.room.currentBidLakhs,
      snap.currentPlayer.basePriceLakhs,
      snap.room.minBidIncrementLakhs,
      snap.room.bidIncrementBrackets,
      snap.room.enforceRules
    );
    const ceiling = snap.currentPlayer.basePriceLakhs * 3 + (snap.currentPlayer.isCapped ? 150 : 20);
    if (nextBid > ceiling) return null;

    const eligible = aiTeams.filter(
      (t) => validateTeamBid({ room: snap.room, team: t, player: snap.currentPlayer!, requestedAmountLakhs: nextBid }).valid
    );
    if (eligible.length === 0) return null;
    eligible.sort((a, b) => b.remainingPurseLakhs - a.remainingPurseLakhs);

    try {
      const res = await this.placeBid({
        code,
        actor: { id: snap.room.hostId, email: 'autobid@iplarena.dev', displayName: 'Auto Bid', role: 'host', authMode: 'supabase' },
        teamId: eligible[0].id,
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
    const db = getAdminClient();
    const { data: team } = await db.from('teams').select('*').eq('id', params.teamId).single();
    if (!team || team.owner_user_id !== params.actor.id) {
      throw new Error('Unauthorized');
    }
    if (params.squadIds.length > 11) throw new Error('Max 11 players allowed');

    await db.from('team_squads').update({ is_playing_xi: false, batting_order: null }).eq('team_id', params.teamId);
    for (let i = 0; i < params.squadIds.length; i++) {
      await db
        .from('team_squads')
        .update({ is_playing_xi: true, batting_order: i + 1 })
        .eq('id', params.squadIds[i])
        .eq('team_id', params.teamId);
    }

    const snap = await this.getRoomSnapshot(params.code, params.actor);
    if (!snap) throw new Error('Room not found');
    return snap;
  }
}
