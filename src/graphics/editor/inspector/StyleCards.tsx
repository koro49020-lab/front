// The new right dock's Style tab cards (simplify W1, owner FRIDAY). Each card is a
// prop-less memo component that reads DesignerContext itself, so the dock can call
// slot.render() as often as it likes. Card bodies reuse the very same section
// components as the old Inspector (TypeCards / FillSection / … in bare mode), so a
// setting behaves the same in both shells. Registered in ./register.ts.

import React, { memo, useMemo } from 'react';
import type { Condition, LayoutDocument, LayoutElement, StyleValue } from '../../schema/layoutTypes.ts';
import { BLEND_MODES } from '../../schema/layoutSchema.js';
import { evaluateCondition } from '../../bindings/conditions.ts';
import { resolveStyleValue } from '../../bindings/index.ts';
import { themeFromTournament } from '../../templates/styleKits.ts';
import { reorderCmd } from '../ops.ts';
import { addElementsCmd, editElements } from '../store.ts';
import { allIds, locate } from '../tree.ts';
import { newId } from '../ids.ts';
import { canHoldText, hasShapeText } from '../shapeText.ts';
import { FontPicker } from '../FontPicker.tsx';
import { AlignBar, EffectsSection, MaskSection, hasCopiedStyle, pasteStyleCmd } from '../StylePanels.tsx';
import { ConditionEditor } from '../data/bindingFields.tsx';
import { scopeInSnapshot } from '../data/useElementScope.ts';
import { useDataLink } from '../dataLink.tsx';
import { Btn, Field, Grid2 } from '../ui.tsx';
import {
  elementById, shallowEqual, useDesigner, useDesignerActions, useDesignerReadOnly, useDocSelector, useEngineSelector,
} from '../shell/DesignerContext.tsx';
import { useUiMode } from '../shell/uiMode.ts';
import { Card, CardBody, sameExceptGeometry, useCardElement, useElementEdit, useSingleId } from './Card.tsx';
import {
  AddShapeTextSection, AttachTextSection, BarSection, BuiltinSection, CodeLayerSection, CssLayerSection, IMAGE_TYPES, IconSection,
  LayerHeaderSection, MapSection, PositionSizeSection, RepeaterSection, SHAPE_TYPES, TEXT_TYPES, TextSection,
} from './TypeCards.tsx';
import { BoxShadowField, FillSection } from './FillSection.tsx';
import { GradientTextField, TextFitField, TextOutlineShadowFields, textFitMode, textFitStyle, type TextFitMode } from './TextStyleSection.tsx';
import { ImageSection } from './ImageSection.tsx';
import { TransformSection } from './TransformSection.tsx';
import { StyleWhenSection } from './StyleWhenSection.tsx';
import { CustomCssSection } from './CustomCssSection.tsx';
import { CanvasSection, StylesheetSection, ThemeColorsSection } from './DocumentCards.tsx';
import { ShadowField } from './ShadowField.tsx';
import { StyleColor } from './StyleColorInput.tsx';
import { FITS, bulkCmd, bulkFieldCmd, bulkStyleCmd, mixed, reach, withStyleKeys, type Mixed } from './multi.ts';
import { MixedColor, MixedField, MixedNumber, MixedSelect, MixedToggle } from './MixedInputs.tsx';
import { CARDS, proFeaturesUsed } from './cards.ts';

const textBearing = (el: LayoutElement) => TEXT_TYPES.has(el.type) || hasShapeText(el);
const resolvedColor = (v: StyleValue | undefined, scope: any): string | undefined => {
  const r = resolveStyleValue(v, scope);
  return typeof r === 'string' && r ? r : undefined;
};

/** A card for the single selected layer: the fold + body, or nothing while the layer is gone. */
function SingleCard({ cardId, el, children, right }: { cardId: string; el: LayoutElement | null; children?: React.ReactNode; right?: React.ReactNode }) {
  const def = CARDS[cardId];
  if (!el || !def) return null;
  return (
    <Card id={cardId} title={def.title} help={def.help as any} pro={def.mode === 'pro'} defaultOpen={def.group !== 'more'} right={right}>
      <CardBody id={el.id} version={el}>{children}</CardBody>
    </Card>
  );
}

