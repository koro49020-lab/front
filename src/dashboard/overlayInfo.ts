// Info overlay link (DisplayHud → Observer → Info): ONE link whose view AND
// theme the operator switches from the website — the Info tile's dropdown
// picks the view, the theme picker picks the theme — so a single OBS source can
// show any post-match / awards / pre-match / schedule view or ranking page in
// whichever built-in theme is selected.
//
// Sources, newest `stamp` wins (the same scheme as SWITCH FLAGS,
// Themes/shared/hooks/logoFlagSwitch.ts):
//   - localStorage, so an OBS reload paints the last pick on its first frame
//     (and outlives the local relay's short cache of the overlay-sync answer),
//   - the overlay-sync answer's `overlayInfo` (overlaySync.ts),
//   - the live 'overlayPage' push's `pageCmd.info`
//     (overlaySync.controller.js sendOverlayInfo).
//
// Rotation: the pick can instead be a list of views that the link plays one
// after another, every `intervalSec`, optionally shuffled. Nothing is sent
// while it plays: every overlay works out the current item from the
// rotation's `stamp` and its own clock, so all sources on one PC show the
// same item and change together. A shuffle is seeded by `stamp` and the loop
// number, so every source shuffles the same way, with a new order each loop.
//
// Standings pages: a Match / Overall standings item with no fixed page stays
// on screen until ALL its pages have been shown — one step of `intervalSec`
// per page, pages in order, then the next item. The page count is what the
// ranking itself reported (rankingPager onRankingPages), remembered in
// localStorage per theme so the next show knows it before the ranking mounts.

import { useSyncExternalStore } from 'react';
import { holdRankingPageLocal, onRankingPages } from '../Themes/shared/hooks/rankingPager.ts';
import { getShowState, sendInfoLoop, subscribeShowState } from './showState.ts';

/** The `view` query value that marks an Info link. */
export const INFO_LINK_VIEW = 'Info';
const STORAGE_KEY = 'overlayInfo:v1';
const VIEW_RE = /^[A-Za-z0-9_]{1,40}$/;
const THEME_RE = /^Theme\d{1,3}$/;

/**
 * Where an overlay (drawn at 1920×1080) sits on the Info link's 1920×1080
 * stage (the same size as the OBS source): x/y in stage px, s = width scale, sy = height scale (missing = s,
 * the overlay's own 16:9). Width and height are set separately in the editor.
 * crop: px cut off each side of the overlay's own 1920×1080 frame, like an
 * OBS source crop (Alt+drag in the editor). x/y is then the top-left of the
 * part that is left, and the box on screen is that part times s / sy.
 */
export interface InfoCrop { l: number; t: number; r: number; b: number }
export interface InfoLayout { x: number; y: number; s: number; sy?: number; crop?: InfoCrop }
/** The height scale of a layout. */
export const layoutSy = (l: InfoLayout) => l.sy ?? l.s;
const NO_CROP: InfoCrop = { l: 0, t: 0, r: 0, b: 0 };
/** The px cut off each side (none = all 0). */
export const layoutCrop = (l: InfoLayout): InfoCrop => l.crop ?? NO_CROP;
/** Smallest part of an overlay a crop can leave, in its own px. */
export const MIN_CROP_KEEP = 20;
/** The box an overlay takes on the stage, after crop and scale. */
export function layoutBox(l: InfoLayout): { x: number; y: number; w: number; h: number } {
  const c = layoutCrop(l);
  return { x: l.x, y: l.y, w: (1920 - c.l - c.r) * l.s, h: (1080 - c.t - c.b) * layoutSy(l) };
}
/** A crop kept in range: no side below 0, at least MIN_CROP_KEEP px left each way; null = no crop. */
export function cleanCrop(raw: unknown): InfoCrop | null {
  const c = raw as Partial<InfoCrop> | null;
  if (!c || typeof c !== 'object') return null;
  const v = (n: unknown) => { const x = Math.round(Number(n)); return Number.isFinite(x) && x > 0 ? x : 0; };
  let { l, t, r, b } = { l: v(c.l), t: v(c.t), r: v(c.r), b: v(c.b) };
  l = Math.min(l, 1920 - MIN_CROP_KEEP); r = Math.min(r, 1920 - MIN_CROP_KEEP - l);
  t = Math.min(t, 1080 - MIN_CROP_KEEP); b = Math.min(b, 1080 - MIN_CROP_KEEP - t);
  return l || t || r || b ? { l, t, r, b } : null;
}
export const INFO_STAGE_W = 1920;
export const INFO_STAGE_H = 1080;
/** No placement saved: the overlay at its own 1920×1080 size, filling the stage exactly. */
export const DEFAULT_INFO_LAYOUT: InfoLayout = { x: 0, y: 0, s: 1 };
export interface InfoBackground {
  url: string; kind: 'image' | 'video'; w: number; h: number; fit: 'cover' | 'contain';
  /** Colour adjustments, applied when shown (the stored file is untouched): hue turn in degrees (-180..180, default 0), saturation and lightness in % (0..200, default 100). Left out at their defaults. */
  hue?: number; sat?: number; light?: number;
}

