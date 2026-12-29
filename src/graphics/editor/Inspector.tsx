// Contextual Inspector. Nothing selected -> Document settings; one element ->
// its properties by type; several -> shared geometry. Every edit is a store
// command on the real LayoutDocument (coalesced per field, so typing or a
// slider scrub is one undo step), so the canvas updates immediately.
// Data bindings use the existing DataPicker and the same `bind` DataRef
// syntax the renderer resolves — there is no second binding syntax.

import React, { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  BindableProp, Condition, DataRef, ElementStyle, FormatterName, LayoutDocument, LayoutElement, Operator, StyleValue,
} from '../schema/layoutTypes.ts';
import { FORMATTERS, OPERATORS, isSafePath } from '../schema/layoutSchema.js';
import { explainBinding, resolveBinding, resolvePathDetailed, type BindingScope, type DataState, type FeedState } from '../bindings/index.ts';
import type { EngineEvent } from '../../overlayClient/engineTypes.ts';
import type { LayoutDefaults } from '../api.ts';
import { type Command, editElements, addElementsCmd } from './store.ts';
import { reorderCmd } from './ops.ts';
import { AlignBar, EffectsSection, MaskSection } from './StylePanels.tsx';
import { allIds, locate } from './tree.ts';
import { scopeForElement } from './scope.ts';
import * as BF from './data/bindingFields.tsx';
import { BindingRow } from './data/bindingFields.tsx';
import type { FontLibrary } from './FontPicker.tsx';
import { describeAnimations } from './AnimatePanel.tsx';
import { Btn, Field, Grid2, NumberInput, Section, Select, TextInput, cx } from './ui.tsx';
import { FillSection } from './inspector/FillSection.tsx';
import { TextStyleSection } from './inspector/TextStyleSection.tsx';
import { ImageSection } from './inspector/ImageSection.tsx';
import { CustomCssSection } from './inspector/CustomCssSection.tsx';
import { StyleWhenSection } from './inspector/StyleWhenSection.tsx';
import { TransformSection } from './inspector/TransformSection.tsx';
import {
  AddShapeTextSection, AttachTextSection, BAR_TYPES, BarSection, BuiltinSection, CodeLayerSection, CssLayerSection, IMAGE_TYPES, IconSection,
  LayerHeaderSection, MapSection, PositionSizeSection, RepeaterSection, SHAPE_TYPES, TEXT_TYPES, TextSection,
} from './inspector/TypeCards.tsx';
import { CanvasSection, LayoutNameSection, LiveDataSection, StylesheetSection, ThemeColorsSection } from './inspector/DocumentCards.tsx';
import * as CA from './inspector/ClassicAnim.tsx';
import * as TC from './inspector/TypeCards.tsx';
import { DataLinkContext, type DataLink } from './dataLink.tsx';
import type { AssetLibraryApi } from './useAssets.ts';
import { resolveStyleValue } from '../bindings/index.ts';
import { bindingProblem, propLabel } from '../bindings/compat.ts';
import { themeFromTournament } from '../templates/styleKits.ts';
import { newId } from './ids.ts';
import { canHoldText, hasShapeText } from './shapeText.ts';

export interface InspectorProps {
  doc: LayoutDocument;
  selected: string[];
  state: DataState | null;
  lastEvents: Partial<Record<string, EngineEvent>>;
  /** feed.* (rolling event logs) so the DataPicker shows real values. */
  feed?: FeedState | null;
  disabled?: boolean;
  exec(cmd: Command | null): void;
  onSelect(ids: string[]): void;
  // document-level meta that lives on the layout record, not the document
  name: string;
  onRename(name: string): void;
  defaults: LayoutDefaults;
  onDefaults(d: Partial<LayoutDefaults>): void;
  /** Extra Document-panel sections (the custom-theme assignment). */
  documentExtra?: React.ReactNode;
  /** The account's uploaded fonts (the Font dropdowns list + upload into it). */
  fontLibrary: FontLibrary;
  /** Open the Animate dock for the selected layer. */
  onOpenAnimate?(): void;
  /** The account's image library (pickers in the Fill / Image sections). Absent = URL fields only. */
  assets?: AssetLibraryApi;
  assetBase?: string;
  /** Start dragging the picture inside a frame on the canvas. */
  onAdjustImage?(id: string): void;
  /** Corner-pin handles on the canvas for the selected layer. */
  distort?: boolean;
  onDistort?(on: boolean): void;
  /** Open Import from CSS on the selected HTML + CSS layer. */
  onEditCssLayer?(): void;
  onEditCodeLayer?(): void;
}