// ── the layer itself ────────────────────────────────────────────────────────

const ancestorsKey = (list: LayoutElement[] | null) => (list ? list.map((a) => `${a.id}\u0000${a.name || ''}\u0000${a.type}\u0000${a.repeater?.source || ''}\u0000${a.repeater?.limit || ''}`).join('\u0001') : '');
const ancestorsCache = new WeakMap<LayoutElement[], Map<string, LayoutElement[] | null>>();
/** The layer's parents (top first), memoised per doc.elements — O(1) on engine ticks. */
function ancestorsOf(doc: LayoutDocument, id: string | null): LayoutElement[] | null {
  if (!id) return null;
  let m = ancestorsCache.get(doc.elements);
  if (!m) { m = new Map(); ancestorsCache.set(doc.elements, m); }
  if (!m.has(id)) m.set(id, locate(doc.elements, id)?.ancestors ?? null);
  return m.get(id)!;
}
function useAncestors(id: string | null): LayoutElement[] | null {
  return useDocSelector((d) => ancestorsOf(d, id), (a, b) => ancestorsKey(a) === ancestorsKey(b));
}

export const LayerCard = memo(function LayerCard() {
  const id = useSingleId();
  const el = useCardElement(id, { geometry: false });
  const ancestors = useAncestors(id);
  const actions = useDesignerActions();
  const readOnly = useDesignerReadOnly();
  const { set } = useElementEdit(id);
  const { isSimple, setMode } = useUiMode();
  const used = el && isSimple ? proFeaturesUsed(el) : [];
  return (
    <SingleCard cardId="style.layer" el={el}>
      {el && id && (
        <>
          <div className="-mx-3"><AlignBar getDoc={actions.getDoc} selected={[id]} exec={actions.exec} disabled={readOnly} /></div>
          <LayerHeaderSection el={el} ancestors={ancestors} set={set} onSelect={actions.select} />
          <AttachTextSection getDoc={actions.getDoc} el={el} exec={actions.exec} onSelect={actions.select} disabled={readOnly} />
          {used.length > 0 && (
            <div className="rounded border border-violet-400/25 bg-violet-500/10 px-2 py-1 text-[10px] text-violet-100" data-testid="pro-features-notice">
              This layer also has: {used.join(', ')}.{' '}
              <button type="button" className="underline hover:text-white" onClick={() => setMode('pro')}>Switch to Pro to edit</button>
            </div>
          )}
        </>
      )}
    </SingleCard>
  );
});

export const SizeCard = memo(function SizeCard() {
  const id = useSingleId();
  const el = useCardElement(id); // geometry included: this is the card that shows it
  const actions = useDesignerActions();
  const { set } = useElementEdit(id);
  return (
    <SingleCard cardId="style.size" el={el}>
      {el && <PositionSizeSection el={el} set={set} onReorder={(to) => actions.exec(reorderCmd(actions.getDoc(), el.id, to))} />}
    </SingleCard>
  );
});

// ── text ────────────────────────────────────────────────────────────────────

export const TextCard = memo(function TextCard() {
  const id = useSingleId();
  const el = useCardElement(id, { geometry: false });
  const fontLibrary = useDesigner((s) => s.fontLibrary);
  const edits = useElementEdit(id);
  if (el && !TEXT_TYPES.has(el.type) && !canHoldText(el)) return null;
  return (
    <SingleCard cardId="style.text" el={el}>
      {el && (textBearing(el)
        ? (
          <>
            <TextSection el={el} set={edits.set} setStyle={edits.setStyle} edit={edits.edit} fontLibrary={fontLibrary} showColor={false} />
            <TextFitField el={el} edit={edits.edit} />
          </>
        )
        : <AddShapeTextSection edit={edits.edit} />)}
    </SingleCard>
  );
});

// ── colour ──────────────────────────────────────────────────────────────────

