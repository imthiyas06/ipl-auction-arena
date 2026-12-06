'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Gavel, Menu, LogOut, UserCheck, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from './AuthProvider';

const NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/how-it-works', label: 'How It Works' },
  { href: '/players', label: 'Players' },
  { href: '/create', label: 'Create Auction' },
  { href: '/join', label: 'Join Auction' },
];

export function Navbar() {
  const pathname = usePathname();
  const { user, activeRoom, storageMode, signOut } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-800/80 bg-[#070B14]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-orange-500 to-amber-600 text-slate-950 shadow-lg shadow-amber-500/20 transition-transform group-hover:scale-105">
            <Gavel className="h-5 w-5" />
          </div>
          <div>
            <span className="block font-[family-name:var(--font-space)] text-base font-bold tracking-wider text-white sm:text-lg">
              IPL AUCTION <span className="text-amber-400">ARENA</span>
            </span>
            <span className="hidden text-[10px] font-medium uppercase tracking-widest text-slate-400 sm:block">
              2027 Multiplayer Simulator
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {activeRoom && (
            <Link
              href={`/room/${activeRoom.code}`}
              className="flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
              title="Return to your active auction room"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              Room {activeRoom.code}
            </Link>
          )}
          <span
            className="rounded-full border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-[11px] font-medium text-slate-400"
            title={
              storageMode === 'supabase'
                ? 'Connected to Supabase PostgreSQL & Realtime'
                : storageMode === 'local'
                ? 'Running in Local Persistent SQLite + SSE Mode'
                : storageMode === 'unconfigured'
                ? 'Supabase configuration missing for cloud deployment'
                : 'Connecting to backend...'
            }
          >
            {storageMode === 'supabase'
              ? 'Supabase Live'
              : storageMode === 'local'
              ? 'Local Engine'
              : storageMode === 'unconfigured'
              ? 'Setup Needed'
              : 'Connecting...'}
          </span>

          {user ? (
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5">
              <UserCheck className="h-4 w-4 text-emerald-400" />
              <span className="max-w-[130px] truncate text-sm font-medium text-slate-200">
                {user.displayName}
              </span>
              <button
                onClick={() => signOut()}
                className="ml-1 rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-red-400"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <Link
              href="/auth"
              className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
            >
              Sign In
            </Link>
          )}
        </div>

        <button
          onClick={() => setOpen((v) => !v)}
          className="rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-800 md:hidden"
          aria-label="Toggle Menu"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-slate-800 bg-[#0A101E] px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className={`rounded-lg px-3 py-2.5 text-sm font-medium ${
                  pathname === link.href
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'text-slate-300 hover:bg-slate-800/70'
                }`}
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-2 border-t border-slate-800 pt-2">
              {activeRoom && (
                <Link
                  href={`/room/${activeRoom.code}`}
                  onClick={() => setOpen(false)}
                  className="mb-2 flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  Return to Room {activeRoom.code}
                </Link>
              )}
              {user ? (
                <div className="flex items-center justify-between px-2 py-1">
                  <span className="text-sm text-slate-200">{user.displayName}</span>
                  <button
                    onClick={() => {
                      signOut();
                      setOpen(false);
                    }}
                    className="text-xs font-semibold text-red-400"
                  >
                    Sign Out
                  </button>
                </div>
              ) : (
                <Link
                  href="/auth"
                  onClick={() => setOpen(false)}
                  className="block rounded-lg bg-amber-500 px-3 py-2 text-center text-sm font-semibold text-slate-950"
                >
                  Sign In / Demo Accounts
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
