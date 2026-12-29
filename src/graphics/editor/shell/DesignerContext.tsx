// DesignerContext (contract, frozen W0 — owner JARVIS; changes only through JARVIS).
//
// What every Designer panel can read without props being threaded through the shell:
//
//   const doc  = useDocSelector((d) => d);                    // re-renders only when the doc changes
//   const el   = useElement(id);                              // O(1) per tick (index per doc.elements)
//   const sel  = useDesignerSelection();
//   const kills = useEngineSelector((e) => e.state?.derived?.teams?.[0]?.kills, { throttleMs: 250 });
//   const { exec, select, openTab, getScope } = useDesignerActions();   // stable for the editor's lifetime
//
// The snapshot lives in a tiny external store (the same useSyncExternalStore pattern as
// LayersPanel's selection store), not in a React context value: the context values never
// change, so a live-engine tick that replaces `engineState` re-renders only components whose
// selector reads engine data — never a panel that only reads `doc`.
//
// Rules:
// - every document edit still goes through `exec(Command)` (store.ts / ops.ts), so undo/redo is untouched;
// - never mutate the snapshot; keep selectors cheap (they run on every snapshot change, i.e. every tick);
// - selectors that build new objects/arrays pass `shallowEqual` (or their own isEqual).

import React, { createContext, useContext, useMemo, useRef, useSyncExternalStore } from 'react';
import type { LayoutDocument, LayoutElement } from '../../schema/layoutTypes.ts';
import type { LayoutDefaults } from '../../api.ts';
import type { BindingScope, FeedState } from '../../bindings/index.ts';
import type { EngineEvent, EngineState, OverlayEngine } from '../../../overlayClient/engineTypes.ts';
import type { Command, EditorAction } from '../store.ts';
import type { SimulationControls } from '../simulation.ts';
import type { AssetLibraryApi } from '../useAssets.ts';
import type { FontLibrary } from '../FontPicker.tsx';
import type { CssImportTab } from '../CssImportDialog.tsx';
import type { UiMode } from './uiMode.ts';
import type { PreviewMode } from './PreviewOverlay.tsx';
import type { DesignerStep } from './slots.ts';

export interface DesignerSnapshot {
  doc: LayoutDocument;
  /** Selected layer ids, in selection order (same array while the selection is unchanged). */
  selection: string[];
  /** Binding scope for the single selected layer (the whole-layout scope when 0 or 2+ are selected). */
  scope: BindingScope;
  /** The engine feeding the canvas (live or simulation), and its latest data. Changes every tick. */
  engine: OverlayEngine | null;
  engineState: EngineState | null;
  lastEvents: Partial<Record<string, EngineEvent>>;
  feed: FeedState;
  /** Simulation controls while the canvas is on sample data, else null. */
  sim: SimulationControls | null;
  /** 'live' | 'sim': which engine feeds the canvas. */
  mode: PreviewMode;
  /** Production lock, account lock or still loading: nothing may be edited. */
  readOnly: boolean;
  assets: AssetLibraryApi;
  assetBase: string | undefined;
  fontLibrary: FontLibrary;
  uiMode: UiMode;
  // ── data source (live preview) ──
  /** The layout's saved tournament / round / match mode; null until the layout has loaded. */
  defaults: LayoutDefaults | null;
  /** A tournament and round are chosen, so LIVE can show something. */
  liveReady: boolean;
  /** LIVE socket up with no error reported. */
  connected: boolean;
  phase: string | undefined;
  staleForMs: number | undefined;
  /** Preview-only pinned match; null = follow the operator's selection (what OBS does). */
  previewMatchId: string | null;
  // ── canvas UI ──
  /** Corner-pin handles on (Inspector ▸ Transform). */
  distort: boolean;
  /** The Document panel's "Custom theme" section node (ThemeSection), or null. */
  documentExtra: React.ReactNode;
  // ── W1 additions (new shell) ──
  /** `ss.designer.newShell` is on. */
  newShell: boolean;
  /** The StepRail's current step (new shell; 'design' in the classic shell). */
  activeStep: DesignerStep;
  /** The right dock's tab (new shell). */
  contextTab: DesignerTab;
}

export type DesignerTab = 'style' | 'data' | 'motion';