function ColourBody({ el }: { el: LayoutElement }) {
  const link = useDataLink();
  const actions = useDesignerActions();
  const assets = useDesigner((s) => s.assets);
  const assetBase = useDesigner((s) => s.assetBase);
  const { edit, setStyle } = useElementEdit(el.id);
  const s = el.style || {};
  const scope = link?.scope;
  const fills = SHAPE_TYPES.has(el.type) || el.type === 'group' || el.type === 'repeater';
  return (
    <>
      {textBearing(el) && (
        <>
          <StyleColor label={TEXT_TYPES.has(el.type) ? 'Text colour' : 'Text colour (inside)'} value={s.color} onChange={(v) => setStyle('color', v)} />
          <GradientTextField el={el} edit={edit} resolvedColor={resolvedColor(s.color, scope)} />
        </>
      )}
      {fills && (
        <FillSection
          key={`fill:${el.id}`}
          el={el}
          edit={edit}
          assets={assets}
          assetBase={assetBase}
          resolvedFill={resolvedColor(s.fill, scope)}
          onAdjust={() => { actions.adjustImage(el.id); }}
          noShadow
        />
      )}
    </>
  );
}

export const ColourCard = memo(function ColourCard() {
  const id = useSingleId();
  const el = useCardElement(id, { geometry: false });
  if (el && !(textBearing(el) || SHAPE_TYPES.has(el.type) || el.type === 'group' || el.type === 'repeater')) return null;
  return <SingleCard cardId="style.colour" el={el}>{el && <ColourBody el={el} />}</SingleCard>;
});

// ── the one main card per type (user decision 1) ────────────────────────────

export const PictureCard = memo(function PictureCard() {
  const id = useSingleId();
  const el = useCardElement(id, { geometry: false });
  const assets = useDesigner((s) => s.assets);
  const assetBase = useDesigner((s) => s.assetBase);
  const { edit } = useElementEdit(id);
  if (el && !IMAGE_TYPES.has(el.type)) return null;
  return <SingleCard cardId="style.picture" el={el}>{el && <ImageSection key={`image:${el.id}`} el={el} edit={edit} assets={assets} assetBase={assetBase} />}</SingleCard>;
});

export const BarCard = memo(function BarCard() {
  const id = useSingleId();
  const el = useCardElement(id, { geometry: false });
  const { set, setStyle } = useElementEdit(id);
  return <SingleCard cardId="style.bar" el={el}>{el && <BarSection el={el} set={set} setStyle={setStyle} />}</SingleCard>;
});

export const IconCard = memo(function IconCard() {
  const id = useSingleId();
  const el = useCardElement(id, { geometry: false });
  const { set, setStyle } = useElementEdit(id);
  return <SingleCard cardId="style.icon" el={el}>{el && <IconSection el={el} set={set} setStyle={setStyle} />}</SingleCard>;
});

export const ListCard = memo(function ListCard() {
  const id = useSingleId();
  const el = useCardElement(id); // the empty-state layer copies the list's place and size
  const actions = useDesignerActions();
  const { edit } = useElementEdit(id);
  if (!el?.repeater) return null;
  const addEmpty = () => {
    const doc = actions.getDoc();
    const cur = elementById(doc, el.id);
    if (!cur?.repeater) return;
    const note: LayoutElement = {
      id: newId('empty', allIds(doc.elements)), type: 'text', name: `${cur.name || 'List'} · empty`, x: cur.x, y: cur.y, w: cur.w, h: Math.min(cur.h, 60),
      text: 'No data yet', style: { color: '#9ca3af', fontSize: 22, align: 'center' },
      visibleWhen: { path: `${cur.repeater.source}.length`, op: 'lessThan', value: 1 },
    };
    actions.exec(addElementsCmd([note], locate(doc.elements, cur.id)?.parentId ?? null));
    actions.select([note.id]);
  };
  return (
    <SingleCard cardId="style.list" el={el}>
      <RepeaterSection r={el.repeater} onChange={(r) => edit('repeater', (e) => ({ ...e, repeater: r }))} onAddEmptyState={addEmpty} />
    </SingleCard>
  );
});

export const MapCard = memo(function MapCard() {
  const id = useSingleId();
  const el = useCardElement(id, { geometry: false });
  const { edit } = useElementEdit(id);
  return <SingleCard cardId="style.map" el={el}>{el && <MapSection el={el} onChange={(patch) => edit('map', (e) => ({ ...e, map: { ...(e.map || {}), ...patch } }))} />}</SingleCard>;
});

