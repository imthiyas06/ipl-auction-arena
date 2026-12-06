import type {
  AuctionRoom,
  BidIncrementBracket,
  Player,
  Team,
} from './types';

export const DEFAULT_BID_BRACKETS: BidIncrementBracket[] = [
  { upToLakhs: 100, incrementLakhs: 5 },
  { upToLakhs: 200, incrementLakhs: 10 },
  { upToLakhs: 500, incrementLakhs: 20 },
  { upToLakhs: null, incrementLakhs: 25 },
];

export const BASE_PRICE_RESERVE_LAKHS = 30;

export function formatCurrencyLakhs(lakhs: number): string {
  if (lakhs <= 0) return '₹0';
  if (lakhs >= 100) {
    const cr = lakhs / 100;
    const formatted = Number.isInteger(cr)
      ? cr.toString()
      : cr.toFixed(2).replace(/0$/, '').replace(/\.$/, '');
    return `₹${formatted} Cr`;
  }
  return `₹${lakhs} L`;
}

export function getBidIncrementLakhs(
  currentBidLakhs: number,
  minBidIncrementLakhs: number,
  brackets: BidIncrementBracket[],
  enforceRules: boolean
): number {
  if (currentBidLakhs <= 0) return 0;
  if (!enforceRules || !brackets || brackets.length === 0) {
    return Math.max(5, minBidIncrementLakhs || 25);
  }
  for (const b of brackets) {
    if (b.upToLakhs === null || currentBidLakhs < b.upToLakhs) {
      return Math.max(5, b.incrementLakhs);
    }
  }
  return Math.max(5, minBidIncrementLakhs || 25);
}

export function calculateNextMinBidLakhs(
  currentBidLakhs: number,
  basePriceLakhs: number,
  minBidIncrementLakhs: number,
  brackets: BidIncrementBracket[],
  enforceRules: boolean
): number {
  if (currentBidLakhs <= 0) {
    return basePriceLakhs;
  }
  const inc = getBidIncrementLakhs(
    currentBidLakhs,
    minBidIncrementLakhs,
    brackets,
    enforceRules
  );
  return currentBidLakhs + inc;
}

export interface BidValidationResult {
  valid: boolean;
  reason?: string;
  requiredMinBidLakhs: number;
}

export function validateTeamBid(params: {
  room: AuctionRoom;
  team: Team;
  player: Player;
  requestedAmountLakhs?: number;
  nowMs?: number;
}): BidValidationResult {
  const { room, team, player, requestedAmountLakhs, nowMs = Date.now() } = params;

  const minNext = calculateNextMinBidLakhs(
    room.currentBidLakhs,
    player.basePriceLakhs,
    room.minBidIncrementLakhs,
    room.bidIncrementBrackets,
    room.enforceRules
  );

  if (room.status !== 'live' || room.biddingStatus !== 'bidding') {
    return {
      valid: false,
      reason: 'Bidding is not currently active',
      requiredMinBidLakhs: minNext,
    };
  }

  if (room.timerEndsAt) {
    const endsAtMs = new Date(room.timerEndsAt).getTime();
    if (nowMs > endsAtMs + 500) {
      return {
        valid: false,
        reason: 'Countdown timer has expired',
        requiredMinBidLakhs: minNext,
      };
    }
  }

  if (room.currentBidderTeamId === team.id) {
    return {
      valid: false,
      reason: 'Your team already holds the highest bid',
      requiredMinBidLakhs: minNext,
    };
  }

  const bidAmount = requestedAmountLakhs ?? minNext;
  if (bidAmount < minNext) {
    return {
      valid: false,
      reason: `Bid must be at least ${formatCurrencyLakhs(minNext)}`,
      requiredMinBidLakhs: minNext,
    };
  }

  if (team.playersCount >= room.maxSquadSize) {
    return {
      valid: false,
      reason: `Squad full (${team.playersCount}/${room.maxSquadSize})`,
      requiredMinBidLakhs: minNext,
    };
  }

  if (player.isOverseas && team.overseasCount >= room.maxOverseasPlayers) {
    return {
      valid: false,
      reason: `Overseas limit reached (${team.overseasCount}/${room.maxOverseasPlayers})`,
      requiredMinBidLakhs: minNext,
    };
  }

  if (team.remainingPurseLakhs < bidAmount) {
    return {
      valid: false,
      reason: `Insufficient purse (${formatCurrencyLakhs(team.remainingPurseLakhs)} left)`,
      requiredMinBidLakhs: minNext,
    };
  }

  if (room.enforceRules) {
    const remainingSlotsAfterBuy = Math.max(0, room.minSquadSize - team.playersCount - 1);
    const reserveNeeded = remainingSlotsAfterBuy * BASE_PRICE_RESERVE_LAKHS;
    if (team.remainingPurseLakhs - bidAmount < reserveNeeded) {
      return {
        valid: false,
        reason: `Must keep ${formatCurrencyLakhs(reserveNeeded)} reserved for ${remainingSlotsAfterBuy} remaining squad slots`,
        requiredMinBidLakhs: minNext,
      };
    }

    // Check minimum Indian player protection when close to maxSquadSize
    if (player.isOverseas) {
      const slotsLeftAfterThis = room.maxSquadSize - (team.playersCount + 1);
      const indianNeeded = Math.max(0, room.minIndianPlayers - team.indianCount);
      if (indianNeeded > slotsLeftAfterThis) {
        return {
          valid: false,
          reason: `Must reserve remaining slots for minimum ${room.minIndianPlayers} Indian players`,
          requiredMinBidLakhs: minNext,
        };
      }
    }
  }

  return {
    valid: true,
    requiredMinBidLakhs: minNext,
  };
}

export function getCountryFlag(country: string): string {
  const c = country.trim().toLowerCase();
  const map: Record<string, string> = {
    india: '🇮🇳',
    australia: '🇦🇺',
    england: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    'new zealand': '🇳🇿',
    'south africa': '🇿🇦',
    'west indies': '🌴',
    'sri lanka': '🇱🇰',
    afghanistan: '🇦🇫',
    bangladesh: '🇧🇩',
    ireland: '🇮🇪',
    zimbabwe: '🇿🇼',
    scotland: '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
    netherlands: '🇳🇱',
    usa: '🇺🇸',
    'united states': '🇺🇸',
    uae: '🇦🇪',
    nepal: '🇳🇵',
    namibia: '🇳🇦',
    oman: '🇴🇲',
    canada: '🇨🇦',
  };
  return map[c] || '🏏';
}

export function getRoleBadgeColors(role: string): string {
  switch (role) {
    case 'Batter':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    case 'Wicketkeeper Batter':
      return 'bg-purple-500/15 text-purple-300 border-purple-500/30';
    case 'All-Rounder':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case 'Bowler':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    default:
      return 'bg-slate-500/15 text-slate-300 border-slate-500/30';
  }
}
