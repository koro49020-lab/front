// The binding scope one layer sees, read from DesignerContext and throttled, so a
// live preview re-renders at most a few times a second instead of on every engine
// tick (the canvas itself still renders every tick). Same scope scopeForElement
// gives: for the single selected layer it is the editor's own `snapshot.scope`.

import type { BindingScope } from '../../bindings/index.ts';
import { useDesigner, type DesignerSnapshot } from '../shell/DesignerContext.tsx';
import { scopeForElement } from '../scope.ts';

export const PREVIEW_THROTTLE_MS = 250;

const cache = new WeakMap<DesignerSnapshot, Map<string, BindingScope>>();

/** Scope of `id` in this snapshot (memoised per snapshot). */
export function scopeInSnapshot(s: DesignerSnapshot, id: string | null | undefined): BindingScope {
  if (!id) return s.scope && s.selection.length !== 1 ? s.scope : scopeForElement(s.doc, null, s.engineState, s.lastEvents, s.feed);
  if (s.selection.length === 1 && s.selection[0] === id && s.scope) return s.scope;
  let m = cache.get(s);
  if (!m) { m = new Map(); cache.set(s, m); }
  let sc = m.get(id);
  if (!sc) { sc = scopeForElement(s.doc, id, s.engineState, s.lastEvents, s.feed); m.set(id, sc); }
  return sc;
}

export function useElementScope(id: string | null | undefined, throttleMs = PREVIEW_THROTTLE_MS): BindingScope {
  return useDesigner((s) => scopeInSnapshot(s, id), { throttleMs });
}
