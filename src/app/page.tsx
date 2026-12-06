import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  Gavel,
  Radio,
  ShieldAlert,
  Trophy,
  Users,
} from 'lucide-react';
import franchisesSeed from '@/data/ipl2027-franchises.json';
import { formatCurrencyLakhs } from '@/lib/auction-rules';
import { TeamLogo } from '@/components/TeamLogo';

const FEATURES = [
  {
    icon: Radio,
    title: 'Real-Time Multiplayer Sync',
    desc: 'Every bid, purse deduction, countdown timer tick, and gavel decision syncs across all 10 team owners and the host instantaneously.',
  },
  {
    icon: ShieldAlert,
    title: 'Server-Side Atomic Validation',
    desc: 'Concurrent bids execute inside database transactions. No team can overspend, self-outbid, exceed squad caps, or win duplicate players.',
  },
  {
    icon: Database,
    title: 'Curated 250-Player Pool & Legends',
    desc: '250 known stars: 16 IPL Legends (Dhoni, Yuvraj, Raina, Gayle), all 74 Overseas auction players, capped Indian icons & 184 retained squad players.',
  },
  {
    icon: Gavel,
    title: 'Full Auctioneer Controls',
    desc: 'Introduce players set-by-set, pause/resume timers, skip lots, declare SOLD/UNSOLD, and revert accidental sales with audit-safe undo.',
  },
  {
    icon: Trophy,
    title: 'Team Dashboards & Playing XI',
    desc: 'Monitor remaining purse, role balance, overseas quota, build your Playing XI (max 4 overseas), and export squads as CSV or print PDF.',
  },
  {
    icon: Users,
    title: 'Custom & Franchise Modes',
    desc: 'Run a ₹120 Cr fantasy draft with custom team names or step straight into the 2027 IPL mini-auction with official retentions loaded.',
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Host Creates Room',
    desc: 'Choose Custom Fantasy or IPL 2027 Franchise mode, set purse, squad rules, timer duration, and curate player sets.',
  },
  {
    num: '02',
    title: 'Owners Join via Code',
    desc: 'Share the 6-character room code or invite link. Up to 10 team owners claim franchises or register custom teams.',
  },
  {
    num: '03',
    title: 'Live Real-Time Bidding',
    desc: 'Host introduces each player and opens the floor. Owners bid against the server-authoritative countdown clock.',
  },
  {
    num: '04',
    title: 'Build & Compare Squads',
    desc: 'Track live leaderboards, review full bid history, finalize your Playing XI, and export official auction results.',
  },
];

export default function HomePage() {
  return (
    <div className="stadium-bg flex-1">
      <section className="relative overflow-hidden border-b border-slate-800/70">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/50 to-transparent"
        />
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-amber-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              TATA IPL 2027 Official Pool • Up to 10 Teams Live
            </div>

            <h1 className="font-[family-name:var(--font-space)] text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
              BUILD YOUR DREAM{' '}
              <span className="bg-gradient-to-r from-amber-300 via-orange-400 to-amber-500 bg-clip-text text-transparent">
                IPL TEAM
              </span>
            </h1>

            <p className="mt-5 text-base leading-relaxed text-slate-300 sm:text-lg">
              Step into the auction room. One Host commands the gavel while up to 10 franchise
              owners battle in real time with atomic purse validation, IPL 2027 retentions, and
              instant squad analytics.
            </p>

            <div className="mt-9 flex flex-col items-center justify-center gap-4 sm:flex-row">
              <Link
                href="/create"
                className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 px-8 py-4 text-base font-extrabold text-slate-950 shadow-xl shadow-amber-500/20 transition hover:brightness-110 sm:w-auto"
              >
                <Gavel className="h-5 w-5" />
                CREATE AUCTION (Host)
              </Link>
              <Link
                href="/join"
                className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-slate-700 bg-slate-900/90 px-8 py-4 text-base font-bold text-white transition hover:border-amber-500/60 hover:bg-slate-800 sm:w-auto"
              >
                JOIN AUCTION (Team Owner)
                <ArrowRight className="h-5 w-5 text-amber-400" />
              </Link>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> 250 Curated Stars & Legends
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> All 184 Retained Players
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Atomic Concurrency Safe
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-[family-name:var(--font-space)] text-2xl font-bold text-white">
              IPL 2027 Franchise Auction Ready
            </h2>
            <p className="text-sm text-slate-400">
              Official remaining purses and retained cores pre-loaded for Franchise Mode.
            </p>
          </div>
          <Link href="/players" className="text-sm font-semibold text-amber-400 hover:text-amber-300">
            Browse 250 Players & Legends →
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {franchisesSeed.map((fr) => (
            <div
              key={fr.shortName}
              className="rounded-2xl border border-slate-800/90 bg-[#0D1424]/90 p-3.5 transition hover:border-slate-700"
            >
              <div className="flex items-center gap-2.5">
                <TeamLogo shortName={fr.shortName} primaryColor={fr.primaryColor} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">{fr.shortName}</p>
                  <p className="truncate text-[11px] text-slate-400">{fr.retainedCount}/25 Retained</p>
                </div>
              </div>
              <div className="mt-3 flex items-baseline justify-between border-t border-slate-800/80 pt-2">
                <span className="text-[11px] text-slate-400">Purse</span>
                <span className="font-[family-name:var(--font-mono)] text-sm font-bold text-amber-300">
                  {formatCurrencyLakhs(fr.purseRemainingLakhs)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="mb-8 text-center">
          <h2 className="font-[family-name:var(--font-space)] text-2xl font-bold text-white sm:text-3xl">
            Built Like a Real IPL Auction Table
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Zero toy client-side timers or fake balances — every bid is validated server-side.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-2xl border border-slate-800/90 bg-[#0D1424]/90 p-6 transition hover:border-amber-500/30"
              >
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-[family-name:var(--font-space)] text-lg font-bold text-white">
                  {f.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="border-t border-slate-800/70 bg-[#090E1B] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-8 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-[family-name:var(--font-space)] text-2xl font-bold text-white sm:text-3xl">
                How to Play
              </h2>
              <p className="text-sm text-slate-400">From room setup to final squad comparison in 4 steps.</p>
            </div>
            <Link href="/how-it-works" className="text-sm font-semibold text-amber-400 hover:underline">
              Full Auction Rules →
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s) => (
              <div key={s.num} className="rounded-2xl border border-slate-800 bg-[#0D1424] p-5">
                <span className="font-[family-name:var(--font-mono)] text-2xl font-extrabold text-amber-400/90">
                  {s.num}
                </span>
                <h3 className="mt-2 font-[family-name:var(--font-space)] text-base font-bold text-white">
                  {s.title}
                </h3>
                <p className="mt-1.5 text-sm text-slate-400">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