// Binding fields live in editor/data/bindingFields.tsx (ULTRON, simplify W1); re-exported here
// so InlineTextEditor, TimelinePanel, DataPanel and DesignerEditor keep importing them from the Inspector.
// Plain function declarations (not `export … from`): they are hoisted, so a module that reaches
// the Inspector through an import cycle (or a test that copies its exports) never sees undefined.
export function bindablePropsFor(type: string): BindableProp[] { return BF.bindablePropsFor(type); }
export function PickerButton(p: React.ComponentProps<typeof BF.PickerButton>) { return <BF.PickerButton {...p} />; }
export function ConditionEditor(p: React.ComponentProps<typeof BF.ConditionEditor>) { return <BF.ConditionEditor {...p} />; }

// ── generic element-field editor ─────────────────────────────────────────────

function useEdit(props: InspectorProps, el: LayoutElement | null) {
  return useMemo(() => {
    const edit = (field: string, fn: (e: LayoutElement) => LayoutElement, label = `Edit ${field}`) => {
      if (!el || props.disabled) return;
      props.exec(editElements(props.doc, [el.id], fn, label, `insp:${el.id}:${field}`));
    };
    const set = <K extends keyof LayoutElement>(key: K, value: LayoutElement[K]) =>
      edit(String(key), (e) => {
        const next = { ...e, [key]: value };
        if (value === undefined || value === '') delete (next as any)[key];
        return next;
      });
    const setStyle = (key: keyof ElementStyle, value: StyleValue | undefined) =>
      edit(`style.${key}`, (e) => {
        const style: ElementStyle = { ...(e.style || {}) };
        if (value === undefined || value === '') delete style[key];
        else (style as any)[key] = value;
        const next: LayoutElement = { ...e, style };
        if (!Object.keys(style).length) delete next.style;
        return next;
      });
    const setBind = (prop: BindableProp, ref: DataRef | undefined) =>
      edit(`bind.${prop}`, (e) => {
        const bind = { ...(e.bind || {}) };
        if (ref) bind[prop] = ref; else delete bind[prop];
        const next: LayoutElement = { ...e, bind };
        if (!Object.keys(bind).length) delete next.bind;
        return next;
      }, ref ? `Bind ${prop}` : `Unbind ${prop}`);
    return { edit, set, setStyle, setBind };
  }, [props, el]);
}

// ── the inspector ───────────────────────────────────────────────────────────

