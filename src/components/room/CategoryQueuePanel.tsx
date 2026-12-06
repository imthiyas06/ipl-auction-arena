'use client';

import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FastForward,
  GripVertical,
  Trash2,
} from 'lucide-react';
import { formatCurrencyLakhs, getCountryFlag } from '@/lib/auction-rules';
import type { QueueCategoryKey, QueueItem } from '@/lib/types';

interface CategoryQueuePanelProps {
  roomCode: string;
  queue: QueueItem[];
  isHost: boolean;
  isLiveMode: boolean;
  onRefresh: () => Promise<void>;
  onIntroducePlayer?: (queueId: string) => Promise<void>;
}

const DEFAULT_CATEGORIES: Array<{ key: QueueCategoryKey; label: string; accent: string }> = [
  { key: 'Legend', label: 'Legends', accent: 'border-amber-500/40 bg-amber-500/10 text-amber-300' },
  { key: 'Batter', label: 'Batters', accent: 'border-sky-500/40 bg-sky-500/10 text-sky-300' },
  { key: 'Wicketkeeper Batter', label: 'Wicketkeepers', accent: 'border-purple-500/40 bg-purple-500/10 text-purple-300' },
  { key: 'All-Rounder', label: 'All-Rounders', accent: 'border-orange-500/40 bg-orange-500/10 text-orange-300' },
  { key: 'Bowler', label: 'Bowlers', accent: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' },
];

function getItemCategory(item: QueueItem): QueueCategoryKey {
  return item.player.isLegend ? 'Legend' : item.player.role;
}

function inferCategoryOrder(queue: QueueItem[]): QueueCategoryKey[] {
  const seen: QueueCategoryKey[] = [];
  for (const item of queue) {
    if (item.status !== 'queued') continue;
    const cat = getItemCategory(item);
    if (!seen.includes(cat)) seen.push(cat);
  }
  for (const def of DEFAULT_CATEGORIES) {
    if (!seen.includes(def.key)) seen.push(def.key);
  }
  return seen;
}

export function CategoryQueuePanel({
  roomCode,
  queue,
  isHost,
  isLiveMode,
  onRefresh,
  onIntroducePlayer,
}: CategoryQueuePanelProps) {
  const [dragKey, setDragKey] = useState<QueueCategoryKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const categoryOrder = inferCategoryOrder(queue);
  const queuedItems = queue.filter((q) => q.status === 'queued');

  async function applyCategoryOrder(nextOrder: QueueCategoryKey[]) {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/rooms/${roomCode}/queue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reorder_categories', categoryOrder: nextOrder }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not reorder categories');
      await onRefresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Reorder failed');
    } finally {
      setBusy(false);
    }
  }

  function handleDrop(targetKey: QueueCategoryKey) {
    if (!dragKey || dragKey === targetKey) return;
    const next = [...categoryOrder];
    const fromIdx = next.indexOf(dragKey);
    const toIdx = next.indexOf(targetKey);
    if (fromIdx === -1 || toIdx === -1) return;
    next.splice(fromIdx, 1);
    next.splice(toIdx, 0, dragKey);
    setDragKey(null);
    applyCategoryOrder(next);
  }

  function moveCategory(key: QueueCategoryKey, dir: 'up' | 'down') {
    const next = [...categoryOrder];
    const idx = next.indexOf(key);
    const target = dir === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || target < 0 || target >= next.length) return;
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    applyCategoryOrder(next);
  }

  async function removeQueuedPlayer(queueId: string) {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/rooms/${roomCode}/queue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'remove_player', queueId }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not remove player');
      await onRefresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Remove failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {err && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {err}
        </div>
      )}

      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-400">
            Category Auction Order (Drag Boxes to Reorder Queue)
          </p>
          <span className="text-[11px] text-slate-400">{queuedItems.length} queued</span>
        </div>

        <div className="grid gap-2">
          {categoryOrder.map((catKey, pos) => {
            const meta = DEFAULT_CATEGORIES.find((c) => c.key === catKey)!;
            const catItems = queuedItems.filter((q) => getItemCategory(q) === catKey);
            const firstItem = catItems[0];

            return (
              <div
                key={catKey}
                draggable={isHost && !busy}
                onDragStart={() => setDragKey(catKey)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDrop(catKey)}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 transition ${
                  dragKey === catKey ? 'opacity-50 ring-2 ring-amber-400' : ''
                } ${meta.accent}`}
              >
                <div className="flex items-center gap-2.5">
                  {isHost && <GripVertical className="h-4 w-4 cursor-grab opacity-75" />}
                  <span className="rounded-md bg-slate-950/70 px-2 py-0.5 font-mono text-[11px] font-bold">
                    #{pos + 1}
                  </span>
                  <div>
                    <p className="text-xs font-extrabold">{meta.label}</p>
                    <p className="text-[10px] opacity-80">
                      {catItems.length} players remaining
                      {firstItem ? ` • Next: ${firstItem.player.fullName}` : ''}
                    </p>
                  </div>
                </div>

                {isHost && (
                  <div className="flex items-center gap-1.5">
                    {isLiveMode && firstItem && onIntroducePlayer && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onIntroducePlayer(firstItem.id)}
                        className="flex items-center gap-1 rounded-lg bg-slate-950/80 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-900"
                        title={`Bring next ${meta.label} player on stage`}
                      >
                        <FastForward className="h-3 w-3 text-amber-400" /> Call Next
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy || pos === 0}
                      onClick={() => moveCategory(catKey, 'up')}
                      className="rounded-lg bg-slate-950/60 p-1 hover:bg-slate-950 disabled:opacity-30"
                      title="Move category up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy || pos === categoryOrder.length - 1}
                      onClick={() => moveCategory(catKey, 'down')}
                      className="rounded-lg bg-slate-950/60 p-1 hover:bg-slate-950 disabled:opacity-30"
                      title="Move category down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Upcoming Players List with Remove Option */}
      <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
        {queuedItems.slice(0, 60).map((item, idx) => (
          <div
            key={item.id}
            className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-1.5 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-6 font-mono text-[10px] text-slate-500">#{idx + 1}</span>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                {item.player.isLegend ? 'LEGEND' : item.player.role === 'Wicketkeeper Batter' ? 'WK' : item.player.role.toUpperCase().slice(0, 3)}
              </span>
              <span className="truncate font-semibold text-white">
                {getCountryFlag(item.player.country)} {item.player.fullName}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-[11px] text-amber-300">
                {formatCurrencyLakhs(item.player.basePriceLakhs)}
              </span>
              {isHost && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => removeQueuedPlayer(item.id)}
                  className="rounded p-1 text-slate-400 hover:bg-red-500/20 hover:text-red-400"
                  title="Remove player from auction"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
