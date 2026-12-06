import type { CustomPlayerInput } from './store/interface';
import type { PlayerRole, PurchaseRecord, Team, TeamSquadItem } from './types';
import { formatCurrencyLakhs } from './auction-rules';

function normalizeRole(val: string | undefined): PlayerRole {
  const s = (val || '').toLowerCase();
  if (s.includes('wicket') || s === 'wk') return 'Wicketkeeper Batter';
  if (s.includes('all')) return 'All-Rounder';
  if (s.includes('bowl')) return 'Bowler';
  return 'Batter';
}

function parseOptionalNumber(val: unknown): number | null {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

export function parsePlayersImportPayload(raw: string, format: 'json' | 'csv'): CustomPlayerInput[] {
  if (format === 'json') {
    const parsed = JSON.parse(raw);
    const arr = Array.isArray(parsed) ? parsed : parsed.players || [];
    return arr.map((item: Record<string, unknown>) => ({
      fullName: String(item.fullName || item.full_name || item.name || '').trim(),
      country: String(item.country || item.nationality || 'India').trim(),
      role: normalizeRole(String(item.role || '')),
      battingStyle: item.battingStyle ? String(item.battingStyle) : undefined,
      bowlingStyle: item.bowlingStyle ? String(item.bowlingStyle) : undefined,
      cappedStatus:
        String(item.cappedStatus || '').toLowerCase() === 'capped' || item.isCapped === true
          ? 'Capped'
          : 'Uncapped',
      basePriceLakhs: Number(item.basePriceLakhs || item.base_price_lakhs || 30),
      previousTeam: item.previousTeam ? String(item.previousTeam) : undefined,
      setCode: item.setCode ? String(item.setCode) : 'CUSTOM',
      iplMatches: parseOptionalNumber(item.iplMatches) ?? 0,
      runs: parseOptionalNumber(item.runs),
      battingAverage: parseOptionalNumber(item.battingAverage),
      strikeRate: parseOptionalNumber(item.strikeRate),
      wickets: parseOptionalNumber(item.wickets),
      bowlingEconomy: parseOptionalNumber(item.bowlingEconomy),
      previousAuctionPriceLakhs: parseOptionalNumber(item.previousAuctionPriceLakhs),
    }));
  }

  // CSV format: header row + rows
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const results: CustomPlayerInput[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const get = (keys: string[]) => {
      for (const k of keys) {
        const idx = headers.indexOf(k);
        if (idx !== -1 && cols[idx] !== undefined) return cols[idx];
      }
      return '';
    };
    const fullName = get(['fullname', 'name', 'playername', 'player']);
    if (!fullName) continue;

    results.push({
      fullName,
      country: get(['country', 'nationality']) || 'India',
      role: normalizeRole(get(['role', 'specialism'])),
      battingStyle: get(['battingstyle', 'batting']) || undefined,
      bowlingStyle: get(['bowlingstyle', 'bowling']) || undefined,
      cappedStatus:
        get(['cappedstatus', 'capped']).toLowerCase() === 'capped' ? 'Capped' : 'Uncapped',
      basePriceLakhs: Number(get(['basepricelakhs', 'baseprice', 'reserveprice'])) || 30,
      previousTeam: get(['previousteam', 'team']) || undefined,
      setCode: get(['setcode', 'set']) || 'CUSTOM',
      iplMatches: parseOptionalNumber(get(['iplmatches', 'matches'])) ?? 0,
      runs: parseOptionalNumber(get(['runs'])),
      battingAverage: parseOptionalNumber(get(['battingaverage', 'avg'])),
      strikeRate: parseOptionalNumber(get(['strikerate', 'sr'])),
      wickets: parseOptionalNumber(get(['wickets'])),
      bowlingEconomy: parseOptionalNumber(get(['bowlingeconomy', 'economy'])),
      previousAuctionPriceLakhs: parseOptionalNumber(get(['previousauctionpricelakhs', 'prevprice'])),
    });
  }
  return results;
}

function escCsv(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildAuctionResultsCsv(purchases: PurchaseRecord[]): string {
  const header = [
    'Player Name',
    'Role',
    'Country',
    'Overseas',
    'Base Price (Lakhs)',
    'Base Price Display',
    'Status',
    'Winning Team',
    'Final Price (Lakhs)',
    'Final Price Display',
    'Bid Count',
    'Timestamp',
  ].join(',');

  const rows = purchases.map((p) =>
    [
      escCsv(p.playerName),
      escCsv(p.playerRole),
      escCsv(p.playerCountry),
      p.isOverseas ? 'Yes' : 'No',
      p.basePriceLakhs,
      escCsv(formatCurrencyLakhs(p.basePriceLakhs)),
      escCsv(p.status.toUpperCase()),
      escCsv(p.teamName || 'UNSOLD'),
      p.finalPriceLakhs,
      escCsv(formatCurrencyLakhs(p.finalPriceLakhs)),
      p.bidCount,
      escCsv(p.soldAt),
    ].join(',')
  );

  return [header, ...rows].join('\n');
}

export function buildTeamSquadCsv(team: Team, squad: TeamSquadItem[]): string {
  const header = [
    'Team',
    'Player Name',
    'Role',
    'Country',
    'Overseas',
    'Capped',
    'Acquisition',
    'Price (Lakhs)',
    'Price Display',
    'Playing XI',
  ].join(',');

  const rows = squad.map((s) =>
    [
      escCsv(team.name),
      escCsv(s.playerName),
      escCsv(s.role),
      escCsv(s.country),
      s.isOverseas ? 'Yes' : 'No',
      s.isCapped ? 'Yes' : 'No',
      escCsv(s.acquisitionType.toUpperCase()),
      s.purchasePriceLakhs,
      escCsv(formatCurrencyLakhs(s.purchasePriceLakhs)),
      s.isPlayingXi ? `XI (#${s.battingOrder || ''})` : 'Bench',
    ].join(',')
  );

  return [header, ...rows].join('\n');
}
