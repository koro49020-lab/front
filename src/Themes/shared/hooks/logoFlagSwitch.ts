// Team logo <-> team flag switcher, shared by every theme (TeamLogo /
// TeamLogoSvg) and the Designer's teamLogo element.
//
// One global clock: the phase is derived from wall time (Date.now() / the SWITCH FLAGS seconds, default 5 s),
// so every switcher on screen — and in every OBS browser source — flips at
// the same moment. A team with no real flag never subscribes and just shows
// its logo, exactly as before.
//
// The swap plays on the ONE existing element (effect out, swap src, effect
// in) using the Web Animations API, with the SWITCH FLAGS EFFECT picked on
// DisplayHud (Themes/shared/logoEffects.ts, the same list as the tournament
// logo GIF; default fade). Nothing is added to the DOM, so the caller's
// layout, classes and opacity (e.g. `opacity-40` watermarks) are untouched —
// the effect scales from the element's own computed opacity and keeps its
// computed transform in front. An SVG <image> gets transform-box: fill-box
// for the length of the swap only, so it turns around its own centre.

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { cdnImg, directFromRelay, type CdnVariant } from '../cdnImage';
import { DEFAULT_LOGO_EFFECT, logoEffectOf, toKeyframes, type LogoEffect } from '../logoEffects';

/** Default time the logo and the flag each stay (SWITCH FLAGS seconds on DisplayHud). */
export const LOGO_FLAG_DEFAULT_SECONDS = 5;
export const LOGO_FLAG_PERIOD_MS = LOGO_FLAG_DEFAULT_SECONDS * 1000;
/** Each half of the swap (effect out, effect in). */
const FADE_MS = 350;

type Animatable = Element & { animate?: Element['animate']; style?: CSSStyleDeclaration };

/**
 * SVG <image>: transforms turn around the view box's corner unless the box is
 * the element's own, so set it for the length of the swap. Returns the undo.
 */
function svgOwnBox(el: Animatable): () => void {
  if (typeof SVGElement === 'undefined' || !(el instanceof SVGElement) || !el.style) return () => {};
  const style = el.style;
  const before = style.getPropertyValue('transform-box');
  style.setProperty('transform-box', 'fill-box');
  return () => { if (before) style.setProperty('transform-box', before); else style.removeProperty('transform-box'); };
}

/** Keyframes for one half, from the element's own opacity and transform. */
function swapKeyframes(el: Element, effect: LogoEffect, role: 'out' | 'in'): Keyframe[] {
  const cs = getComputedStyle(el);
  const baseOpacity = Number(cs.opacity);
  return toKeyframes(effect, role, {
    baseOpacity: Number.isFinite(baseOpacity) ? baseOpacity : 1,
    baseTransform: cs.transform || 'none',
  });
}

/** 1-60 whole seconds; anything else = the default. */
export const logoFlagSeconds = (v: unknown): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 && n <= 60 ? n : LOGO_FLAG_DEFAULT_SECONDS;
};

// --- global clock ----------------------------------------------------------
// The period is the account's SWITCH FLAGS seconds (applyLogoFlagSetting).
let periodMs = LOGO_FLAG_PERIOD_MS;
const phaseNow = () => Math.floor(Date.now() / periodMs) % 2 === 1; // true = flag
let phase = phaseNow();
const subscribers = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

function tick() {
  phase = phaseNow();
  subscribers.forEach((fn) => fn());
  schedule();
}
function schedule() {
  // Re-align to the next wall-clock boundary each time so timers never drift apart.
  timer = setTimeout(tick, periodMs - (Date.now() % periodMs) + 5);
}
function subscribe(cb: () => void) {
  subscribers.add(cb);
  if (subscribers.size === 1) { phase = phaseNow(); schedule(); }
  return () => {
    subscribers.delete(cb);
    if (!subscribers.size && timer !== undefined) { clearTimeout(timer); timer = undefined; }
  };
}
const subscribeNone = () => () => {};
const getPhase = () => phase;
const getOff = () => false;

/** New seconds: re-align the running clock at once. */
function setPeriod(seconds: number) {
  const next = logoFlagSeconds(seconds) * 1000;
  if (next === periodMs) return;
  periodMs = next;
  if (timer !== undefined) { clearTimeout(timer); timer = undefined; }
  if (subscribers.size) tick();
}

// --- SWITCH FLAGS (DisplayHud) ---------------------------------------------
// The account-wide 3-way mode for all of the above: LOGO + FLAG (alternate on
// the timer), FLAGS (flag only) or LOGO (logo only). overlaySync.ts feeds it from the overlay-sync answer and from the
// `publicDataInvalidated` push with reason 'logoFlag' (overlaySync.controller.js
// setLogoFlag); the newest `stamp` wins. Kept in localStorage so an OBS reload
// paints right on its first frame. On until told otherwise.
const SWITCH_KEY = 'logoFlagSwitch:v1';
/** SWITCH FLAGS 3-way: logo <-> flag on the timer, flag only, or logo only. */
export type LogoFlagMode = 'switch' | 'flag' | 'logo';
/** `mode` if valid; older answers without it: on:false = 'logo', else 'switch'. */
export const logoFlagModeOf = (v: { mode?: unknown; on?: unknown } | null | undefined): LogoFlagMode =>
  v?.mode === 'switch' || v?.mode === 'flag' || v?.mode === 'logo' ? v.mode : v?.on === false ? 'logo' : 'switch';