export const BG_ADJUST_DEFAULTS = { hue: 0, sat: 100, light: 100 } as const;
const clampNum = (v: unknown, lo: number, hi: number, def: number): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def;
};
/** The colour adjustments of a background, only those away from their defaults. */
export function cleanAdjust(raw: { hue?: unknown; sat?: unknown; light?: unknown } | null | undefined): Pick<InfoBackground, 'hue' | 'sat' | 'light'> {
  const out: Pick<InfoBackground, 'hue' | 'sat' | 'light'> = {};
  const hue = clampNum(raw?.hue, -180, 180, 0);
  const sat = clampNum(raw?.sat, 0, 200, 100);
  const light = clampNum(raw?.light, 0, 200, 100);
  if (hue !== 0) out.hue = hue;
  if (sat !== 100) out.sat = sat;
  if (light !== 100) out.light = light;
  return out;
}
/** The CSS filter for a background's colour adjustments; undefined = none. */
export function backgroundFilter(b: Pick<InfoBackground, 'hue' | 'sat' | 'light'> | null | undefined): string | undefined {
  const a = cleanAdjust(b);
  const parts: string[] = [];
  if (a.hue !== undefined) parts.push(`hue-rotate(${a.hue}deg)`);
  if (a.sat !== undefined) parts.push(`saturate(${a.sat}%)`);
  if (a.light !== undefined) parts.push(`brightness(${a.light}%)`);
  return parts.length ? parts.join(' ') : undefined;
}
export interface InfoScene { background: InfoBackground | null; layouts: Record<string, InfoLayout> }

export interface InfoRotationItem { view: string; theme: string | null; page: number | null; layout?: InfoLayout | null }
export interface InfoRotation { items: InfoRotationItem[]; shuffle: boolean; intervalSec: number; stamp: number }

export interface OverlayInfo {
  view: string | null;
  theme: string | null;
  /** True while a rotation is playing. */
  rotating: boolean;
  /** Placement of the overlay on screen: the rotation item's, else the view's, else DEFAULT_INFO_LAYOUT. */
  layout: InfoLayout;
  background: InfoBackground | null;
}

let base: { view: string | null; theme: string | null } = { view: null, theme: null };
let rotation: InfoRotation | null = null;
let infoStamp = -1;
let scene: InfoScene = { background: null, layouts: {} };
let info: OverlayInfo = { view: null, theme: null, rotating: false, layout: DEFAULT_INFO_LAYOUT, background: null };
let lastStep = '';
/** Info links only (enableInfoPageLearning): tell the relay how far the rotation got. */
let reportLoop = false;
let lastLoopReport = '';
const PAGES_KEY = 'overlayInfo:pages:v1';
/** Pages per `theme|view`, as the rankings reported them. */
let knownPages: Record<string, number> = {};
try {
  const raw = JSON.parse(localStorage.getItem(PAGES_KEY) || 'null');
  if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw)) if (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 50) knownPages[k] = v as number;
  }
} catch { /* storage unavailable */ }
let timer: ReturnType<typeof setTimeout> | null = null;
const subscribers = new Set<() => void>();

const cleanTheme = (t: unknown): string | null => (typeof t === 'string' && THEME_RE.test(t) ? t : null);