export const BuiltinCard = memo(function BuiltinCard() {
  const id = useSingleId();
  const el = useCardElement(id, { geometry: false });
  const { edit } = useElementEdit(id);
  return <SingleCard cardId="style.builtin" el={el}>{el && <BuiltinSection el={el} onChange={(patch) => edit('builtin', (e) => ({ ...e, ...patch }))} />}</SingleCard>;
});

export const CssLayerCard = memo(function CssLayerCard() {
  const id = useSingleId();
  const el = useCardElement(id, { geometry: false });
  const actions = useDesignerActions();
  const readOnly = useDesignerReadOnly();
  return <SingleCard cardId="style.css" el={el}>{el && <CssLayerSection el={el} disabled={readOnly} onEdit={() => actions.openCssImport('layer')} />}</SingleCard>;
});

export const CodeLayerCard = memo(function CodeLayerCard() {
  const id = useSingleId();
  const el = useCardElement(id, { geometry: false });
  const actions = useDesignerActions();
  const readOnly = useDesignerReadOnly();
  return <SingleCard cardId="style.code" el={el}>{el && <CodeLayerSection el={el} disabled={readOnly} onEdit={() => actions.openCssImport('code')} />}</SingleCard>;
});

// ── More ▸ (Pro) ────────────────────────────────────────────────────────────

export const OutlineShadowCard = memo(function OutlineShadowCard() {
  const id = useSingleId();
  const el = useCardElement(id, { geometry: false });
  const { edit } = useElementEdit(id);
  const box = !!el && (SHAPE_TYPES.has(el.type) || el.type === 'group' || el.type === 'repeater');
  if (el && !box && !textBearing(el)) return null;
  return (
    <SingleCard cardId="style.outline" el={el}>
      {el && textBearing(el) && <TextOutlineShadowFields el={el} edit={edit} />}
      {el && box && <BoxShadowField el={el} edit={edit} />}
    </SingleCard>
  );
});

export const TransformCard = memo(function TransformCard() {
  const id = useSingleId();
  const el = useCardElement(id, { geometry: false });
  const distort = useDesigner((s) => s.distort);
  const actions = useDesignerActions();
  const { edit } = useElementEdit(id);
  return <SingleCard cardId="style.transform" el={el}>{el && <TransformSection el={el} edit={edit} distort={distort} onDistort={actions.setDistort} />}</SingleCard>;
});

export const EffectsCard = memo(function EffectsCard() {
  const id = useSingleId();
  const el = useCardElement(id, { geometry: false });
  const { edit } = useElementEdit(id);
  return <SingleCard cardId="style.effects" el={el}>{el && <EffectsSection el={el} edit={edit} />}</SingleCard>;
});

export const MaskCard = memo(function MaskCard() {
  const id = useSingleId();
  const el = useCardElement(id); // mask presets are sized to the layer
  const canClip = useDocSelector((d) => { const ids = siblingsIndex(d, id); return ids > 0; });
  const { edit } = useElementEdit(id);
  return <SingleCard cardId="style.mask" el={el}>{el && <MaskSection el={el} edit={edit} canClip={canClip} />}</SingleCard>;
});
const indexCache = new WeakMap<LayoutElement[], Map<string, number>>();
function siblingsIndex(doc: LayoutDocument, id: string | null): number {
  if (!id) return -1;
  let m = indexCache.get(doc.elements);
  if (!m) { m = new Map(); indexCache.set(doc.elements, m); }
  if (!m.has(id)) m.set(id, locate(doc.elements, id)?.index ?? -1);
  return m.get(id)!;
}

/** "active now" for one style rule: follows engine data, re-renders only when it flips (at most 4x a second). */
function RuleActive({ id, when }: { id: string; when: Condition }) {
  const on = useDesigner((s) => { try { return !!evaluateCondition(when, scopeInSnapshot(s, id)); } catch { return false; } }, { throttleMs: 250 });
  return on ? <span className="ml-1 rounded bg-emerald-400/20 px-1 text-emerald-200 normal-case" data-testid="rule-active">active now</span> : null;
}

