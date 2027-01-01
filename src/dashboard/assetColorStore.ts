// Per-asset hue / saturation for HUD asset links (AssetColor.tsx on each
// asset tile). Held by the desktop app's local relay, never the backend:
// GET  RELAY_ORIGIN/local/asset-adjust        every set colour (sliders start from it)
// POST RELAY_ORIGIN/local/asset-adjust        { url, hue, sat } (this PC's trusted pages only)
// Every open public/asset.html link of that file gets the change pushed at
// once over its Server-Sent Events stream (relay server.cjs applyAssetAdjust).
// Keyed by the file's URL, so links already in OBS follow it with no change.
// Server bandwidth: none. Both calls go to 127.0.0.1.
import { useSyncExternalStore } from 'react';
import { RELAY_ORIGIN } from '../login/api.tsx';

export interface AssetColor { hue: number; sat: number }
export const DEFAULT_ASSET_COLOR: AssetColor = { hue: 0, sat: 100 };
export const HUE_RANGE = { min: -180, max: 180 };
export const SAT_RANGE = { min: 0, max: 200 };

export type RelayStatus = 'unknown' | 'up' | 'down';

interface State { colors: Record<string, AssetColor>; relay: RelayStatus }
let state: State = { colors: {}, relay: 'unknown' };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  if (state.relay === 'unknown' && !loading) refreshAssetColors();
  return () => { listeners.delete(l); };
};
const get = () => state;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));
export const isDefaultColor = (c: AssetColor) => c.hue === 0 && c.sat === 100;

/** CSS filter for a colour ('' at the defaults), same order as asset.html. */
export function assetColorFilter(c: AssetColor | undefined): string {
  if (!c || isDefaultColor(c)) return '';
  const f: string[] = [];
  if (c.hue) f.push(`hue-rotate(${c.hue}deg)`);
  if (c.sat !== 100) f.push(`saturate(${c.sat}%)`);
  return f.join(' ');
}

let loading = false;
/** Reads every set colour from the relay (once on first use; again on "retry"). */
export async function refreshAssetColors(): Promise<void> {
  loading = true;
  try {
    const r = await fetch(`${RELAY_ORIGIN}/local/asset-adjust`, { cache: 'no-store' });
    if (!r.ok) throw new Error(String(r.status));
    const d = await r.json();
    const colors: Record<string, AssetColor> = {};
    for (const [url, v] of Object.entries<any>(d?.items || {})) {
      colors[url] = { hue: clamp(Number(v?.hue) || 0, -180, 180), sat: clamp(Number(v?.sat ?? 100), 0, 200) };
    }
    // Keep a change typed meanwhile (its POST is still on the way).
    state = { colors: { ...colors, ...pendingColors() }, relay: 'up' };
  } catch {
    state = { ...state, relay: 'down' };
  } finally {
    loading = false;
    emit();
  }
}

// Dragging a slider: the newest value per URL goes out at most every 40 ms,
// the last one always.
const SEND_EVERY_MS = 40;
const queued = new Map<string, AssetColor>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const pendingColors = () => Object.fromEntries(queued);

async function post(url: string, c: AssetColor) {
  try {
    const r = await fetch(`${RELAY_ORIGIN}/local/asset-adjust`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url, hue: c.hue, sat: c.sat }),
    });
    if (!r.ok) throw new Error(String(r.status));
    if (state.relay !== 'up') { state = { ...state, relay: 'up' }; emit(); }
  } catch {
    state = { ...state, relay: 'down' };
    emit();
  }
}

// One POST per URL at a time, so the relay never gets an older value last.
const inflight = new Set<string>();
function flush(url: string) {
  timers.delete(url);
  const c = queued.get(url);
  if (!c) return;
  queued.delete(url);
  inflight.add(url);
  post(url, c).finally(() => {
    inflight.delete(url);
    if (queued.has(url) && !timers.has(url)) timers.set(url, setTimeout(() => flush(url), SEND_EVERY_MS));
  });
}

/** Sets one asset file's colour: shown here at once, sent to the relay (throttled). */
export function setAssetColor(url: string, c: AssetColor): void {
  const next = { hue: clamp(c.hue, -180, 180), sat: clamp(c.sat, 0, 200) };
  const colors = { ...state.colors };
  if (isDefaultColor(next)) delete colors[url]; else colors[url] = next;
  state = { ...state, colors };
  emit();
  queued.set(url, next);
  if (!timers.has(url) && !inflight.has(url)) timers.set(url, setTimeout(() => flush(url), 0));
}

/** Every asset's colour and whether the relay answered. */
export function useAssetColors(): State {
  return useSyncExternalStore(subscribe, get, get);
}

/** Test hook: back to the first-load state. */
export function resetAssetColorsForTest() {
  state = { colors: {}, relay: 'unknown' };
  queued.clear();
  inflight.clear();
  timers.forEach((t) => clearTimeout(t));
  timers.clear();
  loading = false;
}