const num = (v: unknown, lo: number, hi: number): number | null => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null;
};
export function cleanLayout(raw: unknown): InfoLayout | null {
  const l = raw as Partial<InfoLayout> | null;
  if (!l || typeof l !== 'object') return null;
  const x = num(l.x, -2560, 5120); const y = num(l.y, -1440, 2880); const s = num(l.s, 0.1, 4);
  if (x === null || y === null || s === null) return null;
  const sy = l.sy === undefined || l.sy === null ? null : num(l.sy, 0.1, 4);
  const out: InfoLayout = sy === null || sy === s ? { x, y, s } : { x, y, s, sy };
  const crop = cleanCrop(l.crop);
  if (crop) out.crop = crop;
  return out;
}
const MEDIA_RE = /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/(image|video)\/upload\//;
/**
 * One overlay background: the tournament's `overlayBackground` (shown behind
 * the Info link and the desktop 3D Studio), or the older Info scene one. null
 * = none / not a Cloudinary picture or video.
 */
export function cleanBackground(raw: unknown): InfoBackground | null {
  const b = raw as Partial<InfoBackground> | null;
  const m = b && typeof b.url === 'string' ? MEDIA_RE.exec(b.url) : null;
  return m && b ? {
    url: b.url as string,
    kind: m[1] === 'video' ? 'video' : 'image',
    w: Number(b.w) || 0,
    h: Number(b.h) || 0,
    fit: b.fit === 'contain' ? 'contain' : 'cover',
    ...cleanAdjust(b),
  } : null;
}
export function cleanScene(raw: unknown): InfoScene {
  const sc = raw as { background?: Partial<InfoBackground> | null; layouts?: Record<string, unknown> } | null;
  const layouts: Record<string, InfoLayout> = {};
  if (sc?.layouts && typeof sc.layouts === 'object') {
    for (const [view, l] of Object.entries(sc.layouts)) {
      const c = VIEW_RE.test(view) ? cleanLayout(l) : null;
      if (c) layouts[view] = c;
    }
  }
  return { background: cleanBackground(sc?.background), layouts };
}

function cleanRotation(raw: unknown): InfoRotation | null {
  const r = raw as Partial<InfoRotation> | null;
  if (!r || !Array.isArray(r.items) || r.items.length < 2) return null;
  const items: InfoRotationItem[] = [];
  for (const it of r.items as unknown[]) {
    const i = it as { view?: unknown; theme?: unknown; page?: unknown; layout?: unknown } | null;
    if (!i || typeof i.view !== 'string' || !VIEW_RE.test(i.view)) return null;
    const page = Number.isInteger(i.page) && (i.page as number) >= 0 ? (i.page as number) : null;
    items.push({ view: i.view, theme: cleanTheme(i.theme), page, layout: cleanLayout(i.layout) });
  }
  const intervalSec = Number(r.intervalSec);
  if (!Number.isFinite(intervalSec) || intervalSec < 10) return null;
  return { items, shuffle: r.shuffle === true, intervalSec, stamp: Number(r.stamp) || 0 };
}

