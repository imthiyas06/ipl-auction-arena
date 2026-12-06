'use client';

import { useState } from 'react';
import { ShieldCheck, Sparkles, UserPlus } from 'lucide-react';
import { useAuth } from './AuthProvider';

interface AuthCardProps {
  onSuccess?: () => void;
  compact?: boolean;
}

const DEMO_ACCOUNTS = [
  { email: 'host@iplarena.dev', label: 'Demo Host (Auctioneer)', badge: 'HOST' },
  { email: 'csk@iplarena.dev', label: 'Demo Owner 1', badge: 'OWNER' },
  { email: 'mi@iplarena.dev', label: 'Demo Owner 2', badge: 'OWNER' },
  { email: 'rcb@iplarena.dev', label: 'Demo Owner 3', badge: 'OWNER' },
];

export function AuthCard({ onSuccess, compact = false }: AuthCardProps) {
  const { signInLocal, storageMode, configError, loading: authLoading } = useAuth();
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [guestName, setGuestName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signInLocal({ action: mode, email, password, displayName });
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleDemo(demoEmail: string, label: string) {
    setError(null);
    setBusy(true);
    try {
      await signInLocal({ action: 'demo', email: demoEmail, displayName: label });
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleGuest(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signInLocal({
        action: 'guest',
        email: '',
        displayName: guestName.trim() || 'Manager',
      });
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Guest login failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full rounded-2xl border border-slate-800 bg-[#0D1424]/95 p-6 shadow-2xl">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="font-[family-name:var(--font-space)] text-xl font-bold text-white">
            {mode === 'signin' ? 'Sign In to Arena' : 'Create Arena Account'}
          </h2>
          <p className="text-xs text-slate-400">
            {storageMode === 'supabase'
              ? 'Secured via Supabase Authentication'
              : storageMode === 'local'
              ? 'Local SQLite development mode'
              : storageMode === 'unconfigured'
              ? 'Cloud configuration required'
              : 'Connecting to authentication service...'}
          </p>
        </div>
        <div className="flex rounded-xl border border-slate-800 bg-slate-950 p-1 text-xs">
          <button
            type="button"
            onClick={() => setMode('signin')}
            className={`rounded-lg px-3 py-1.5 font-semibold transition ${
              mode === 'signin' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`rounded-lg px-3 py-1.5 font-semibold transition ${
              mode === 'register' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            Register
          </button>
        </div>
      </div>

      {storageMode === 'unconfigured' && configError && (
        <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
          {configError}
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
          {error}
        </div>
      )}

      <div className="mb-5 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3.5">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-sky-300">
          Instant Play (Enter Your Name — No Password)
        </p>
        <form onSubmit={handleGuest} className="flex gap-2">
          <input
            type="text"
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            placeholder="Your Name (e.g. Arjun)"
            className="min-w-0 flex-1 rounded-xl border border-slate-700/80 bg-slate-950/90 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
          />
          <button
            type="submit"
            disabled={busy || authLoading || storageMode === 'unconfigured'}
            className="shrink-0 rounded-xl bg-sky-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            Quick Enter
          </button>
        </form>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5 border-t border-slate-800 pt-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Or Sign In with Email / Account
        </p>
        {mode === 'register' && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Display Name</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Coach Vikram"
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/90 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
            />
          </div>
        )}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950/90 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">Password</label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950/90 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
          />
        </div>
        <button
          type="submit"
          disabled={busy || authLoading || storageMode === 'unconfigured'}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
        >
          {mode === 'signin' ? <ShieldCheck className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
          {authLoading
            ? 'Checking backend...'
            : busy
            ? 'Authenticating...'
            : mode === 'signin'
            ? 'Sign In'
            : 'Create Account'}
        </button>
      </form>

      {storageMode === 'local' && (
        <div className="mt-5 border-t border-slate-800 pt-4">
          <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-400">
            <Sparkles className="h-3.5 w-3.5" />
            Quick Dev / Test Accounts
          </div>
          <div className={`grid gap-2 ${compact ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                disabled={busy}
                onClick={() => handleDemo(acc.email, acc.label)}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2 text-left text-xs transition hover:border-amber-500/50 hover:bg-slate-800"
              >
                <span className="truncate font-medium text-slate-200">{acc.label}</span>
                <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                  {acc.badge}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
