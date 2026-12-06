import type {
  ActiveRoomSummary,
  CreateRoomInput,
  ParticipantRole,
  Player,
  PlayerCategory,
  PlayerRole,
  QueueCategoryKey,
  RoomSnapshot,
  UserSession,
} from '../types';

export interface PlayerFilterParams {
  roomId?: string;
  search?: string;
  nationality?: 'all' | 'indian' | 'overseas';
  role?: PlayerRole | 'all';
  category?: PlayerCategory | 'all';
  capped?: 'all' | 'capped' | 'uncapped';
  setCode?: string;
  limit?: number;
  offset?: number;
}

export interface JoinRoomInput {
  code: string;
  user: UserSession;
  role: ParticipantRole;
  password?: string;
  teamId?: string;
  customTeamName?: string;
  customTeamShortName?: string;
  customTeamColor?: string;
}

export interface CustomPlayerInput {
  fullName: string;
  country: string;
  role: PlayerRole;
  battingStyle?: string;
  bowlingStyle?: string;
  cappedStatus: 'Capped' | 'Uncapped' | 'Associate';
  basePriceLakhs: number;
  previousTeam?: string;
  setCode?: string;
  photoUrl?: string;
  iplMatches?: number;
  runs?: number | null;
  battingAverage?: number | null;
  strikeRate?: number | null;
  wickets?: number | null;
  bowlingEconomy?: number | null;
  previousAuctionPriceLakhs?: number | null;
}

export type HostActionType =
  | 'start_auction'
  | 'introduce_player'
  | 'start_bidding'
  | 'pause'
  | 'resume'
  | 'reset_timer'
  | 'skip_player'
  | 'declare_sold'
  | 'declare_unsold'
  | 'undo_last_sale'
  | 'restart_auction'
  | 'toggle_auto_bid'
  | 'end_auction';

export interface AuctionStore {
  // Auth (Local mode helpers; Supabase uses Supabase Auth)
  syncUser(user: UserSession): Promise<void>;
  signInOrRegisterLocal(params: {
    email: string;
    password?: string;
    displayName?: string;
    mode: 'signin' | 'register' | 'demo';
  }): Promise<UserSession>;

  // Players
  listPlayers(params: PlayerFilterParams): Promise<{ players: Player[]; total: number }>;
  addCustomPlayer(roomCode: string | null, userId: string, input: CustomPlayerInput): Promise<Player>;
  importPlayers(
    roomCode: string | null,
    userId: string,
    players: CustomPlayerInput[]
  ): Promise<{ importedCount: number; players: Player[] }>;

  // Rooms
  getActiveRoomForUser(userId: string): Promise<ActiveRoomSummary | null>;
  createRoom(host: UserSession, input: CreateRoomInput): Promise<RoomSnapshot>;
  getRoomSnapshot(code: string, viewer: UserSession | null): Promise<RoomSnapshot | null>;
  joinRoom(input: JoinRoomInput): Promise<RoomSnapshot>;
  leaveRoom(code: string, user: UserSession): Promise<{ closedRoom: boolean }>;
  manageParticipant(params: {
    code: string;
    actor: UserSession;
    participantId: string;
    action: 'approve' | 'reject' | 'toggle_ready' | 'assign_team' | 'remove_participant';
    teamId?: string | null;
  }): Promise<RoomSnapshot>;
  manageQueue(params: {
    code: string;
    actor: UserSession;
    action: 'add_players' | 'remove_player' | 'reorder' | 'reorder_categories' | 'move_to_set' | 'reset_unsold';
    playerIds?: string[];
    queueId?: string;
    direction?: 'up' | 'down';
    categoryOrder?: QueueCategoryKey[];
    setNumber?: number;
    setCode?: string;
  }): Promise<RoomSnapshot>;
  hostAction(params: {
    code: string;
    actor: UserSession;
    action: HostActionType;
    playerId?: string;
    queueId?: string;
  }): Promise<RoomSnapshot>;
  placeBid(params: {
    code: string;
    actor: UserSession;
    teamId: string;
    amountLakhs?: number;
    isAutoBid?: boolean;
  }): Promise<{ snapshot: RoomSnapshot; amountLakhs: number }>;
  triggerAutoBidIfEligible(code: string): Promise<RoomSnapshot | null>;
  updatePlayingXi(params: {
    code: string;
    actor: UserSession;
    teamId: string;
    squadIds: string[];
  }): Promise<RoomSnapshot>;
}
