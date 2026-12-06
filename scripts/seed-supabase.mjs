import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
const serviceKey = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_SECRET_DEFAULT_KEY ||
  ''
).trim();

if (!url || !serviceKey) {
  console.error(
    'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEY'
  );
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const playersPath = path.join(process.cwd(), 'src', 'data', 'ipl2027-players.json');
const players = JSON.parse(fs.readFileSync(playersPath, 'utf8'));

console.log(`Seeding ${players.length} IPL 2027 players into Supabase...`);

for (const p of players) {
  const { error: pErr } = await supabase.from('players').upsert(
    {
      id: p.id,
      room_id: null,
      external_id: p.externalId,
      cricviz_id: p.cricvizId,
      serial_no: p.serialNo,
      set_number: p.setNumber,
      set_code: p.setCode,
      first_name: p.firstName,
      surname: p.surname,
      full_name: p.fullName,
      country: p.country,
      state_association: p.stateAssociation,
      dob: p.dob,
      age: p.age,
      photo_url: p.photoUrl,
      role: p.role,
      batting_style: p.battingStyle,
      bowling_style: p.bowlingStyle,
      capped_status: p.cappedStatus,
      is_capped: p.isCapped,
      is_overseas: p.isOverseas,
      base_price_lakhs: p.basePriceLakhs,
      previous_team: p.previousTeam,
      category: p.category || 'Auction',
      is_legend: Boolean(p.isLegend),
      is_retained: Boolean(p.isRetained),
      retained_team: p.retainedTeam || null,
      is_custom: false,
    },
    { onConflict: 'id' }
  );
  if (pErr) {
    console.error(`Failed player ${p.fullName}:`, pErr.message);
  }

  await supabase.from('player_statistics').upsert(
    {
      player_id: p.id,
      test_caps: p.stats.testCaps,
      odi_caps: p.stats.odiCaps,
      t20_caps: p.stats.t20Caps,
      ipl_matches: p.stats.iplMatches,
      ipl_2026_matches: p.stats.ipl2026Matches,
      runs: p.stats.runs ?? null,
      batting_average: p.stats.battingAverage ?? null,
      strike_rate: p.stats.strikeRate ?? null,
      wickets: p.stats.wickets ?? null,
      bowling_economy: p.stats.bowlingEconomy ?? null,
      previous_auction_price_lakhs: p.stats.previousAuctionPriceLakhs ?? null,
    },
    { onConflict: 'player_id' }
  );
}

console.log('Done seeding players.');