function StyleWhenBody({ el }: { el: LayoutElement }) {
  const link = useDataLink();
  const readOnly = useDesignerReadOnly();
  const { edit } = useElementEdit(el.id);
  const scope = link!.scope;
  return (
    <StyleWhenSection
      el={el}
      edit={edit}
      scope={scope}
      renderCondition={(cond, onChange) => <ConditionEditor cond={cond} scope={link?.getScope ? link.getScope() : scope} disabled={readOnly} onChange={onChange} />}
      renderActive={(when) => <RuleActive id={el.id} when={when} />}
    />
  );
}
export const StyleWhenCard = memo(function StyleWhenCard() {
  const id = useSingleId();
  const el = useCardElement(id, { geometry: false });
  return <SingleCard cardId="style.styleWhen" el={el}>{el && <StyleWhenBody el={el} />}</SingleCard>;
});

export const CustomCssCard = memo(function CustomCssCard() {
  const id = useSingleId();
  const el = useCardElement(id, { geometry: false });
  const { edit } = useElementEdit(id);
  if (el?.type === 'builtin') return null;
  return <SingleCard cardId="style.customCss" el={el}>{el && <CustomCssSection key={`css:${el.id}`} el={el} edit={edit} />}</SingleCard>;
});

// ── nothing selected: the document ──────────────────────────────────────────

function DocCard({ cardId, children }: { cardId: string; children?: React.ReactNode }) {
  const def = CARDS[cardId];
  return (
    <Card id={cardId} title={def.title} help={def.help as any} pro={def.mode === 'pro'} defaultOpen={def.group !== 'more'}>
      <CardBody id={null} version={null}>{children}</CardBody>
    </Card>
  );
}

const NO_THEME = { colors: {}, typography: {} } as unknown as LayoutDocument['theme'];

export const ThemeCard = memo(function ThemeCard() {
  const theme = useDocSelector((d) => d.theme);
  const fontLibrary = useDesigner((s) => s.fontLibrary);
  // A boolean: re-renders only when the previewed tournament gains / loses colours.
  const hasColours = useEngineSelector((e) => !!themeFromTournament(NO_THEME, (e.state as any)?.tournament));
  const actions = useDesignerActions();
  const tournament = useMemo(() => ({ hasColours, get: () => (actions.getSnapshot().engineState as any)?.tournament }), [hasColours, actions]);
  return <DocCard cardId="style.doc.theme"><ThemeColorsSection theme={theme} exec={actions.exec} getDoc={actions.getDoc} tournament={tournament} fontLibrary={fontLibrary} /></DocCard>;
});

export const CanvasCard = memo(function CanvasCard() {
  const stage = useDocSelector((d) => d.stage);
  const editor = useDocSelector((d) => d.editor);
  const assets = useDesigner((s) => s.assets);
  const actions = useDesignerActions();
  return <DocCard cardId="style.doc.canvas"><CanvasSection stage={stage} editor={editor} exec={actions.exec} getDoc={actions.getDoc} assets={assets} /></DocCard>;
});

export const StylesheetCard = memo(function StylesheetCard() {
  const stylesheet = useDocSelector((d) => d.stylesheet);
  const actions = useDesignerActions();
  return <DocCard cardId="style.doc.stylesheet"><StylesheetSection stylesheet={stylesheet} exec={actions.exec} getDoc={actions.getDoc} /></DocCard>;
});

export const CustomThemeCard = memo(function CustomThemeCard() {
  const extra = useDesigner((s) => s.documentExtra);
  if (!extra) return null;
  return <DocCard cardId="style.doc.customTheme">{extra}</DocCard>;
});

// ── several selected: bulk edit ─────────────────────────────────────────────