export interface DesignerActions {
  /** Raw reducer dispatch (undo / redo / endGesture / select). Prefer exec for edits. */
  dispatch: React.Dispatch<EditorAction>;
  /** Run one undoable Command; ignored while read-only. */
  exec(cmd: Command | null): void;
  select(ids: string[]): void;
  /** Read at call time (no subscription): the latest snapshot / document / scope. */
  getSnapshot(): DesignerSnapshot;
  getDoc(): LayoutDocument;
  /** Scope for one layer (null = whole layout), from the latest engine data. */
  getScope(id: string | null): BindingScope;
  // data source — these are the editor's existing setters, so the request flow is unchanged
  setMode(mode: PreviewMode): void;
  setDefaults(patch: Partial<LayoutDefaults>): void;
  setPreviewMatchId(id: string | null): void;
  // shell navigation
  /** Bring a tab forward. W0 (old shell): style → Inspector, data → left Data tab, motion → Animate dock. */
  openTab(tab: DesignerTab, focus?: string): void;
  /** Open the Motion dock on its rules view / on the keyframes of one clip. */
  openMotion(): void;
  openKeyframes(clipId: string): void;
  openCssImport(tab?: CssImportTab): void;
  // layer helpers
  /** Start repositioning the picture in a frame; false when that layer can't. */
  adjustImage(id: string | null | undefined): boolean;
  setDistort(on: boolean): void;
  /** Rename the layout (the record, not a layer). */
  renameLayout(name: string): void;
  /** The amber one-line notice under the top bar (null clears it). */
  setBanner(text: string | null): void;
  // ── W1 additions ──
  /** MARK's MotionStore, created once per editor from the factory given to shell/hooks.ts; null until provided. */
  getMotionStore<T = unknown>(): T | null;
  /** The new shell is on (`ss.designer.newShell`). Read at call time. */
  isNewShell(): boolean;
}

export interface DesignerStore {
  get(): DesignerSnapshot;
  /** Replace the snapshot; listeners hear about it only if it is a new object. */
  set(next: DesignerSnapshot): void;
  subscribe(listener: () => void): () => void;
}

export function createDesignerStore(initial: DesignerSnapshot): DesignerStore {
  let snap = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => snap,
    set(next) {
      if (next === snap) return;
      snap = next;
      listeners.forEach((l) => l());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

const StoreContext = createContext<DesignerStore | null>(null);
const ActionsContext = createContext<DesignerActions | null>(null);

/** Mounted once by DesignerEditor. `store` and `actions` must be stable (created once). */
export function DesignerProvider({ store, actions, children }: { store: DesignerStore; actions: DesignerActions; children?: React.ReactNode }) {
  return (
    <StoreContext.Provider value={store}>
      <ActionsContext.Provider value={actions}>{children}</ActionsContext.Provider>
    </StoreContext.Provider>
  );
}

export function useDesignerStore(): DesignerStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useDesigner* must be used inside <DesignerProvider> (the Designer editor)');
  return store;
}

export function useDesignerActions(): DesignerActions {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error('useDesignerActions must be used inside <DesignerProvider> (the Designer editor)');
  return actions;
}

/** Like useDesignerActions, but null outside the Designer instead of throwing (additive; for hooks that also run in tests). */
export function useOptionalDesignerActions(): DesignerActions | null {
  return useContext(ActionsContext);
}

export interface SelectorOptions<T> {
  isEqual?(a: T, b: T): boolean;
  /** Re-render at most once per this many ms (trailing edge: the last value always lands). */
  throttleMs?: number;
}

/**
 * Subscribe to one slice of the Designer. The component re-renders only when
 * `isEqual(previousSlice, nextSlice)` is false (default Object.is).
 * The second argument is an isEqual function or { isEqual, throttleMs }.
 */
export function useDesigner<T>(selector: (s: DesignerSnapshot) => T, opts?: ((a: T, b: T) => boolean) | SelectorOptions<T>): T {
  const store = useDesignerStore();
  const o: SelectorOptions<T> = typeof opts === 'function' ? { isEqual: opts } : opts || {};
  const isEqual = o.isEqual || Object.is;
  const throttleMs = o.throttleMs || 0;
  const cache = useRef<{ snap: DesignerSnapshot; selector: (s: DesignerSnapshot) => T; value: T } | null>(null);
  const subscribe = useMemo(() => (throttleMs > 0 ? throttled(store.subscribe, throttleMs) : store.subscribe), [store, throttleMs]);
  const getSnapshot = () => {
    const snap = store.get();
    const c = cache.current;
    if (c && c.snap === snap && c.selector === selector) return c.value;
    const value = selector(snap);
    const keep = c && isEqual(c.value, value) ? c.value : value;
    cache.current = { snap, selector, value: keep };
    return keep;
  };
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** A subscribe whose listener is called at most once per `ms` (leading call, then trailing). */
function throttled(subscribe: DesignerStore['subscribe'], ms: number): DesignerStore['subscribe'] {
  return (listener) => {
    let last = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsub = subscribe(() => {
      const now = Date.now();
      if (now - last >= ms) { last = now; listener(); return; }
      if (!timer) timer = setTimeout(() => { timer = null; last = Date.now(); listener(); }, ms - (now - last));
    });
    return () => { if (timer) clearTimeout(timer); unsub(); };
  };
}

/** Equal when both are arrays / plain objects with the same entries (one level deep, Object.is). */
export function shallowEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && Object.is((a as any)[k], (b as any)[k]));
}

