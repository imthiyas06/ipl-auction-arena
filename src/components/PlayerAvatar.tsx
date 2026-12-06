'use client';

import { useState } from 'react';
import type { PlayerRole } from '@/lib/types';

interface PlayerAvatarProps {
  name: string;
  role: PlayerRole | string;
  photoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function roleGradient(role: string): string {
  switch (role) {
    case 'Batter':
      return 'from-sky-500/30 via-slate-900 to-blue-950 border-sky-500/40 text-sky-300';
    case 'Wicketkeeper Batter':
      return 'from-purple-500/30 via-slate-900 to-indigo-950 border-purple-500/40 text-purple-300';
    case 'All-Rounder':
      return 'from-amber-500/30 via-slate-900 to-orange-950 border-amber-500/40 text-amber-300';
    case 'Bowler':
      return 'from-emerald-500/30 via-slate-900 to-teal-950 border-emerald-500/40 text-emerald-300';
    default:
      return 'from-slate-600/30 via-slate-900 to-slate-950 border-slate-600/40 text-slate-300';
  }
}

export function PlayerAvatar({ name, role, photoUrl, size = 'lg' }: PlayerAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imgError = Boolean(photoUrl && failedUrl === photoUrl);

  const dims =
    size === 'sm'
      ? 'h-10 w-10 text-xs rounded-xl'
      : size === 'md'
      ? 'h-16 w-16 text-lg rounded-2xl'
      : 'h-36 w-36 sm:h-44 sm:w-44 text-3xl rounded-2xl';

  if (photoUrl && !imgError) {
    return (
      <div className={`relative overflow-hidden border border-slate-700/70 bg-slate-900 shrink-0 ${dims}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photoUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(photoUrl)}
          className="h-full w-full object-cover object-top"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex shrink-0 flex-col items-center justify-center overflow-hidden border bg-gradient-to-br ${roleGradient(
        role
      )} ${dims}`}
    >
      <svg
        viewBox="0 0 100 100"
        className="absolute inset-0 h-full w-full opacity-20"
        aria-hidden="true"
      >
        <circle cx="50" cy="34" r="18" fill="currentColor" />
        <path d="M18 92c0-18 14-30 32-30s32 12 32 30" fill="currentColor" />
      </svg>
      <span className="relative z-10 font-[family-name:var(--font-space)] font-bold tracking-wider">
        {getInitials(name)}
      </span>
      {size === 'lg' && (
        <span className="relative z-10 mt-1 rounded-full bg-slate-950/70 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-slate-300">
          {role === 'Wicketkeeper Batter' ? 'WK-BAT' : role.toUpperCase()}
        </span>
      )}
    </div>
  );
}
