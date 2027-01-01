// THEME10 HIGHLIGHT SCHEDULE timer — the countdown + the text under it, and the
// PARTICIPATING TEAMS switch (standings ⇄ one-by-one team showcase) and the
// HIGHLIGHT MVP / STATS switch for the played match cards (was on DisplayHud)
// ("STARTS IN", "BREAK", "HIGHLIGHTS", …) that the operator sets with the
// controller below the 1080 frame.
//
// Kept like the schedule W×H boxes (scheduleBox.tsx): localStorage +
// BroadcastChannel, so every tab / window of ONE browser follows the same
// timer. No server and no relay traffic. Operate it where the overlay runs
// (OBS: Browser Source → Interact), or in the same browser as the overlay.
//
// The state stores an end time, not a running number, so a reload keeps the
// countdown exact.
import { useEffect, useState } from 'react';

export interface ScheduleTimer {
  /** The text box under the time. */
  label: string;
  /** Running: when it reaches 0 (ms since epoch). */
  endAt: number | null;
  /** Paused: ms left. */
  pausedLeft: number | null;
  /** PARTICIPATING TEAMS: the standings give way to a one-by-one team showcase. */
  showcase: boolean;
  /** Seconds each team stays in the showcase. */
  showcaseSec: number;
  /** HIGHLIGHT: what a played match card shows — the match MVP or the WWCD team (STATS). */
  highlight: 'mvp' | 'stats';
  /** Newest write wins across windows. */
  stamp: number;
}

const KEY = 'theme10.scheduleTimer';
const CHANNEL = 'theme10-schedule-timer';
export const LABEL_PRESETS = ['STARTS IN', 'NEXT MATCH', 'BREAK', 'HIGHLIGHTS'];
export const DEFAULT_SHOWCASE_SEC = 6;
export const DEFAULT_TIMER: ScheduleTimer = { label: 'STARTS IN', endAt: null, pausedLeft: null, showcase: false, showcaseSec: DEFAULT_SHOWCASE_SEC, highlight: 'mvp', stamp: 0 };

const parse = (raw: unknown): ScheduleTimer | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<ScheduleTimer>;
  const n = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : null);
  return {
    label: typeof r.label === 'string' ? r.label.slice(0, 40) : DEFAULT_TIMER.label,
    endAt: n(r.endAt),
    pausedLeft: n(r.pausedLeft),
    showcase: r.showcase === true,
    highlight: r.highlight === 'stats' ? 'stats' : 'mvp',
    showcaseSec: Math.min(60, Math.max(2, n(r.showcaseSec) ?? DEFAULT_SHOWCASE_SEC)),
    stamp: n(r.stamp) ?? 0,
  };
};

const readStored = (): ScheduleTimer => {
  try {
    return parse(JSON.parse(window.localStorage.getItem(KEY) || 'null')) ?? DEFAULT_TIMER;
  } catch {
    return DEFAULT_TIMER;
  }
};

let current: ScheduleTimer | null = null;
const listeners = new Set<(t: ScheduleTimer) => void>();
let channel: BroadcastChannel | null = null;

const accept = (t: ScheduleTimer) => {
  if (current && t.stamp < current.stamp) return;
  current = t;
  listeners.forEach((l) => l(t));
};

const getChannel = () => {
  if (channel || typeof BroadcastChannel === 'undefined') return channel;
  channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (e) => { const t = parse(e.data); if (t) accept(t); };
  return channel;
};

export const getScheduleTimer = (): ScheduleTimer => {
  if (!current) current = typeof window === 'undefined' ? DEFAULT_TIMER : readStored();
  return current;
};

/** Merge a change into the timer and tell every window. */
export const updateScheduleTimer = (patch: Partial<Omit<ScheduleTimer, 'stamp'>>) => {
  const next: ScheduleTimer = { ...getScheduleTimer(), ...patch, stamp: Math.max(Date.now(), getScheduleTimer().stamp + 1) };
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* locked-down source */ }
  getChannel()?.postMessage(next);
  accept(next);
};

/** With no manual timer the countdown loops 5:00 → 0:00 → 5:00 … forever, until the
 * operator STARTs their own (RESET goes back to the loop). Aligned to the wall
 * clock, so every window / browser shows the same number, and costs nothing. */
export const AUTO_LOOP_MS = 5 * 60_000;
export const autoLoopLeft = (now = Date.now()) => AUTO_LOOP_MS - (((now % AUTO_LOOP_MS) + AUTO_LOOP_MS) % AUTO_LOOP_MS);

/** What the overlay shows: the manual timer, else the 5-minute loop. */
export const shownLeft = (t: ScheduleTimer, now = Date.now()): number => timerLeft(t, now) ?? autoLoopLeft(now);

/** ms left now (null = no timer set). */
export const timerLeft = (t: ScheduleTimer, now = Date.now()): number | null => {
  if (t.pausedLeft != null) return Math.max(0, t.pausedLeft);
  if (t.endAt != null) return Math.max(0, t.endAt - now);
  return null;
};

export const timerActions = {
  start(ms: number) { updateScheduleTimer({ endAt: Date.now() + Math.max(0, ms), pausedLeft: null }); },
  pause() {
    const t = getScheduleTimer();
    if (t.endAt != null) updateScheduleTimer({ endAt: null, pausedLeft: Math.max(0, t.endAt - Date.now()) });
  },
  resume() {
    const t = getScheduleTimer();
    if (t.pausedLeft != null) updateScheduleTimer({ endAt: Date.now() + t.pausedLeft, pausedLeft: null });
  },
  add(ms: number) {
    const t = getScheduleTimer();
    if (t.pausedLeft != null) updateScheduleTimer({ pausedLeft: Math.max(0, t.pausedLeft + ms) });
    else if (t.endAt != null) updateScheduleTimer({ endAt: Math.max(Date.now(), t.endAt) + ms });
    // on the auto loop: take over from the number on screen and keep it running
    else { const now = Date.now(); updateScheduleTimer({ endAt: now + Math.max(0, autoLoopLeft(now) + ms), pausedLeft: null }); }
  },
  clear() { updateScheduleTimer({ endAt: null, pausedLeft: null }); },
  label(label: string) { updateScheduleTimer({ label: label.slice(0, 40) }); },
  showcase(on: boolean) { updateScheduleTimer({ showcase: on }); },
  highlight(mode: 'mvp' | 'stats') { updateScheduleTimer({ highlight: mode }); },
  showcaseSec(sec: number) { updateScheduleTimer({ showcaseSec: Math.min(60, Math.max(2, Math.round(sec) || DEFAULT_SHOWCASE_SEC)) }); },
};

/** The timer, re-rendered on every change; with `tick`, 4× a second too (only the small tile that shows it ticks). */
export function useScheduleTimer(tick = false): { timer: ScheduleTimer; now: number } {
  const [timer, setTimer] = useState<ScheduleTimer>(getScheduleTimer);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    getChannel();
    listeners.add(setTimer);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY) return;
      try { const t = parse(JSON.parse(e.newValue || 'null')); if (t) accept(t); } catch { /* ignore */ }
    };
    window.addEventListener('storage', onStorage);
    return () => { listeners.delete(setTimer); window.removeEventListener('storage', onStorage); };
  }, []);
  useEffect(() => {
    if (!tick) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [tick]);
  return { timer, now };
}

/** "01:17" / "1:05:00". */
export const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const p = (v: number) => String(v).padStart(2, '0');
  return h > 0 ? `${h}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`;
};
