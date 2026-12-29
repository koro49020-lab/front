// The 3D Studio (desktop app's 3D Studio tab, src-tauri/src/studio_show.rs):
// the studio page (/studio3d/show, served by the desktop app) shows THIS page
// with view=Studio on its main LED wall, in an iframe. Which graphic and theme
// is on that wall comes from the local relay's `studioState` push (relay/
// server.cjs), never from the URL, so changing the item is an ordinary view
// switch inside the page: the old graphic stays up until the new one's data is
// in hand. On the cloud socket the event never comes: the link stays on its
// fallback view.
//
// `currentStudioItem` must stay the same sum as desktop-app/src/studio3d/state.ts
// `currentItem` (and studio_show.rs `current_index`).

import { useEffect, useState, useSyncExternalStore } from 'react';
import SocketManager from './socketManager.tsx';

export const STUDIO_LINK_VIEW = 'Studio';

export interface StudioItem { id: string; view: string; theme: string; shot?: string; holdSec?: number }
export interface StudioState {
  rev: number;
  items: StudioItem[];
  playing: boolean;
  index: number;
  anchor: number;
  blackInGame?: boolean;
}

const DEFAULT_HOLD_SEC = 12;
export const holdMs = (item: StudioItem): number => {
  const s = Number(item.holdSec);
  return (Number.isFinite(s) && s >= 1 ? s : DEFAULT_HOLD_SEC) * 1000;
};

/** The item on screen at `now`, and when it started (ms) and ends (ms; Infinity while paused). */
export function currentStudioItem(state: StudioState | null, now: number): { index: number; item: StudioItem | null; startedAt: number; endsAt: number } {
  const items = state?.items || [];
  if (!state || !items.length) return { index: 0, item: null, startedAt: 0, endsAt: Infinity };
  const n = items.length;
  let i = (Math.max(0, Math.floor(Number(state.index) || 0))) % n;
  const anchor = Number(state.anchor) || now;
  if (!state.playing) return { index: i, item: items[i], startedAt: anchor, endsAt: Infinity };
  const cycle = Math.max(1, items.reduce((sum, it) => sum + holdMs(it), 0));
  const elapsed = Math.max(0, now - anchor);
  let left = elapsed % cycle;
  let start = now - left;
  for (;;) {
    const h = holdMs(items[i]);
    if (left < h) return { index: i, item: items[i], startedAt: start, endsAt: start + h };
    left -= h;
    start += h;
    i = (i + 1) % n;
  }
}

let state: StudioState | null = null;
let listening = false;
const subscribers = new Set<() => void>();

function normalise(raw: any): StudioState | null {
  if (!raw || typeof raw !== 'object') return null;
  const items: StudioItem[] = Array.isArray(raw.items)
    ? raw.items.filter((it: any) => it && typeof it.view === 'string' && it.view).map((it: any) => ({
      id: String(it.id ?? ''), view: it.view, theme: typeof it.theme === 'string' && it.theme ? it.theme : 'Theme1',
      shot: typeof it.shot === 'string' ? it.shot : undefined, holdSec: Number(it.holdSec) || undefined,
    }))
    : [];
  return {
    rev: Number(raw.rev) || 0, items, playing: !!raw.playing, index: Number(raw.index) || 0,
    anchor: Number(raw.anchor) || Date.now(), blackInGame: raw.blackInGame !== false,
  };
}

function onStudioState(raw: unknown) {
  const next = normalise(raw);
  if (!next || (state && state.rev > next.rev)) return;
  state = next;
  subscribers.forEach((fn) => fn());
}

function listen() {
  if (listening) return;
  listening = true;
  SocketManager.getInstance().connect().on('studioState', onStudioState);
}

export function subscribeStudioState(cb: () => void): () => void {
  listen();
  subscribers.add(cb);
  return () => { subscribers.delete(cb); };
}

export const getStudioState = (): StudioState | null => state;

/** Test hook: feed a state as if the relay pushed it. */
export const __pushStudioStateForTest = (raw: unknown): void => onStudioState(raw);

/** The studio item on the wall now (re-evaluated when it ends); null until the relay says. `enabled` false = no socket listener. */
export function useStudioItem(enabled: boolean): { item: StudioItem | null; state: StudioState | null } {
  const s = useSyncExternalStore(
    enabled ? subscribeStudioState : (() => () => {}),
    enabled ? getStudioState : () => null,
    () => null,
  );
  const [now, setNow] = useState(() => Date.now());
  const cur = currentStudioItem(s, now);
  useEffect(() => {
    if (!enabled || !Number.isFinite(cur.endsAt)) return undefined;
    const t = setTimeout(() => setNow(Date.now()), Math.max(50, cur.endsAt - Date.now() + 20));
    return () => clearTimeout(t);
  }, [enabled, cur.endsAt, s]);
  // A new state re-evaluates at once.
  useEffect(() => { setNow(Date.now()); }, [s]);
  return { item: cur.item, state: s };
}
