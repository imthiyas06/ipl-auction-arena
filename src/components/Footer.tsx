import Link from 'next/link';
import { Gavel } from 'lucide-react';

export function Footer() {
  return (
    <footer className="no-print border-t border-slate-800/80 bg-[#050811] py-8 text-sm text-slate-400">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
            <Gavel className="h-4 w-4" />
          </div>
          <div>
            <p className="font-semibold text-slate-200">IPL AUCTION ARENA</p>
            <p className="text-xs text-slate-500">
              Real-time multiplayer auction simulator powered by official IPL 2027 player data.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-5 text-xs">
          <Link href="/" className="hover:text-amber-400">
            Home
          </Link>
          <Link href="/how-it-works" className="hover:text-amber-400">
            How It Works
          </Link>
          <Link href="/players" className="hover:text-amber-400">
            IPL 2027 Players
          </Link>
          <Link href="/create" className="hover:text-amber-400">
            Create Auction
          </Link>
          <Link href="/join" className="hover:text-amber-400">
            Join Auction
          </Link>
        </div>
      </div>
    </footer>
  );
}
