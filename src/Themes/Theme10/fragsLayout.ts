// THEME10 TOP 20 FRAGGERS layout switch — LIST (two columns of ten rows) or
// CARDS (#1–#5 as the Top 5 fraggers cards, #6–#20 as a list under them) or
// TOP 5 (only the five cards, full size, like the Top 5 fraggers page),
// picked with the controller below the 1080 frame.
//
// Kept like the HighlightSchedule timer (scheduleTimer.ts): localStorage +
// BroadcastChannel, so every tab / window of ONE browser follows it. No server
// and no relay traffic. Operate it where the overlay runs (OBS: Browser Source
// → Interact), or in the same browser as the overlay.
import { useEffect, useState } from 'react';

/** list = 20 rows · cards = top 5 cards + #6–#20 list · top5 = only the top 5 cards, full size */
export type FragsLayout = 'list' | 'cards' | 'top5';

const KEY = 'theme10.overallFragsLayout';
const CHANNEL = 'theme10-overall-frags-layout';

const parse = (v: unknown): FragsLayout => (v === 'cards' || v === 'top5' ? v : 'list');

const read = (): FragsLayout => {
  try { return parse(window.localStorage.getItem(KEY)); } catch { return 'list'; }
};

let channel: BroadcastChannel | null = null;
const listeners = new Set<(l: FragsLayout) => void>();
const getChannel = () => {
  if (channel || typeof BroadcastChannel === 'undefined') return channel;
  channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (e) => { const l = parse(e.data); listeners.forEach((f) => f(l)); };
  return channel;
};

export const setFragsLayout = (l: FragsLayout) => {
  try { window.localStorage.setItem(KEY, l); } catch { /* locked-down source */ }
  getChannel()?.postMessage(l);
  listeners.forEach((f) => f(l));
};

export function useFragsLayout(): FragsLayout {
  const [layout, setLayout] = useState<FragsLayout>(() => (typeof window === 'undefined' ? 'list' : read()));
  useEffect(() => {
    getChannel();
    listeners.add(setLayout);
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) setLayout(parse(e.newValue)); };
    window.addEventListener('storage', onStorage);
    return () => { listeners.delete(setLayout); window.removeEventListener('storage', onStorage); };
  }, []);
  return layout;
}
