// MotionStore (owner MARK): the Designer's motion + test UI state, outside React state.
//
// The shell creates ONE per editor (`createMotionStore()`) and passes it down with
// <MotionProvider store>. Everything here changes often (a clip plays, a toggle,
// the playhead) and is read by few components, so it lives in tiny external
// stores: a clip that plays updates the TestDock log and re-renders nothing else.
//
//   const motion = useMotionStore();
//   const log = useMotionValue(motion.log);        // re-renders on a new log line only
//   motion.log.push(info)                          // = Canvas onClipPlay (stable)
//   motion.previewStore.set({ elementId, clipId, t })  // canvas frame, no React render
//
// Outside a provider (old shell, tests) a shared fallback store is used, so a
// panel never crashes; the shell should always provide its own.

import React, { createContext, useContext, useSyncExternalStore } from 'react';
import { createPreviewStore, type ClipPlayInfo, type PreviewStore } from '../../renderer/useTimeline.ts';
import type { TimelineUiState } from '../TimelinePanel.tsx';
import { SIM_LOG_MAX, readSimPref, writeSimPref, type SimLogEntry } from './simPrefs.ts';
import { useOptionalDesignerActions } from '../shell/DesignerContext.tsx';

export interface ValueStore<T> {
  get(): T;
  set(next: T | ((prev: T) => T)): void;
  subscribe(listener: () => void): () => void;
}

export function createValueStore<T>(initial: T, onSet?: (v: T) => void): ValueStore<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next) {
      const v = typeof next === 'function' ? (next as (p: T) => T)(value) : next;
      if (Object.is(v, value)) return;
      value = v;
      onSet?.(v);
      listeners.forEach((l) => l());
    },
    subscribe(l) { listeners.add(l); return () => { listeners.delete(l); }; },
  };
}

export interface SimLogStore extends ValueStore<SimLogEntry[]> {
  /** Canvas `onClipPlay`: adds one line per moment (a part's bar + label count once). Stable. */
  push(info: ClipPlayInfo): void;
  clear(): void;
}

/** The "What just happened" collector (moved from DesignerEditor; same merge rule). */
export function createSimLogStore(now: () => number = Date.now): SimLogStore {
  const base = createValueStore<SimLogEntry[]>([]);
  let seq = 0;
  const push = (info: ClipPlayInfo) => {
    const at = now();
    const why = info.clipName.split(' → ')[0];
    base.set((prev) => {
      const same = prev.findIndex((p) => at - p.at < 400 && p.row === info.row && p.clipName.split(' → ')[0] === why);
      if (same >= 0) {
        if (info.elementName.length >= prev[same].elementName.length) return prev;
        const next = prev.slice();
        next[same] = { ...next[same], elementName: info.elementName, elementId: info.elementId, clipName: info.clipName };
        return next;
      }
      return [{ ...info, key: ++seq, at }, ...prev].slice(0, SIM_LOG_MAX);
    });
  };
  return { ...base, push, clear: () => base.set([]) };
}

export type MotionDockView = 'animate' | 'keyframes';

export interface MotionStore {
  /** Scrub / preview frames for the canvas (no React render per frame). */
  previewStore: PreviewStore;
  /** SIMULATION "What just happened" log. */
  log: SimLogStore;
  /** SIMULATION on-air look (remembered in `ss.designer.sim`). */
  onAir: ValueStore<boolean>;
  /** Canvas: play animations while designing. */
  playTimelines: ValueStore<boolean>;
  /** Canvas: event popups with sample data while idle. */
  previewEvents: ValueStore<boolean>;
  /** Keyframe timeline: open clip, playhead, record. */
  tlUi: ValueStore<TimelineUiState>;
  /** The timeline is scrubbing (the canvas pauses autoplay meanwhile). */
  tlPreviewing: ValueStore<boolean>;
  /** Old bottom dock only: which view it shows. */
  dockView: ValueStore<MotionDockView>;
}

export function createMotionStore(): MotionStore {
  return {
    previewStore: createPreviewStore(),
    log: createSimLogStore(),
    onAir: createValueStore(readSimPref('onAir', 1) === 1, (v) => writeSimPref('onAir', v ? 1 : 0)),
    playTimelines: createValueStore(true),
    previewEvents: createValueStore(true),
    tlUi: createValueStore<TimelineUiState>({ clipId: null, playhead: 0, recording: false }),
    tlPreviewing: createValueStore(false),
    dockView: createValueStore<MotionDockView>('animate'),
  };
}

/** Re-renders when the store's value changes (Object.is). */
export function useMotionValue<T>(store: ValueStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

const MotionContext = createContext<MotionStore | null>(null);
let fallback: MotionStore | null = null;

export function MotionProvider({ store, children }: { store: MotionStore; children?: React.ReactNode }) {
  return React.createElement(MotionContext.Provider, { value: store }, children);
}

/**
 * The editor's MotionStore: an explicit <MotionProvider>, else the one the editor made
 * from the factory in shell/hooks.ts (actions.getMotionStore), else a shared fallback.
 */
export function useMotionStore(): MotionStore {
  const store = useContext(MotionContext);
  const fromEditor = useOptionalDesignerActions()?.getMotionStore?.<MotionStore>() ?? null;
  if (store) return store;
  if (fromEditor) return fromEditor;
  if (!fallback) fallback = createMotionStore();
  return fallback;
}