function InspectorImpl(props: InspectorProps) {
  const { doc, selected } = props;
  const el = selected.length === 1 ? locate(doc.elements, selected[0])?.el ?? null : null;
  const scope = useMemo(
    () => scopeForElement(doc, el?.id ?? null, props.state, props.lastEvents, props.feed),
    [doc, el?.id, props.state, props.lastEvents, props.feed]
  );
  const { set, setStyle, setBind, edit } = useEdit(props, el);
  // Style fields deep in the panel (gradient stops, fill level, CSS) open the same DataPicker.
  const dataLink = useMemo<DataLink>(() => ({
    scope,
    picker: (current, onPick, label) => <PickerButton scope={scope} value={current} onPick={onPick} label={label} />,
  }), [scope]);

  if (selected.length === 0) return <DocumentInspector {...props} />;
  const align = <AlignBar doc={doc} selected={selected} exec={props.exec} disabled={props.disabled} />;
  if (!el) return <>{align}<MultiInspector {...props} /></>;

  const d = props.disabled;
  const s = el.style || {};
  const loc = locate(doc.elements, el.id);
  /** A style colour as drawn (a theme reference resolved), to seed gradients from. */
  const resolvedColor = (v: StyleValue | undefined): string | undefined => {
    const r = resolveStyleValue(v, scope);
    return typeof r === 'string' && r ? r : undefined;
  };

  return (
    <DataLinkContext.Provider value={dataLink}>
    <fieldset disabled={d} className="min-w-0">
      {align}
      <LayerHeaderSection el={el} ancestors={loc ? loc.ancestors : null} set={set} onSelect={props.onSelect} />

      <PositionSizeSection el={el} set={set} onReorder={(to) => props.exec(reorderCmd(doc, el.id, to))} />

      <TransformSection el={el} edit={edit} distort={props.distort} onDistort={props.onDistort} />

      <AttachTextSection getDoc={() => doc} el={el} exec={props.exec} onSelect={props.onSelect} disabled={d} />

      {canHoldText(el) && !hasShapeText(el) && <AddShapeTextSection edit={edit} />}
      {(TEXT_TYPES.has(el.type) || hasShapeText(el)) && (
        <TextSection
          el={el}
          set={set}
          setStyle={setStyle}
          edit={edit}
          fontLibrary={props.fontLibrary}
          bindingRow={<BindingRow prop="text" el={el} scope={scope} setBind={setBind} disabled={d} />}
        />
      )}
      {(TEXT_TYPES.has(el.type) || hasShapeText(el)) && <TextStyleSection el={el} edit={edit} resolvedColor={resolvedColor(s.color)} />}

      {(SHAPE_TYPES.has(el.type) || el.type === 'group' || el.type === 'repeater') && (
        <FillSection
          key={`fill:${el.id}`}
          el={el}
          edit={edit}
          assets={props.assets}
          assetBase={props.assetBase}
          resolvedFill={resolvedColor(s.fill)}
          onAdjust={props.onAdjustImage ? () => props.onAdjustImage!(el.id) : undefined}
        />
      )}
      {BAR_TYPES.has(el.type) && <BarSection el={el} set={set} setStyle={setStyle} />}

      {IMAGE_TYPES.has(el.type) && <ImageSection key={`image:${el.id}`} el={el} edit={edit} assets={props.assets} assetBase={props.assetBase} />}

      {el.type === 'icon' && <IconSection el={el} set={set} setStyle={setStyle} />}

      {el.type === 'css' && <CssLayerSection el={el} disabled={props.disabled} onEdit={props.onEditCssLayer} />}
      {el.type === 'code' && <CodeLayerSection el={el} disabled={props.disabled} onEdit={props.onEditCodeLayer} />}
      {el.type === 'map' && <MapSection el={el} onChange={(patch) => edit('map', (e) => ({ ...e, map: { ...(e.map || {}), ...patch } }))} />}
      {el.type === 'builtin' && (
        <BuiltinSection el={el} onChange={(patch) => edit('builtin', (e) => ({ ...e, ...patch }))} />
      )}

      {el.type === 'repeater' && el.repeater && (
        <RepeaterSection
          r={el.repeater}
          onChange={(r) => edit('repeater', (e) => ({ ...e, repeater: r }))}
          onAddEmptyState={() => {
            // A companion layer in the same place, shown only while the list has no rows.
            const note: LayoutElement = {
              id: newId('empty', allIds(doc.elements)), type: 'text', name: `${el.name || 'List'} · empty`, x: el.x, y: el.y, w: el.w, h: Math.min(el.h, 60),
              text: 'No data yet', style: { color: '#9ca3af', fontSize: 22, align: 'center' },
              visibleWhen: { path: `${el.repeater!.source}.length`, op: 'lessThan', value: 1 },
            };
            props.exec(addElementsCmd([note], loc?.parentId ?? null));
            props.onSelect([note.id]);
          }}
        />
      )}

      <EffectsSection el={el} edit={edit} />
      <MaskSection el={el} edit={edit} canClip={!!loc && loc.index > 0} />
      {el.type !== 'builtin' && <CustomCssSection key={`css:${el.id}`} el={el} edit={edit} />}

      <Section title="Connect to data" help="data">
        {bindablePropsFor(el.type).map((p) => (
          <BindingRow key={p} prop={p} el={el} scope={scope} setBind={setBind} disabled={d} />
        ))}
        {scope.item !== undefined && <div className="text-[10px] text-slate-500">Inside a repeater: use <span className="font-mono text-slate-300">item.*</span>, <span className="font-mono text-slate-300">rank</span>, <span className="font-mono text-slate-300">index</span>.</div>}
        {scope.event !== undefined && <div className="text-[10px] text-slate-500">Event-driven: use <span className="font-mono text-slate-300">event.payload.*</span>.</div>}
      </Section>

      <Section title="Only show when…" help="showWhen">
        <ConditionEditor cond={el.visibleWhen} scope={scope} disabled={d} onChange={(c) => set('visibleWhen', c)} />
      </Section>

      <StyleWhenSection
        el={el}
        edit={edit}
        scope={scope}
        renderCondition={(cond, onChange) => <ConditionEditor cond={cond} scope={scope} disabled={d} onChange={onChange} />}
      />

      <Section title="Animation" help="animation">
        {describeAnimations(el).map((line, i) => (
          <div key={i} className="truncate rounded border border-white/5 bg-white/[0.02] px-2 py-1 text-[11px] text-slate-300" title={line}>{line}</div>
        ))}
        {!el.timeline?.clips.length && <div className="text-[10px] text-slate-500">No animations yet. Add one in the Animate panel: WHEN something happens → the layer DOES something.</div>}
        {props.onOpenAnimate && <Btn small active onClick={props.onOpenAnimate} data-testid="open-animate">{el.timeline?.clips.length ? 'Edit animations' : '+ Add animation'}</Btn>}
        <details className="text-[11px] text-slate-400">
          <summary className="cursor-pointer select-none text-[10px] uppercase tracking-wide text-slate-500 hover:text-slate-300">Classic presets (enter / exit / show on event)</summary>
          <div className="mt-2 flex flex-col gap-2">
            <ClassicAnimEditor el={el} edit={edit} />
          </div>
        </details>
      </Section>
    </fieldset>
    </DataLinkContext.Provider>
  );
}