// ── ready-made slices ───────────────────────────────────────────────────────

/** A slice of the document only (never re-renders on engine ticks). */
export function useDocSelector<T>(selector: (doc: LayoutDocument) => T, opts?: ((a: T, b: T) => boolean) | SelectorOptions<T>): T {
  return useDesigner((s) => selector(s.doc), opts);
}

export interface EngineSlice {
  state: EngineState | null;
  lastEvents: Partial<Record<string, EngineEvent>>;
  feed: FeedState;
  mode: PreviewMode;
}
const engineSliceCache = new WeakMap<DesignerSnapshot, EngineSlice>();
function engineSliceOf(s: DesignerSnapshot): EngineSlice {
  let e = engineSliceCache.get(s);
  if (!e) { e = { state: s.engineState, lastEvents: s.lastEvents, feed: s.feed, mode: s.mode }; engineSliceCache.set(s, e); }
  return e;
}
/** A slice of the live/sim data. Changes every tick: reduce it to what you show, and throttle previews. */
export function useEngineSelector<T>(selector: (e: EngineSlice) => T, opts?: ((a: T, b: T) => boolean) | SelectorOptions<T>): T {
  return useDesigner((s) => selector(engineSliceOf(s)), opts);
}

// id → element, built once per `doc.elements` identity (one tree walk per edit, O(1) per tick).
const elementIndex = new WeakMap<LayoutElement[], Map<string, LayoutElement>>();
export function elementById(doc: LayoutDocument, id: string | null | undefined): LayoutElement | null {
  if (!id) return null;
  let idx = elementIndex.get(doc.elements);
  if (!idx) {
    idx = new Map();
    const walk = (list: LayoutElement[]) => { for (const el of list) { idx!.set(el.id, el); if (el.children) walk(el.children); } };
    walk(doc.elements);
    elementIndex.set(doc.elements, idx);
  }
  return idx.get(id) ?? null;
}
/** One layer (null when it does not exist). Re-renders only when that layer object changes. */
export function useElement(id: string | null | undefined): LayoutElement | null {
  return useDesigner((s) => elementById(s.doc, id));
}
export const useDesignerElement = useElement;

export const useDesignerDoc = () => useDesigner((s) => s.doc);
export const useDesignerSelection = () => useDesigner((s) => s.selection);
export const useDesignerReadOnly = () => useDesigner((s) => s.readOnly);
export const useDesignerUiMode = () => useDesigner((s) => s.uiMode);
/** Changes on every engine tick: use only where live values are shown. */
export const useDesignerEngineState = () => useDesigner((s) => s.engineState);
export function useIsSelected(id: string): boolean {
  return useDesigner((s) => s.selection.includes(id));
}

export interface DataSource {
  mode: PreviewMode;
  setMode(mode: PreviewMode): void;
  defaults: LayoutDefaults | null;
  setDefaults(patch: Partial<LayoutDefaults>): void;
  previewMatchId: string | null;
  setPreviewMatchId(id: string | null): void;
  phase: string | undefined;
  liveReady: boolean;
  connected: boolean;
  staleForMs: number | undefined;
}
/** Sample/Live and the live source, with the editor's own setters. */
export function useDataSource(): DataSource {
  const a = useDesignerActions();
  const s = useDesigner((x) => ({ mode: x.mode, defaults: x.defaults, previewMatchId: x.previewMatchId, phase: x.phase, liveReady: x.liveReady, connected: x.connected, staleForMs: x.staleForMs }), shallowEqual);
  return { ...s, setMode: a.setMode, setDefaults: a.setDefaults, setPreviewMatchId: a.setPreviewMatchId };
}
