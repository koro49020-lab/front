// The new shell's Motion tab (owner MARK): thin context wrappers around the
// existing panels. The panels keep their prop APIs (the old shell and the tests
// use them); these read DesignerContext + the MotionStore instead.
//
// Render budget: an engine tick changes `engineState` / `scope` in the snapshot.
// Nothing here subscribes to them — the selected layer's row kind is a string
// selector and its data is read at click time (actions.getScope) — so a tick
// re-renders none of these.

import React, { memo, useCallback, useRef } from 'react';
import type { LayoutDocument, LayoutElement } from '../../schema/layoutTypes.ts';
import { AnimatePanel, repeaterSourceOf } from '../AnimatePanel.tsx';
import { TimelinePanel, type TimelineUiState } from '../TimelinePanel.tsx';
import { rowKindOf, type RowKind } from '../animationLibrary.ts';
import { editElements } from '../store.ts';
import { ClassicAnimEditor } from '../inspector/ClassicAnim.tsx';
import { Btn } from '../ui.tsx';
import { elementById, useDesigner, useDesignerActions, useElement, type DesignerSnapshot } from '../shell/DesignerContext.tsx';
import { useUiMode } from '../shell/uiMode.ts';
import { useMotionStore, useMotionValue } from './motionStore.ts';

const selectedIdOf = (s: DesignerSnapshot): string | null => (s.selection.length === 1 ? s.selection[0] : null);

// The nearest repeater's source for a layer, cached per doc.elements (one tree walk per edit, O(1) per tick).
const sourceCache = new WeakMap<LayoutElement[], Map<string, string | null>>();
function sourceOf(doc: LayoutDocument, id: string): string | null {
  let m = sourceCache.get(doc.elements);
  if (!m) { m = new Map(); sourceCache.set(doc.elements, m); }
  if (!m.has(id)) m.set(id, repeaterSourceOf(doc, id));
  return m.get(id)!;
}

/** Where the selected layer sits (team row / player row / none): a string, so ticks don't re-render. */
export function selectRowKind(s: DesignerSnapshot): RowKind {
  const id = selectedIdOf(s);
  if (!id || !elementById(s.doc, id)) return 'none';
  const source = sourceOf(s.doc, id);
  return source ? rowKindOf((s.scope as any)?.item, source) : 'none';
}

/** Motion tab ▸ Animations: When ▸ Do cards, On screen, quick add, gallery. */
export const MotionTab = memo(function MotionTab() {
  const actions = useDesignerActions();
  const motion = useMotionStore();
  const { mode: uiMode } = useUiMode();
  const selectedId = useDesigner(selectedIdOf);
  const doc = useDesigner((s) => s.doc);
  const sim = useDesigner((s) => s.sim);
  const readOnly = useDesigner((s) => s.readOnly);
  const row = useDesigner(selectRowKind);
  const idRef = useRef(selectedId);
  idRef.current = selectedId;
  const getScope = useCallback(() => actions.getScope(idRef.current), [actions]);
  return (
    <div className="h-[min(60vh,520px)] min-h-[220px]" data-testid="motion-tab">
      <AnimatePanel
        doc={doc}
        selectedId={selectedId}
        disabled={readOnly}
        exec={actions.exec}
        getScope={getScope}
        row={row}
        sim={sim}
        onPreview={motion.previewStore.set}
        onEditKeyframes={actions.openKeyframes}
        uiMode={uiMode}
        layout="side"
      />
    </div>
  );
});

/** Motion tab ▸ More ▸ Classic presets (Pro): the old el.anim enter / exit / show-on-event. */
export function ClassicPresetsCard() {
  const actions = useDesignerActions();
  const selectedId = useDesigner(selectedIdOf);
  const el = useElement(selectedId);
  const readOnly = useDesigner((s) => s.readOnly);
  if (!el) return <div className="text-[11px] text-slate-500">Select a layer.</div>;
  const edit = (field: string, fn: (e: LayoutElement) => LayoutElement, label?: string) => {
    if (readOnly) return;
    actions.exec(editElements(actions.getDoc(), [el.id], fn, label || `Edit ${field}`, `${el.id}:${field}`));
  };
  return (
    <fieldset disabled={readOnly} className="flex flex-col gap-2 text-[11px] text-slate-400" data-testid="motion-classic">
      <p className="text-[10px] text-slate-500">The older one-preset animations. New designs use the rules above; “Turn it into a rule” converts these.</p>
      <ClassicAnimEditor el={el} edit={edit} />
    </fieldset>
  );
}

/** Motion tab ▸ More ▸ Keyframes & CSS (Pro). */
export function MotionToolsCard() {
  const actions = useDesignerActions();
  const readOnly = useDesigner((s) => s.readOnly);
  const motion = useMotionStore();
  const tl = useMotionValue(motion.tlUi);
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px]" data-testid="motion-tools">
      <Btn small onClick={() => actions.openKeyframes(tl.clipId ?? '')} title="Open the keyframe timeline (bottom dock)">Keyframe timeline</Btn>
      <Btn small disabled={readOnly} onClick={() => actions.openCssImport('animation')} title="Paste CSS @keyframes and use them on a layer, or keep them as saved animations of this design" data-testid="css-import-button">Import CSS @keyframes…</Btn>
    </div>
  );
}

/**
 * The Pro keyframe timeline for the bottom dock. Its data pickers need live
 * values, so it reads the scope at most once a second instead of every tick.
 */
export const TimelineDock = memo(function TimelineDock() {
  const actions = useDesignerActions();
  const motion = useMotionStore();
  const selectedId = useDesigner(selectedIdOf);
  const doc = useDesigner((s) => s.doc);
  const sim = useDesigner((s) => s.sim);
  const readOnly = useDesigner((s) => s.readOnly);
  const scope = useDesigner((s) => s.scope, { throttleMs: 1000 });
  const ui = useMotionValue(motion.tlUi);
  const setUi = useCallback((patch: Partial<TimelineUiState>) => motion.tlUi.set((s) => ({ ...s, ...patch })), [motion]);
  const onPreviewChange = useCallback((active: boolean) => motion.tlPreviewing.set(active), [motion]);
  const onSelectLayer = useCallback((id: string) => actions.select([id]), [actions]);
  return (
    <div className="flex h-64 flex-col bg-neutral-900/80" data-testid="animate-dock">
      <TimelinePanel
        doc={doc}
        selectedId={selectedId}
        disabled={readOnly}
        exec={actions.exec}
        scope={scope}
        sim={sim}
        ui={ui}
        setUi={setUi}
        onPreviewChange={onPreviewChange}
        previewStore={motion.previewStore}
        onSelectLayer={onSelectLayer}
      />
    </div>
  );
});
