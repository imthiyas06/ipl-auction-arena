export type AuctionType = 'custom' | 'ipl_2027';
export type RoomStatus = 'waiting' | 'live' | 'paused' | 'completed';
export type BiddingStatus = 'idle' | 'bidding' | 'paused' | 'sold' | 'unsold';
export type ParticipantRole = 'host' | 'owner' | 'spectator';
export type ParticipantStatus = 'pending' | 'approved' | 'rejected';
export type PlayerRole = 'Batter' | 'Wicketkeeper Batter' | 'All-Rounder' | 'Bowler';
export type QueueCategoryKey = 'Legend' | PlayerRole;
export type PlayerCategory = 'Auction' | 'Retained' | 'Legend' | 'Custom';
export type CappedStatus = 'Capped' | 'Uncapped' | 'Associate';
export type QueueStatus = 'queued' | 'active' | 'sold' | 'unsold' | 'skipped';
export type PurchaseStatus = 'sold' | 'unsold' | 'reverted';

export interface BidIncrementBracket {
  upToLakhs: number | null;
  incrementLakhs: number;
}

export interface PlayerStats {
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
}

export interface Player {
  id: string;
  roomId: string | null;
  externalId: string | null;
  cricvizId: string | null;
  serialNo: number | null;
  setNumber: number;
  setCode: string;
  firstName: string | null;
  surname: string | null;
  fullName: string;
  country: string;
  stateAssociation: string | null;
  dob: string | null;
  age: number | null;
  photoUrl: string | null;
  role: PlayerRole;
  battingStyle: string | null;
  bowlingStyle: string | null;
  cappedStatus: CappedStatus;
  isCapped: boolean;
  isOverseas: boolean;
  basePriceLakhs: number;
  previousTeam: string | null;
  category: PlayerCategory;
  isLegend: boolean;
  isRetained: boolean;
  retainedTeam: string | null;
  isCustom: boolean;
  stats: PlayerStats;
}

export interface UserSession {
  id: string;
  email: string;
  displayName: string;
  role: 'user' | 'host' | 'admin';
  authMode: 'supabase' | 'local';
}

export interface AuctionRoom {
  id: string;
  code: string;
  name: string;
  hostId: string;
  auctionType: AuctionType;
  status: RoomStatus;
  maxTeams: number;
  teamBudgetLakhs: number;
  maxSquadSize: number;
  minSquadSize: number;
  minIndianPlayers: number;
  minOverseasPlayers: number;
  maxOverseasPlayers: number;
  minBidIncrementLakhs: number;
  bidIncrementBrackets: BidIncrementBracket[];
  timerDurationSec: number;
  autoBidEnabled: boolean;
  enforceRules: boolean;
  hasPassword: boolean;
  currentQueueId: string | null;
  currentPlayerId: string | null;
  currentBidLakhs: number;
  currentBidderTeamId: string | null;
  previousBidderTeamId: string | null;
  biddingStatus: BiddingStatus;
  timerEndsAt: string | null;
  timerRemainingMs: number | null;
  lastSaleId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RoomParticipant {
  id: string;
  roomId: string;
  userId: string;
  displayName: string;
  role: ParticipantRole;
  status: ParticipantStatus;
  isReady: boolean;
  teamId: string | null;
  joinedAt: string;
  lastSeenAt: string;
}

export interface Team {
  id: string;
  roomId: string;
  ownerUserId: string | null;
  name: string;
  shortName: string;
  logoKey: string;
  primaryColor: string;
  secondaryColor: string;
  totalPurseLakhs: number;
  spentLakhs: number;
  remainingPurseLakhs: number;
  retainedCount: number;
  retainedOverseasCount: number;
  playersCount: number;
  overseasCount: number;
  indianCount: number;
  isFranchisePreset: boolean;
  createdAt: string;
}

export interface QueueItem {
  id: string;
  roomId: string;
  playerId: string;
  setNumber: number;
  setCode: string;
  orderIndex: number;
  status: QueueStatus;
  player: Player;
}

export interface BidRecord {
  id: string;
  roomId: string;
  queueId: string;
  playerId: string;
  teamId: string;
  teamName: string;
  teamShortName: string;
  teamPrimaryColor: string;
  userId: string | null;
  amountLakhs: number;
  isAutoBid: boolean;
  createdAt: string;
}

export interface PurchaseRecord {
  id: string;
  roomId: string;
  queueId: string;
  playerId: string;
  playerName: string;
  playerRole: PlayerRole;
  playerCountry: string;
  isOverseas: boolean;
  teamId: string | null;
  teamName: string | null;
  teamShortName: string | null;
  teamPrimaryColor: string | null;
  basePriceLakhs: number;
  finalPriceLakhs: number;
  status: PurchaseStatus;
  bidCount: number;
  bidHistorySnapshot: Array<{
    teamId: string;
    teamShortName?: string;
    amountLakhs: number;
    createdAt: string;
  }>;
  soldAt: string;
}

export interface AuctionEventRecord {
  id: string;
  roomId: string;
  actorUserId: string | null;
  eventType: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface TeamSquadItem {
  id: string;
  roomId: string;
  teamId: string;
  playerId: string | null;
  playerName: string;
  country: string;
  role: PlayerRole;
  isOverseas: boolean;
  isCapped: boolean;
  acquisitionType: 'retained' | 'bought';
  purchasePriceLakhs: number;
  purchaseId: string | null;
  isPlayingXi: boolean;
  battingOrder: number | null;
  acquiredAt: string;
}

export interface RoomSnapshot {
  serverTime: string;
  room: AuctionRoom;
  participants: RoomParticipant[];
  teams: Team[];
  currentPlayer: Player | null;
  currentBids: BidRecord[];
  queue: QueueItem[];
  purchases: PurchaseRecord[];
  events: AuctionEventRecord[];
  squads: TeamSquadItem[];
  viewer: {
    user: UserSession | null;
    participant: RoomParticipant | null;
    myTeam: Team | null;
  };
}

export interface ActiveRoomSummary {
  code: string;
  name: string;
  role: ParticipantRole;
  status: RoomStatus;
}

export interface CreateRoomInput {
  name: string;
  auctionType: AuctionType;
  maxTeams: number;
  teamBudgetLakhs: number;
  maxSquadSize: number;
  minSquadSize: number;
  minIndianPlayers: number;
  minOverseasPlayers: number;
  maxOverseasPlayers: number;
  minBidIncrementLakhs: number;
  timerDurationSec: number;
  autoBidEnabled: boolean;
  enforceRules: boolean;
  password?: string;
  playerPoolMode:
    | 'full_250'
    | 'auction_with_legends'
    | 'auction_only'
    | 'legends_only'
    | 'sample_32'
    | 'custom_selection';
  selectedPlayerIds?: string[];
  autoApproveTeams?: boolean;
}