let switchMode: LogoFlagMode = 'switch';
let switchStamp = -1;
// Two more DisplayHud switches ride the same stored setting and push
// (overlaySync.controller.js logoFlagShape): #1 STATS on LiveStats, and
// HIGHLIGHT (MVP / STATS) on HighlightSchedule's played match cards.
export type HighlightMode = 'mvp' | 'stats';
let topStatsOn = false;
let highlightMode: HighlightMode = 'mvp';
// DEFAULT BACKGROUND: a theme's own full-screen background behind its
// post-match / pre-match screens (ThemeDefaultBackground). On unless switched off.
let defaultBgOn = true;
// SWITCH FLAGS EFFECT: how the logo and the flag change into each other.
let switchEffect: LogoEffect = DEFAULT_LOGO_EFFECT;
const switchSubscribers = new Set<() => void>();

try {
  const stored = JSON.parse(localStorage.getItem(SWITCH_KEY) || 'null');
  if (stored && typeof stored.on === 'boolean') {
    switchMode = logoFlagModeOf(stored);
    switchStamp = Number(stored.stamp) || 0;
    periodMs = logoFlagSeconds(stored.seconds) * 1000;
    topStatsOn = stored.topStats === true;
    highlightMode = stored.highlight === 'stats' ? 'stats' : 'mvp';
    switchEffect = logoEffectOf(stored.effect);
    defaultBgOn = stored.defaultBg !== false;
  }
} catch { /* storage unavailable */ }

/** Applies an `{ on, mode, seconds, effect, topStats, highlight, defaultBg, stamp }` answer or push; older than what is held is ignored. */
export function applyLogoFlagSetting(raw: unknown): void {
  const v = raw as { on?: unknown; mode?: unknown; seconds?: unknown; stamp?: unknown; topStats?: unknown; highlight?: unknown; effect?: unknown; defaultBg?: unknown } | null;
  if (!v || typeof v.on !== 'boolean') return;
  const nextMode = logoFlagModeOf(v);
  const stamp = Number(v.stamp) || 0;
  if (stamp < switchStamp) return;
  switchStamp = stamp;
  const seconds = logoFlagSeconds(v.seconds);
  const nextTop = v.topStats === true;
  const nextHl: HighlightMode = v.highlight === 'stats' ? 'stats' : 'mvp';
  const nextEffect = logoEffectOf(v.effect);
  const nextBg = v.defaultBg !== false;
  try {
    localStorage.setItem(SWITCH_KEY, JSON.stringify({ on: nextMode !== 'logo', mode: nextMode, seconds, effect: nextEffect, stamp, topStats: nextTop, highlight: nextHl, defaultBg: nextBg }));
  } catch { /* storage unavailable */ }
  setPeriod(seconds);
  if (nextMode === switchMode && nextTop === topStatsOn && nextHl === highlightMode && nextEffect === switchEffect && nextBg === defaultBgOn) return;
  switchMode = nextMode;
  switchEffect = nextEffect;
  topStatsOn = nextTop;
  highlightMode = nextHl;
  defaultBgOn = nextBg;
  switchSubscribers.forEach((fn) => fn());
}

function subscribeSwitch(cb: () => void) {
  switchSubscribers.add(cb);
  return () => { switchSubscribers.delete(cb); };
}
const getMode = () => switchMode;
const getModeServer = (): LogoFlagMode => 'switch';
const getTopStats = () => topStatsOn;
const getTopStatsServer = () => false;
const getHighlight = () => highlightMode;
const getHighlightServer = (): HighlightMode => 'mvp';
const getDefaultBg = () => defaultBgOn;
const getDefaultBgServer = () => true;
const getEffect = () => switchEffect;
const getEffectServer = (): LogoEffect => DEFAULT_LOGO_EFFECT;

/** DisplayHud SWITCH FLAGS EFFECT: how a logo and its flag change into each other. */
export function useLogoFlagEffect(): LogoEffect {
  return useSyncExternalStore(subscribeSwitch, getEffect, getEffectServer);
}

/** DisplayHud DEFAULT BACKGROUND: the theme's own full-screen background shows while on (default on). */
export function useDefaultBgOn(): boolean {
  return useSyncExternalStore(subscribeSwitch, getDefaultBg, getDefaultBgServer);
}

/** DisplayHud #1 STATS: LiveStats shows the leading team's stats while on. */
export function useTopStatsOn(): boolean {
  return useSyncExternalStore(subscribeSwitch, getTopStats, getTopStatsServer);
}

/** DisplayHud HIGHLIGHT: played HighlightSchedule cards show the match MVP or the WWCD team's stats. */
export function useHighlightMode(): HighlightMode {
  return useSyncExternalStore(subscribeSwitch, getHighlight, getHighlightServer);
}