const NONE: string[] = [];
function useMultiIds(): string[] {
  return useDesigner((s) => (s.selection.length > 1 ? s.selection : NONE));
}
/** The selected layers. `geometry: false` ignores moves / resizes. */
function useMultiEls(ids: string[], geometry = true): LayoutElement[] {
  return useDesigner(
    (s) => ids.map((id) => elementById(s.doc, id)).filter(Boolean) as LayoutElement[],
    (a, b) => a.length === b.length && a.every((x, i) => (geometry ? x === b[i] : sameExceptGeometry(x, b[i]))),
  );
}
function MultiCard({ cardId, count, children }: { cardId: string; count: number; children?: React.ReactNode }) {
  const def = CARDS[cardId];
  if (count < 2) return null;
  return (
    <Card id={cardId} title={cardId === 'style.multi.size' ? `${count} layers · ${def.title}` : def.title} help={def.help as any} pro={def.mode === 'pro'} defaultOpen={def.group !== 'more'}>
      <CardBody id={null} version={count}>{children}</CardBody>
    </Card>
  );
}

const num = (v: unknown): number | undefined => (typeof v === 'number' ? v : typeof v === 'string' && v !== '' && !isNaN(Number(v)) ? Number(v) : undefined);

export const MultiSizeCard = memo(function MultiSizeCard() {
  const ids = useMultiIds();
  const els = useMultiEls(ids);
  const actions = useDesignerActions();
  const readOnly = useDesignerReadOnly();
  const run = (cmd: ReturnType<typeof bulkCmd>) => actions.exec(cmd);
  const geo = (k: 'x' | 'y' | 'w' | 'h') => (
    <MixedField key={k} label={k.toUpperCase()}>
      <MixedNumber value={mixed(els, (e) => e[k])} min={k === 'w' || k === 'h' ? 0 : undefined}
        onChange={(v) => v != null && run(editElements(actions.getDoc(), ids, (e) => ({ ...e, [k]: k === 'w' || k === 'h' ? Math.max(0, v) : v }), `Edit ${k}`, `insp:multi:${k}`))} />
    </MixedField>
  );
  return (
    <MultiCard cardId="style.multi.size" count={els.length}>
      <div className="-mx-3"><AlignBar getDoc={actions.getDoc} selected={ids} exec={actions.exec} disabled={readOnly} /></div>
      <Grid2>
        {(['x', 'y', 'w', 'h'] as const).map(geo)}
        <MixedField label="Rotation">
          <MixedNumber value={mixed(els, (e) => e.rotation ?? 0)} onChange={(v) => run(bulkFieldCmd(actions.getDoc(), ids, 'rotation', v || undefined, 'Rotation'))} />
        </MixedField>
        <MixedField label="Opacity %">
          <MixedNumber value={mixed(els, (e) => e.opacity ?? 1)} scale={100} min={0} max={100}
            onChange={(v) => run(bulkFieldCmd(actions.getDoc(), ids, 'opacity', v == null || v >= 1 ? undefined : Math.max(0, v), 'Opacity'))} />
        </MixedField>
      </Grid2>
      <div className="flex flex-wrap gap-1.5">
        <MixedToggle label="Hidden" value={mixed(els, (e) => !!e.hidden)} onChange={(on) => run(bulkFieldCmd(actions.getDoc(), ids, 'hidden', on || undefined, on ? 'Hide' : 'Show'))} />
        <MixedToggle label="Locked" value={mixed(els, (e) => !!e.locked)} onChange={(on) => run(bulkFieldCmd(actions.getDoc(), ids, 'locked', on || undefined, on ? 'Lock' : 'Unlock'))} />
        <MixedToggle label="Keep proportions" value={mixed(els, (e) => !!e.lockAspect)} onChange={(on) => run(bulkFieldCmd(actions.getDoc(), ids, 'lockAspect', on || undefined, 'Proportions'))} />
      </div>
      <div className="text-[10px] text-slate-500">“Mixed” = the layers differ; typing sets them all. Ctrl+G groups siblings.</div>
    </MultiCard>
  );
});