/** Memoised: canvas zoom, timeline playback and preview frames do not touch its props. */
export const Inspector = memo(InspectorImpl);

// Moved to inspector/* (simplify W1); re-exported so existing imports keep working.
export function parseFilter(f: string | undefined): Record<string, number> { return TC.parseFilter(f); }
export function composeFilter(values: Record<string, number>): string | undefined { return TC.composeFilter(values); }
export function withAnim(e: LayoutElement, key: 'enter' | 'exit' | 'onEvent', step: any): LayoutElement { return CA.withAnim(e, key, step); }
export function StepEditor(p: React.ComponentProps<typeof CA.StepEditor>) { return <CA.StepEditor {...p} />; }
export function ClassicAnimEditor(p: React.ComponentProps<typeof CA.ClassicAnimEditor>) { return <CA.ClassicAnimEditor {...p} />; }

function MultiInspector(props: InspectorProps) {
  const { doc, selected } = props;
  const els = selected.map((id) => locate(doc.elements, id)?.el).filter(Boolean) as LayoutElement[];
  const same = <K extends 'x' | 'y' | 'w' | 'h'>(k: K) => (els.every((e) => e[k] === els[0]?.[k]) ? els[0]?.[k] : undefined);
  const setAll = (k: 'x' | 'y' | 'w' | 'h', v: number | undefined) => {
    if (v == null) return;
    props.exec(editElements(doc, selected, (e) => ({ ...e, [k]: v }), `Edit ${k}`, `insp:multi:${k}`));
  };
  return (
    <fieldset disabled={props.disabled}>
      <Section title={`${els.length} elements`} help="multi">
        <Grid2>
          {(['x', 'y', 'w', 'h'] as const).map((k) => (
            <Field key={k} label={k.toUpperCase()}><NumberInput value={same(k)} onChange={(v) => setAll(k, v)} /></Field>
          ))}
        </Grid2>
        <div className="text-[10px] text-slate-500">Empty = values differ. Ctrl+G groups siblings.</div>
      </Section>
    </fieldset>
  );
}

// ── document ────────────────────────────────────────────────────────────────

function DocumentInspector(props: InspectorProps) {
  const { doc } = props;
  const getDoc = () => doc;
  const tournament = props.state?.tournament;
  return (
    <fieldset disabled={props.disabled}>
      <LayoutNameSection name={props.name} onRename={props.onRename} />
      <CanvasSection stage={doc.stage} editor={doc.editor} exec={props.exec} getDoc={getDoc} assets={props.assets} />
      <ThemeColorsSection
        theme={doc.theme}
        exec={props.exec}
        getDoc={getDoc}
        tournament={{ hasColours: !!themeFromTournament(doc.theme, tournament as any), get: () => tournament }}
        fontLibrary={props.fontLibrary}
      />
      <StylesheetSection stylesheet={doc.stylesheet} exec={props.exec} getDoc={getDoc} />
      <LiveDataSection defaults={props.defaults} onDefaults={props.onDefaults} />
      {props.documentExtra}
    </fieldset>
  );
}
