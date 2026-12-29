// Panel registry (contract, frozen W0 — owner JARVIS).
//
// FRIDAY, ULTRON and MARK never edit shell files: they register panels here and the
// shell's docks (W1) render whatever is registered for their dock, the current step
// and the current Simple/Pro mode.
//
//   registerPanel({ id: 'data.connect', dock: 'right', step: 'data', mode: 'simple',
//                   title: 'Connect', order: 10, render: () => <ConnectCard /> });
//
// `mode: 'simple'` = shown in Simple AND Pro; `mode: 'pro'` = Pro only.
// A panel reads what it needs from DesignerContext (useDesigner / useDesignerActions);
// render() takes no arguments on purpose, so a dock never has to thread props through.
// Registering the same id again replaces the earlier entry (hot reload, tests).

import type React from 'react';
import { useMemo, useSyncExternalStore } from 'react';
import type { UiMode } from './uiMode.ts';

export type DockId = 'left' | 'right' | 'bottom';
export type DesignerStep = 'template' | 'design' | 'data' | 'motion' | 'publish';
export type PanelMode = 'simple' | 'pro';

export const DESIGNER_STEPS: readonly DesignerStep[] = ['template', 'design', 'data', 'motion', 'publish'];

/** The right dock's tabs (the context dock). */
export type PanelTab = 'style' | 'data' | 'motion';

/** What is selected, as a card's appliesTo() sees it. */
export interface SelectionInfo {
  kind: 'none' | 'single' | 'multi';
  /** Element types in the selection (LayoutElement['type'] values). */
  types: ReadonlySet<string>;
}

export interface PanelSlot {
  /** Unique, dotted by area: 'style.text', 'data.connect', 'motion.rules', 'test.bar'. */
  id: string;
  dock: DockId;
  /** The step it belongs to; 'all' = shown on every step (e.g. the Test bar). */
  step: DesignerStep | 'all';
  /** 'simple' = visible in both modes; 'pro' = Pro only. */
  mode: PanelMode;
  title: string;
  /** Lower first; ties keep registration order. Default 100. */
  order?: number;
  /** Right dock only: which tab it sits in. */
  tab?: PanelTab;
  /** 'main' cards show; 'more' cards sit under "More ▸". Default 'main'. */
  group?: 'main' | 'more';
  /** Shown only when this returns true for the selection (default: always). */
  appliesTo?(sel: SelectionInfo): boolean;
  /** ⓘ help topic id (helpContent.ts). */
  help?: string;
  /** A folding card starts open. Default: true for 'main', false for 'more'. */
  defaultOpen?: boolean;
  /** The layer uses this card's feature (drives Simple's "this layer also has…" notice). */
  usedBy?(el: unknown): boolean;
  render(): React.ReactNode;
}

export interface PanelFilter {
  dock?: DockId;
  /** A step also matches panels registered with step 'all'. */
  step?: DesignerStep;
  tab?: PanelTab;
  group?: 'main' | 'more';
  /** Leave out to get every mode. */
  uiMode?: UiMode;
  selection?: SelectionInfo;
}

const registry = new Map<string, { slot: PanelSlot; seq: number }>();
const listeners = new Set<() => void>();
let seq = 0;
let version = 0;

function emit() { version++; listeners.forEach((l) => l()); }

/** Add (or replace) a panel. Returns a function that removes it again. */
export function registerPanel(slot: PanelSlot): () => void {
  const prev = registry.get(slot.id);
  const entry = { slot, seq: prev ? prev.seq : ++seq };
  registry.set(slot.id, entry);
  emit();
  return () => {
    if (registry.get(slot.id) === entry) { registry.delete(slot.id); emit(); }
  };
}

export function panelVisibleIn(slot: Pick<PanelSlot, 'mode'>, uiMode: UiMode): boolean {
  return slot.mode === 'simple' || uiMode === 'pro';
}

export function getPanels(filter: PanelFilter = {}): PanelSlot[] {
  return Array.from(registry.values())
    .filter(({ slot }) => (!filter.dock || slot.dock === filter.dock)
      && (!filter.step || slot.step === filter.step || slot.step === 'all')
      && (!filter.tab || slot.tab === filter.tab)
      && (!filter.group || (slot.group || 'main') === filter.group)
      && (!filter.uiMode || panelVisibleIn(slot, filter.uiMode))
      && (!filter.selection || !slot.appliesTo || slot.appliesTo(filter.selection)))
    .sort((a, b) => (a.slot.order ?? 100) - (b.slot.order ?? 100) || a.seq - b.seq)
    .map(({ slot }) => slot);
}

export function getPanel(id: string): PanelSlot | undefined {
  return registry.get(id)?.slot;
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}
const getVersion = () => version;

/** The registered panels matching `filter`, re-read whenever the registry changes. */
export function usePanels(filter: PanelFilter = {}): PanelSlot[] {
  const v = useSyncExternalStore(subscribe, getVersion, getVersion);
  const { dock, step, tab, group, uiMode, selection } = filter;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => getPanels({ dock, step, tab, group, uiMode, selection }), [v, dock, step, tab, group, uiMode, selection]);
}

/** Tests only. */
export function __clearPanelsForTests(): void {
  registry.clear();
  emit();
}