// ── Rotation order ───────────────────────────────────────────────────────
// mulberry32: tiny seeded PRNG, identical on every source.
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function loopOrder(r: InfoRotation, loop: number): number[] {
  const order = r.items.map((_, i) => i);
  if (!r.shuffle) return order;
  const rand = rng((r.stamp % 2147483647) + loop * 7919);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

// ── Steps ────────────────────────────────────────────────────────────────
const isStandings = (view: string) => view === 'MatchData' || view === 'OverAllData';
/** How many steps an item takes: every page of a standings item with no fixed page, else 1. */
function stepsOfItem(r: InfoRotation, i: number): number {
  const it = r.items[i];
  if (it.page !== null || !isStandings(it.view)) return 1;
  const theme = it.theme || base.theme || '';
  return knownPages[`${theme}|${it.view}`] || 1;
}
/** Steps in one loop (the same for every order). */
function loopSteps(r: InfoRotation): number {
  let n = 0;
  for (let i = 0; i < r.items.length; i++) n += stepsOfItem(r, i);
  return n;
}

// ── Time base ────────────────────────────────────────────────────────────
// The rotation counts from its `stamp` (when the website set it), unless
// something newer took over, on the local relay (showState.ts):
//   - a result started after a game (resultStartAt): item 1 from that moment,
//   - the result controller picked an item / paused (infoCtl).
// The newest of the three wins.
interface TimeBase { base: number; pausedSlot: number | null }
function timeBase(r: InfoRotation): TimeBase {
  let best = { at: r.stamp, base: r.stamp, pausedSlot: null as number | null };
  const { showState, infoCtl } = getShowState();
  const start = showState?.resultStartAt || 0;
  if (start > best.at) best = { at: start, base: start, pausedSlot: null };
  if (infoCtl && infoCtl.setAt > best.at) {
    best = { at: infoCtl.setAt, base: infoCtl.anchor, pausedSlot: infoCtl.paused ? infoCtl.slot : null };
  }
  return { base: best.base, pausedSlot: best.pausedSlot };
}

/**
 * The step on screen at `now`: its item, the standings page it holds, and
 * when the next change is due. A slot counts steps (loop * steps + position).
 */
function currentSlot(r: InfoRotation, now: number): {
  index: number; page: number | null; nextAt: number; slot: number; order: number[]; starts: number[]; counts: number[]; total: number;
} {
  const n = r.items.length;
  const total = loopSteps(r);
  const ms = r.intervalSec * 1000;
  const tb = timeBase(r);
  const slot = tb.pausedSlot ?? Math.max(0, Math.floor((now - tb.base) / ms));
  const loop = Math.floor(slot / total);
  const pos = slot % total;
  let order = loopOrder(r, loop);
  // A new shuffled loop never opens on the item the last loop closed on.
  if (r.shuffle && loop > 0 && n > 1) {
    const prev = loopOrder(r, loop - 1);
    if (order[0] === prev[n - 1]) order = [order[1], order[0], ...order.slice(2)];
  }
  // Before a result start that is still ahead (WWCD on screen), the first
  // change is that start.
  const nextAt = tb.pausedSlot !== null ? Infinity : Math.max(tb.base, tb.base + (slot + 1) * ms);
  const counts = order.map((i) => stepsOfItem(r, i));
  const starts: number[] = [];
  let at = 0;
  counts.forEach((c) => { starts.push(at); at += c; });
  let k = 0;
  while (k < n - 1 && pos >= starts[k + 1]) k++;
  const item = r.items[order[k]];
  const page = item.page !== null ? item.page : isStandings(item.view) ? pos - starts[k] : null;
  return { index: order[k], page, nextAt, slot, order, starts, counts, total };
}

// ── Snapshot ─────────────────────────────────────────────────────────────
const sameCrop = (a: InfoCrop, b: InfoCrop) => a.l === b.l && a.t === b.t && a.r === b.r && a.b === b.b;
const sameLayout = (a: InfoLayout, b: InfoLayout) => a.x === b.x && a.y === b.y && a.s === b.s
  && layoutSy(a) === layoutSy(b) && sameCrop(layoutCrop(a), layoutCrop(b));
const sameBackground = (a: InfoBackground | null, b: InfoBackground | null) =>
  a === b || (!!a && !!b && a.url === b.url && a.fit === b.fit);
/**
 * The desktop Show Flow switches to the next match once the Auto-result has
 * shown every step (pages included) since the result started: say so to the
 * local relay (server.cjs infoLoop). Sent only when something changes.
 */
function reportLoopProgress(r: InfoRotation, slot: number, total: number): void {
  const start = getShowState().showState?.resultStartAt || 0;
  if (start <= 0) return;
  const done = Date.now() >= start && slot >= total;
  const key = `${start}:${total}:${r.intervalSec}:${done}`;
  if (key === lastLoopReport) return;
  lastLoopReport = key;
  try { sendInfoLoop({ resultStartAt: start, total, intervalSec: r.intervalSec, done }); } catch { /* no socket */ }
}

function recompute(): void {
  if (timer) { clearTimeout(timer); timer = null; }
  let next: OverlayInfo;
  if (rotation) {
    const { index, page, nextAt, slot, total } = currentSlot(rotation, Date.now());
    const item = rotation.items[index];
    if (reportLoop) reportLoopProgress(rotation, slot, total);
    // A standings step holds its page, before subscribers re-render so the
    // ranking mounts on that page.
    const step = `${slot}:${index}:${page}`;
    if (step !== lastStep) holdRankingPageLocal(item.view, page);
    lastStep = step;
    next = {
      view: item.view, theme: item.theme || base.theme, rotating: true,
      layout: item.layout || scene.layouts[item.view] || DEFAULT_INFO_LAYOUT,
      background: scene.background,
    };
    if (subscribers.size > 0 && Number.isFinite(nextAt)) {
      timer = setTimeout(recompute, Math.min(2 ** 31 - 1, Math.max(50, nextAt - Date.now() + 20)));
    }
  } else {
    lastStep = '';
    next = {
      view: base.view, theme: base.theme, rotating: false,
      layout: (base.view && scene.layouts[base.view]) || DEFAULT_INFO_LAYOUT,
      background: scene.background,
    };
  }
  if (next.view === info.view && next.theme === info.theme && next.rotating === info.rotating
    && sameLayout(next.layout, info.layout) && sameBackground(next.background, info.background)) return;
  info = next;
  subscribers.forEach((fn) => fn());
}

try {
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  if (stored && typeof stored.view === 'string' && VIEW_RE.test(stored.view)) {
    base = { view: stored.view, theme: cleanTheme(stored.theme) };
    rotation = cleanRotation(stored.rotation);
    scene = cleanScene(stored.scene);
    infoStamp = Number(stored.stamp) || 0;
  }
} catch { /* storage unavailable */ }
// First frame already on the right item; the timer starts with the first subscriber.
recompute();

/** Applies a `{ view, theme, stamp, rotation? }` answer or push; older than what is held is ignored. */
export function applyOverlayInfo(raw: unknown): void {
  const v = raw as { view?: unknown; theme?: unknown; stamp?: unknown; rotation?: unknown; scene?: unknown } | null;
  if (!v || typeof v.view !== 'string' || !VIEW_RE.test(v.view)) return;
  const stamp = Number(v.stamp) || 0;
  // A never-set account answers stamp 0: it only fills in when nothing is held.
  if (stamp < infoStamp || (stamp === 0 && base.view)) return;
  infoStamp = stamp;
  const theme = cleanTheme(v.theme);
  const rot = cleanRotation(v.rotation);
  // An answer from a backend without scenes carries none: keep what is held.
  const sc = v.scene === undefined ? scene : cleanScene(v.scene);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ view: v.view, theme, stamp, rotation: rot, scene: sc })); } catch { /* storage unavailable */ }
  base = { view: v.view, theme };
  rotation = rot;
  scene = sc;
  lastStep = '';
  recompute();
}

