// THEME10 TOTAL POINTS RANKING — which matches are folded into ONE summed
// column ("M1-12"), set with the controller below the 1080 frame.
//
// Kept like scheduleTimer.ts: localStorage + BroadcastChannel, so it is saved
// across reloads and every tab / window of ONE browser follows it. No server
// and no relay traffic. Operate it where the overlay runs (OBS: Browser
// Source → Interact), or in the same browser as the overlay.
//
// Stored per round (round id → match ids), so switching rounds keeps each
// round's own pick.
import { useEffect, useState } from 'react';

export interface OverallSum {
  byRound: Record<string, string[]>;
  /** Newest write wins across windows. */
  stamp: number;
}

const KEY = 'theme10.overallSum';
const CHANNEL = 'theme10-overall-sum';
const EMPTY: OverallSum = { byRound: {}, stamp: 0 };

const parse = (raw: unknown): OverallSum | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<OverallSum>;
  const byRound: Record<string, string[]> = {};
  if (r.byRound && typeof r.byRound === 'object') {
    for (const [k, v] of Object.entries(r.byRound)) {
      if (Array.isArray(v)) byRound[k] = v.filter((x) => typeof x === 'string').slice(0, 100);
    }
  }
  return { byRound, stamp: typeof r.stamp === 'number' && isFinite(r.stamp) ? r.stamp : 0 };
};

const readStored = (): OverallSum => {
  try { return parse(JSON.parse(window.localStorage.getItem(KEY) || 'null')) ?? EMPTY; } catch { return EMPTY; }
};

let current: OverallSum | null = null;
const listeners = new Set<(s: OverallSum) => void>();
let channel: BroadcastChannel | null = null;

const accept = (s: OverallSum) => {
  if (current && s.stamp < current.stamp) return;
  current = s;
  listeners.forEach((l) => l(s));
};

const getChannel = () => {
  if (channel || typeof BroadcastChannel === 'undefined') return channel;
  channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (e) => { const s = parse(e.data); if (s) accept(s); };
  return channel;
};

const get = (): OverallSum => {
  if (!current) current = typeof window === 'undefined' ? EMPTY : readStored();
  return current;
};

/** Set the summed match ids of one round and tell every window. */
export const setSummed = (roundKey: string, ids: string[]) => {
  const prev = get();
  const next: OverallSum = { byRound: { ...prev.byRound, [roundKey]: Array.from(new Set(ids)) }, stamp: Math.max(Date.now(), prev.stamp + 1) };
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* locked-down source */ }
  getChannel()?.postMessage(next);
  accept(next);
};

/** The summed match ids of one round, re-rendered on every change. */
export function useSummed(roundKey: string): string[] {
  const [state, setState] = useState<OverallSum>(get);
  useEffect(() => {
    getChannel();
    listeners.add(setState);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY) return;
      try { const s = parse(JSON.parse(e.newValue || 'null')); if (s) accept(s); } catch { /* ignore */ }
    };
    window.addEventListener('storage', onStorage);
    return () => { listeners.delete(setState); window.removeEventListener('storage', onStorage); };
  }, []);
  return state.byRound[roundKey] ?? [];
}

/** "M1-12", "M1-3,5,7-8" from match numbers. */
export const rangeLabel = (nos: number[]): string => {
  const s = Array.from(new Set(nos)).sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    parts.push(j > i ? `${s[i]}-${s[j]}` : `${s[i]}`);
    i = j;
  }
  return parts.length ? `M${parts.join(',')}` : '';
};