export const MultiColourCard = memo(function MultiColourCard() {
  const ids = useMultiIds();
  const els = useMultiEls(ids, false);
  const actions = useDesignerActions();
  const style = (key: keyof NonNullable<LayoutElement['style']>, fits: (e: LayoutElement) => boolean, label: string) => (v: StyleValue | undefined) =>
    actions.exec(bulkStyleCmd(actions.getDoc(), ids, key, v, fits, label));
  const row = (label: string, key: 'fill' | 'stroke' | 'color', fits: (e: LayoutElement) => boolean) => {
    const m = mixed<StyleValue>(els, (e) => e.style?.[key] as StyleValue | undefined, fits);
    if (m.kind === 'none') return null;
    return <MixedField key={key} label={label} hint={reach(els, fits)}><MixedColor value={m} onChange={style(key, fits, label)} /></MixedField>;
  };
  const numRow = (label: string, key: 'strokeWidth' | 'radius', fits: (e: LayoutElement) => boolean) => {
    const m = mixed<number>(els, (e) => num(e.style?.[key]), fits);
    if (m.kind === 'none') return null;
    return <MixedField key={key} label={label} hint={reach(els, fits)}><MixedNumber value={m} min={0} onChange={style(key, fits, label)} /></MixedField>;
  };
  return (
    <MultiCard cardId="style.multi.colour" count={els.length}>
      {row('Fill', 'fill', FITS.fill)}
      {row('Text / main colour', 'color', FITS.color)}
      {row('Outline', 'stroke', FITS.stroke)}
      <Grid2>
        {numRow('Outline width', 'strokeWidth', FITS.stroke)}
        {numRow('Corners', 'radius', FITS.radius)}
      </Grid2>
    </MultiCard>
  );
});

const FIT_OPTIONS: Array<{ value: TextFitMode; label: string }> = [
  { value: 'ellipsis', label: 'One line, end with …' },
  { value: 'clip', label: 'One line, cut off' },
  { value: 'wrap', label: 'Wrap onto more lines' },
  { value: 'shrink', label: 'Shrink to fit the box' },
];

export const MultiTextCard = memo(function MultiTextCard() {
  const ids = useMultiIds();
  const els = useMultiEls(ids, false);
  const fontLibrary = useDesigner((s) => s.fontLibrary);
  const actions = useDesignerActions();
  if (!els.some(FITS.text)) return null;
  const set = (key: keyof NonNullable<LayoutElement['style']>, label: string) => (v: StyleValue | undefined) => actions.exec(bulkStyleCmd(actions.getDoc(), ids, key, v, FITS.text, label));
  const str = (key: 'align' | 'valign' | 'textTransform' | 'fontWeight') => mixed<string>(els, (e) => (e.style?.[key] == null ? undefined : String(e.style?.[key])), FITS.text);
  const n = (key: 'fontSize' | 'letterSpacing' | 'lineHeight') => mixed<number>(els, (e) => num(e.style?.[key]), FITS.text);
  const font = mixed<StyleValue>(els, (e) => e.style?.fontFamily as StyleValue | undefined, FITS.text);
  const fit = mixed<TextFitMode>(els, (e) => textFitMode(e.style), FITS.text);
  return (
    <MultiCard cardId="style.multi.text" count={els.length}>
      <MixedField label="Font" hint={[font.kind === 'mixed' ? 'Mixed fonts' : null, reach(els, FITS.text)].filter(Boolean).join(' · ') || null}>
        <FontPicker value={font.kind === 'same' && typeof font.value === 'string' ? font.value : ''} emptyLabel={font.kind === 'mixed' ? 'Mixed' : 'default'} library={fontLibrary} onChange={(v) => set('fontFamily', 'Font')(v || undefined)} />
      </MixedField>
      <Grid2>
        <MixedField label="Size"><MixedNumber value={n('fontSize')} min={1} onChange={set('fontSize', 'Font size')} /></MixedField>
        <MixedField label="Weight"><MixedSelect value={str('fontWeight')} allowEmpty="normal" options={['300', '400', '500', '600', '700', '800', '900']} onChange={(v) => set('fontWeight', 'Font weight')(v ? Number(v) : undefined)} /></MixedField>
        <MixedField label="Align"><MixedSelect value={str('align')} allowEmpty="left" options={['left', 'center', 'right']} onChange={set('align', 'Align')} /></MixedField>
        <MixedField label="V-align"><MixedSelect value={str('valign')} allowEmpty="middle" options={['top', 'middle', 'bottom']} onChange={set('valign', 'Vertical align')} /></MixedField>
        <MixedField label="Letter spacing"><MixedNumber value={n('letterSpacing')} step={0.5} onChange={set('letterSpacing', 'Letter spacing')} /></MixedField>
        <MixedField label="Line height"><MixedNumber value={n('lineHeight')} step={0.1} onChange={set('lineHeight', 'Line height')} /></MixedField>
        <MixedField label="Case"><MixedSelect value={str('textTransform')} allowEmpty="as typed" options={['uppercase', 'lowercase', 'capitalize']} onChange={set('textTransform', 'Case')} /></MixedField>
      </Grid2>
      <MixedField label="When it does not fit">
        <MixedSelect<TextFitMode> value={fit} options={FIT_OPTIONS} onChange={(v) => v && actions.exec(bulkCmd(actions.getDoc(), ids, 'style.textFit', FITS.text, (e) => withStyleKeys(e, textFitStyle(v)), 'Text fit'))} />
      </MixedField>
    </MultiCard>
  );
});

