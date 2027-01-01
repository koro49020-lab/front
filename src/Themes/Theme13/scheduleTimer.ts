// THEME13 HIGHLIGHT SCHEDULE controller state — the countdown, the text next to
// it ("SHOW STARTS IN", "SHOW ENDS IN", any text), and the right-column switch
// SCHEDULE ⇄ PARTICIPATING TEAMS, all set from the bar below the 1080 frame.
//
// Same model as Theme10/scheduleTimer.ts (its own storage key): localStorage +
// BroadcastChannel, so every tab / window of ONE browser follows it. No server
// and no relay traffic. Operate it where the overlay runs (OBS: Browser Source →
// Interact). The state stores an end time, so a reload keeps the count exact.
import { useEffect, useState } from 'react';

export type ColumnMode = 'schedule' | 'teams';

export interface ScheduleTimer {
  /** The text before the time. */
  label: string;
  /** Running: when it reaches 0 (ms since epoch). */
  endAt: number | null;
  /** Paused: ms left. */
  pausedLeft: number | null;
  /** What the right column shows. */
  column: ColumnMode;
  /** Seconds each page of participating teams stays up. */
  pageSec: number;
  /** Newest write wins across windows. */
  stamp: number;
}

const KEY = 'theme13.scheduleTimer';
const CHANNEL = 'theme13-schedule-timer';
export const LABEL_PRESETS = ['SHOW STARTS IN', 'SHOW ENDS IN', 'STARTING IN', 'ENDING IN'];
export const DEFAULT_PAGE_SEC = 8;
export const DEFAULT_TIMER: ScheduleTimer = { label: 'SHOW STARTS IN', endAt: null, pausedLeft: null, column: 'schedule', pageSec: DEFAULT_PAGE_SEC, stamp: 0 };

const clampSec = (v: number) => Math.min(60, Math.max(2, Math.round(v) || DEFAULT_PAGE_SEC));

const parse = (raw: unknown): ScheduleTimer | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<ScheduleTimer>;
  const n = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : null);
  return {
    label: typeof r.label === 'string' ? r.label.slice(0, 40) : DEFAULT_TIMER.label,
    endAt: n(r.endAt),
    pausedLeft: n(r.pausedLeft),
    column: r.column === 'teams' ? 'teams' : 'schedule',
    pageSec: clampSec(n(r.pageSec) ?? DEFAULT_PAGE_SEC),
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

/** Merge a change into the state and tell every window. */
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

/** ms left now (null = no manual timer). */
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
  column(column: ColumnMode) { updateScheduleTimer({ column }); },
  pageSec(sec: number) { updateScheduleTimer({ pageSec: clampSec(sec) }); },
};

/** The state, re-rendered on every change; with `tick`, 4× a second too (only the pieces that show the time tick). */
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

/** Next occurrence of "19:30" / "7:30 PM" / "7 PM" from now (ms), or null. */
export function parseMatchTime(text: string | undefined, now = new Date()): number | null {
  const m = String(text ?? '').trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ap = m[3]?.toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  const t = new Date(now);
  t.setHours(h, min, 0, 0);
  // a time more than 6 h in the past means tomorrow's slot
  if (t.getTime() < now.getTime() - 6 * 3600_000) t.setDate(t.getDate() + 1);
  return t.getTime();
}