/** The SWITCH FLAGS mode: 'switch' (logo ↔ flag on the timer), 'flag' (flag only), 'logo' (logo only). */
export function useLogoFlagMode(): LogoFlagMode {
  return useSyncExternalStore(subscribeSwitch, getMode, getModeServer);
}

/** Whether SWITCH FLAGS shows flags at all (switch or flag only). */
export function useLogoFlagSwitchEnabled(): boolean {
  return useLogoFlagMode() !== 'logo';
}

const getOn = () => true;
/**
 * true while the flag should show: always in 'flag' mode, the global clock's
 * "show flag" half in 'switch' mode, never in 'logo' mode or when disabled.
 */
export function useLogoFlagPhase(enabled = true): boolean {
  const mode = useLogoFlagMode();
  const clock = enabled && mode === 'switch';
  const always = enabled && mode === 'flag';
  return useSyncExternalStore(clock ? subscribe : subscribeNone, clock ? getPhase : always ? getOn : getOff, getOff);
}

// --- flag filtering --------------------------------------------------------
/** The flag to alternate with, or '' — the built-in default flag placeholder counts as none. */
export function realFlag(flag: unknown): string {
  const v = typeof flag === 'string' ? flag.trim() : '';
  return v && !/(^|\/)def_flag\.\w+$/.test(v) ? v : '';
}

// --- per-element switcher --------------------------------------------------
export interface LogoFlagSwitch<T extends Element> {
  /** Attach to the rendered <img>/<image>. */
  ref: React.RefObject<T | null>;
  /** The flag URL while the flag is showing, else null (show the logo). */
  flagSrc: string | null;
  /** Call from the element's onError while flagSrc is showing (with the element's current src): stops switching for that flag. */
  dropFlag: (current?: string | null) => void;
}

/**
 * `variant`: render (and preload) the flag as that sized CDN variant, through
 * the local relay on overlay routes (Themes/shared/cdnImage.ts); a relay
 * failure retries the direct variant before the flag is dropped. Omitted =
 * the flag URL exactly as given (Designer renderer).
 */
export function useLogoFlagSwitch<T extends Element>(flagIn: unknown, variant?: CdnVariant): LogoFlagSwitch<T> {
  const flag = realFlag(flagIn);
  const [brokenFlag, setBrokenFlag] = useState('');
  const [directFlag, setDirectFlag] = useState('');
  const wrapped = variant && flag ? String(cdnImg(flag, variant)) : flag;
  const relayDirect = directFromRelay(wrapped);
  const shown = relayDirect && directFlag === flag ? relayDirect : wrapped;
  const active = !!flag && brokenFlag !== flag;
  const wantFlag = useLogoFlagPhase(active);
  // Start on the current phase, so 'flag' mode paints the flag on the first frame.
  const [showFlag, setShowFlag] = useState(() => active && wantFlag);
  const effect = useLogoFlagEffect();
  const ref = useRef<T | null>(null);
  const fadedOut = useRef<Animation | null>(null);
  const undoBox = useRef<(() => void) | null>(null);

  // Warm the browser cache so the swap mid-fade doesn't show a blank frame.
  useEffect(() => {
    if (!active) return;
    const img = new Image();
    img.src = shown;
  }, [active, shown]);

  // Phase changed: play the effect's "out" half on the current image, then swap.
  useEffect(() => {
    const target = active && wantFlag;
    if (target === showFlag) return;
    const el = ref.current as Animatable | null;
    if (!el || typeof el.animate !== 'function' || effect === 'none') { setShowFlag(target); return; }
    undoBox.current?.();
    undoBox.current = svgOwnBox(el);
    const out = el.animate(swapKeyframes(el, effect, 'out'), { duration: FADE_MS, easing: 'linear', fill: 'forwards' });
    let done = false;
    out.onfinish = () => { done = true; fadedOut.current = out; setShowFlag(target); };
    return () => {
      if (done) return;
      out.cancel();
      undoBox.current?.();
      undoBox.current = null;
    };
  }, [active, wantFlag, showFlag, effect]);

  // Swapped: drop the held "out" pose and play the "in" half on the new image.
  useLayoutEffect(() => {
    const out = fadedOut.current;
    if (!out) return;
    fadedOut.current = null;
    out.cancel();
    const el = ref.current as Animatable | null;
    const undo = () => { if (undoBox.current) { undoBox.current(); undoBox.current = null; } };
    if (!el || typeof el.animate !== 'function') { undo(); return; }
    const anim = el.animate(swapKeyframes(el, effect, 'in'), { duration: FADE_MS, easing: 'linear' });
    anim.onfinish = undo;
    anim.oncancel = undo;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showFlag]);

  useEffect(() => () => { undoBox.current?.(); undoBox.current = null; }, []);

  return {
    ref,
    flagSrc: active && showFlag ? shown : null,
    dropFlag: (current?: string | null) => {
      // Relay copy failed: try the direct CDN variant once before giving up on
      // the flag (unless the page-wide relay listener already did — current === direct).
      if (relayDirect && shown !== relayDirect && current !== relayDirect) setDirectFlag(flag);
      else setBrokenFlag(flag);
    },
  };
}