export const MultiMoreCard = memo(function MultiMoreCard() {
  const ids = useMultiIds();
  const els = useMultiEls(ids, false);
  const actions = useDesignerActions();
  const blend = mixed<string>(els, (e) => (typeof e.style?.blendMode === 'string' ? e.style.blendMode : 'normal'));
  const shadow = mixed<string>(els, (e) => (typeof e.style?.shadow === 'string' ? e.style.shadow : ''), FITS.boxShadow);
  const tshadow = mixed<string>(els, (e) => (typeof e.style?.textShadow === 'string' ? e.style.textShadow : ''), FITS.text);
  const fx = els.some((e) => e.effects?.length);
  const xf = els.some((e) => e.xform);
  return (
    <MultiCard cardId="style.multi.more" count={els.length}>
      <MixedField label="Blend mode">
        <MixedSelect value={blend} options={BLEND_MODES as string[]} onChange={(v) => actions.exec(bulkStyleCmd(actions.getDoc(), ids, 'blendMode', !v || v === 'normal' ? undefined : v, FITS.any, 'Blend mode'))} />
      </MixedField>
      {shadow.kind !== 'none' && (
        shadow.kind === 'mixed'
          ? <Field label="Shadow"><div className="flex items-center gap-1.5 text-[10px] italic text-slate-400">Mixed <Btn small onClick={() => actions.exec(bulkStyleCmd(actions.getDoc(), ids, 'shadow', undefined, FITS.boxShadow, 'Remove shadow'))}>Remove all</Btn></div></Field>
          : <ShadowField label="Shadow" value={shadow.value || ''} onChange={(v) => actions.exec(bulkStyleCmd(actions.getDoc(), ids, 'shadow', v, FITS.boxShadow, 'Shadow'))} />
      )}
      {tshadow.kind !== 'none' && (
        tshadow.kind === 'mixed'
          ? <Field label="Text shadow"><div className="flex items-center gap-1.5 text-[10px] italic text-slate-400">Mixed <Btn small onClick={() => actions.exec(bulkStyleCmd(actions.getDoc(), ids, 'textShadow', undefined, FITS.text, 'Remove text shadow'))}>Remove all</Btn></div></Field>
          : <ShadowField text label="Text shadow" value={tshadow.value || ''} onChange={(v) => actions.exec(bulkStyleCmd(actions.getDoc(), ids, 'textShadow', v, FITS.text, 'Text shadow'))} />
      )}
      <div className="flex flex-wrap gap-1.5">
        <Btn small disabled={!hasCopiedStyle()} title="Paste the look copied with Ctrl+Alt+C onto every selected layer (one undo step)" data-testid="paste-style-all" onClick={() => actions.exec(pasteStyleCmd(actions.getDoc(), ids))}>Paste style to all</Btn>
        {fx && <Btn small onClick={() => actions.exec(bulkCmd(actions.getDoc(), ids, 'effects', FITS.any, (e) => { if (!e.effects) return e; const n = { ...e }; delete n.effects; return n; }, 'Clear effects'))}>Clear effects</Btn>}
        {xf && <Btn small onClick={() => actions.exec(bulkCmd(actions.getDoc(), ids, 'xform', FITS.any, (e) => { if (!e.xform) return e; const n = { ...e }; delete n.xform; return n; }, 'Reset transform'))}>Reset transforms</Btn>}
      </div>
    </MultiCard>
  );
});

export type { Mixed };
