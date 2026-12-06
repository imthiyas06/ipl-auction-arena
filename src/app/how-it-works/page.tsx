import Link from 'next/link';
import { Check, Gavel, ShieldCheck, Users } from 'lucide-react';

export default function HowItWorksPage() {
  return (
    <div className="stadium-bg flex-1 py-12">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="mb-10 text-center">
          <h1 className="font-[family-name:var(--font-space)] text-3xl font-extrabold text-white sm:text-4xl">
            How IPL Auction Arena Works
          </h1>
          <p className="mt-3 text-slate-400">
            Everything you need to conduct or compete in a 10-team IPL player auction.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-amber-500/30 bg-[#0D1424] p-6">
            <div className="mb-3 flex items-center gap-2 text-amber-400">
              <Gavel className="h-5 w-5" />
              <h2 className="font-[family-name:var(--font-space)] text-xl font-bold text-white">
                Host / Auctioneer Role
              </h2>
            </div>
            <ul className="space-y-2.5 text-sm text-slate-300">
              {[
                'Creates Custom Fantasy or Official IPL 2027 Franchise rooms.',
                'Shares a unique 6-character code & invite link (optional password).',
                'Approves or rejects joining owners and assigns teams.',
                'Curates player sets, adds custom players, or imports CSV/JSON.',
                'Controls player introduction, countdown timer, pause/resume & skips.',
                'Declares players SOLD or UNSOLD and can undo accidental sales.',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-sky-500/30 bg-[#0D1424] p-6">
            <div className="mb-3 flex items-center gap-2 text-sky-400">
              <Users className="h-5 w-5" />
              <h2 className="font-[family-name:var(--font-space)] text-xl font-bold text-white">
                Team Owner Role
              </h2>
            </div>
            <ul className="space-y-2.5 text-sm text-slate-300">
              {[
                'Joins room via room code or invitation link (up to 10 teams).',
                'Selects an IPL 2027 franchise or customizes a team name & crest.',
                'Bids live against other owners with one-tap bid validation.',
                'Cannot outbid themselves, exceed purse, or breach overseas caps.',
                'Views live purse breakdown, squad balance & Playing XI builder.',
                'Exports final squad and auction history anytime.',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-8 rounded-2xl border border-slate-800 bg-[#0D1424] p-6">
          <div className="mb-4 flex items-center gap-2 text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
            <h2 className="font-[family-name:var(--font-space)] text-xl font-bold text-white">
              Default IPL Auction Increment Brackets & Rules
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-sm">
              <p className="mb-2 font-semibold text-white">Bid Increment Tiers</p>
              <ul className="space-y-1.5 text-slate-400">
                <li>• Up to ₹1 Cr: <span className="font-mono text-amber-300">+₹5 Lakh</span></li>
                <li>• ₹1 Cr – ₹2 Cr: <span className="font-mono text-amber-300">+₹10 Lakh</span></li>
                <li>• ₹2 Cr – ₹5 Cr: <span className="font-mono text-amber-300">+₹20 Lakh</span></li>
                <li>• ₹5 Cr & above: <span className="font-mono text-amber-300">+₹25 Lakh</span></li>
              </ul>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-sm">
              <p className="mb-2 font-semibold text-white">Squad Guardrails (Configurable)</p>
              <ul className="space-y-1.5 text-slate-400">
                <li>• Max Squad Size: <span className="font-mono text-emerald-300">25 Players</span></li>
                <li>• Min Squad Size: <span className="font-mono text-emerald-300">18 Players</span></li>
                <li>• Max Overseas Players: <span className="font-mono text-emerald-300">8 Players</span></li>
                <li>• Reserve Guardrail: <span className="font-mono text-emerald-300">₹30 L per remaining min slot</span></li>
              </ul>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/create"
              className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              Host an Auction Now
            </Link>
            <Link
              href="/join"
              className="rounded-xl border border-slate-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Join with Room Code
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
