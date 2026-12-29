// Simulation preferences and the log entry type (owner MARK). Re-exported by
// shell/TestDock.tsx, where DesignerEditor imports them from.

import type { ClipPlayInfo } from '../../renderer/useTimeline.ts';

export type SimLogEntry = ClipPlayInfo & { key: number; at: number };
export const SIM_LOG_MAX = 12;
const SIM_PREF_KEY = 'ss.designer.sim';

/** Per-viewer simulation settings (team count, on-air look); never required to render. */
export function readSimPref(key: 'teams' | 'onAir', fallback: number): number {
  try {
    const v = Number(JSON.parse(localStorage.getItem(SIM_PREF_KEY) || '{}')[key]);
    return Number.isFinite(v) ? v : fallback;
  } catch { return fallback; }
}
export function writeSimPref(key: 'teams' | 'onAir', value: number) {
  try {
    const all = JSON.parse(localStorage.getItem(SIM_PREF_KEY) || '{}');
    localStorage.setItem(SIM_PREF_KEY, JSON.stringify({ ...all, [key]: value }));
  } catch { /* private window: the setting just isn't remembered */ }
}