/**
 * Info links only (PublicThemeRenderer): remember how many pages the shown
 * standings have, so the rotation waits for the last one. Other overlay links
 * draw other themes and must not write the counts.
 */
let learning = false;
export function enableInfoPageLearning(): void {
  if (learning) return;
  learning = true;
  reportLoop = true;
  recompute();
  onRankingPages((view, pages) => {
    if (!rotation || info.view !== view || !info.theme) return;
    const key = `${info.theme}|${view}`;
    if (knownPages[key] === pages) return;
    knownPages = { ...knownPages, [key]: pages };
    try { localStorage.setItem(PAGES_KEY, JSON.stringify(knownPages)); } catch { /* storage unavailable */ }
    recompute();
  });
}
/** Tests: forget the learned page counts. */
export function resetInfoPagesForTest(pages: Record<string, number> = {}): void { knownPages = { ...pages }; lastStep = ''; recompute(); }

let unsubShow: (() => void) | null = null;
function subscribe(cb: () => void) {
  subscribers.add(cb);
  if (subscribers.size === 1) {
    unsubShow = subscribeShowState(recompute);
    recompute(); // starts the rotation timer
  }
  return () => {
    subscribers.delete(cb);
    if (subscribers.size === 0) {
      if (timer) { clearTimeout(timer); timer = null; }
      unsubShow?.(); unsubShow = null;
    }
  };
}
const getInfo = () => info;
/** The current snapshot (tests; components use useOverlayInfo). */
export const getOverlayInfoSnapshot = getInfo;

/** What an Info link shows now; null fields = the account has not picked one yet. */
export function useOverlayInfo(): OverlayInfo {
  return useSyncExternalStore(subscribe, getInfo, getInfo);
}

/** The playing rotation, for the result controller (InfoControlStrip.tsx). */
export interface RotationNow {
  rotation: InfoRotation;
  /** Step counted from the time base (loop * steps + position). */
  slot: number;
  /** Item indexes in the order this loop plays them. */
  order: number[];
  /** For each entry of `order`: its first step in the loop, and how many steps (pages) it takes. */
  starts: number[];
  counts: number[];
  /** Steps in one loop. */
  total: number;
  /** The standings page on screen (null = not a standings item). */
  page: number | null;
  paused: boolean;
}
export function getRotationNow(): RotationNow | null {
  if (!rotation) return null;
  const { slot, order, starts, counts, total, page } = currentSlot(rotation, Date.now());
  return { rotation, slot, order, starts, counts, total, page, paused: timeBase(rotation).pausedSlot !== null };
}
