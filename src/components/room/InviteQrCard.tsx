'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Globe, QrCode, Wifi } from 'lucide-react';

interface InviteQrCardProps {
  roomCode: string;
  compact?: boolean;
}

export function InviteQrCard({ roomCode, compact = false }: InviteQrCardProps) {
  const [baseUrl, setBaseUrl] = useState('');
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [customBase, setCustomBase] = useState(() => {
    if (typeof window === 'undefined') return '';
    return window.localStorage.getItem('ipl_arena_public_url') || '';
  });
  const [netMode, setNetMode] = useState<'cloud' | 'lan' | 'localhost'>('lan');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState<'link' | 'code' | null>(null);

  function updateCustomBase(val: string) {
    setCustomBase(val);
    if (typeof window !== 'undefined') {
      if (val.trim()) window.localStorage.setItem('ipl_arena_public_url', val.trim());
      else window.localStorage.removeItem('ipl_arena_public_url');
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/network-info', { cache: 'no-store' });
        const data = (await res.json()) as {
          shareBaseUrl: string;
          lanUrls?: string[];
          mode: 'cloud' | 'lan' | 'localhost';
        };
        if (!cancelled) {
          setBaseUrl(data.shareBaseUrl);
          setLanUrls(data.lanUrls || []);
          setNetMode(data.mode);
        }
      } catch {
        if (!cancelled && typeof window !== 'undefined') {
          setBaseUrl(window.location.origin);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const effectiveBase = (customBase.trim() || baseUrl).replace(/\/+$/, '');
  const inviteUrl = effectiveBase ? `${effectiveBase}/join?code=${roomCode}` : '';

  useEffect(() => {
    if (!inviteUrl) return;
    let cancelled = false;
    QRCode.toDataURL(inviteUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#070B14', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [inviteUrl]);

  function copy(val: string, kind: 'link' | 'code') {
    navigator.clipboard.writeText(val).catch(() => {});
    setCopied(kind);
    setTimeout(() => setCopied(null), 2000);
  }

  return (
    <div className="rounded-2xl border border-amber-500/30 bg-[#0A1120] p-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        {qrDataUrl ? (
          <div className="flex shrink-0 flex-col items-center rounded-xl bg-white p-2 shadow-lg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrDataUrl} alt={`QR code to join room ${roomCode}`} className="h-32 w-32" />
            <span className="mt-1 font-mono text-[10px] font-bold text-slate-900">
              SCAN TO JOIN
            </span>
          </div>
        ) : (
          <div className="flex h-36 w-36 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-slate-950 text-slate-500">
            <QrCode className="h-8 w-8" />
          </div>
        )}

        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
              {netMode === 'cloud' ? (
                <>
                  <Globe className="h-3 w-3" /> Public Cloud URL
                </>
              ) : (
                <>
                  <Wifi className="h-3 w-3" /> Multi-Device Network Link
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() => copy(roomCode, 'code')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-xs font-extrabold tracking-widest text-amber-300 hover:border-amber-500/50"
            >
              {roomCode}
              {copied === 'code' ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-slate-400" />
              )}
            </button>
          </div>

          <p className="text-xs text-slate-300">
            Scan the QR code with another phone or copy this link to join from another laptop:
          </p>

          <div className="flex flex-wrap gap-2">
            <input
              readOnly
              value={inviteUrl}
              className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-emerald-300 outline-none"
            />
            <button
              type="button"
              disabled={!inviteUrl}
              onClick={() => copy(inviteUrl, 'link')}
              className="flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {copied === 'link' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied === 'link' ? 'Copied!' : 'Copy Link'}
            </button>
          </div>

          {!compact && (
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-slate-400">Public / Cloud / Tunnel URL:</span>
                <input
                  type="url"
                  value={customBase}
                  onChange={(e) => updateCustomBase(e.target.value)}
                  placeholder="https://your-app.vercel.app or https://xxx.trycloudflare.com"
                  className="min-w-[220px] flex-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 text-[11px] text-slate-200 outline-none focus:border-amber-500"
                />
              </div>

              {lanUrls.length > 1 && netMode !== 'cloud' && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-slate-400">Detected IPs:</span>
                  {lanUrls.map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => updateCustomBase(u)}
                      className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${
                        effectiveBase === u
                          ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {u.replace('http://', '')}
                    </button>
                  ))}
                </div>
              )}

              {netMode !== 'cloud' && !customBase.trim() && (
                <p className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-2.5 py-1.5 text-[11px] text-amber-200/90">
                  <strong>Joining from a phone?</strong> Both devices must be on the same private Wi-Fi
                  (avoid connecting your laptop to the phone&apos;s own hotspot) with Windows Firewall
                  allowing port <span className="font-mono">3000</span> — or deploy to Cloud Run /
                  Vercel (or run a public tunnel and paste its HTTPS URL above).
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
