// Inspector sections for one layer, shared by the old Inspector (Inspector.tsx) and the
// new right dock's Style cards (simplify W1, owner FRIDAY). Moved out of Inspector.tsx
// with the same DOM: in the old shell (default InspectorChromeContext) every section
// draws exactly as before. Inside a new-shell card the card draws the title
// (SectionWrap) and Simple hides the rows marked <ProRow>.

import React, { useMemo } from 'react';
import type { ElementStyle, LayoutDocument, LayoutElement, RepeaterConfig, RepeaterSource, StyleValue } from '../../schema/layoutTypes.ts';
import { REPEATER_SOURCES } from '../../schema/layoutSchema.js';
import { useAllowedThemes } from '../../../dashboard/useAllowedThemes.ts';
import { tokenProblems } from '../../bindings/tokens.ts';
import { describeStatus, useCodeStatus } from '../../code/layerStatus.ts';
import { FontPicker, type FontLibrary } from '../FontPicker.tsx';
import { addShapeText, removeShapeText } from '../shapeText.ts';
import { attachTextCmd, presetMenu, presetsFor } from '../textPresets.ts';
import { ToolbarMenu } from '../CanvasMenu.tsx';
import type { Command } from '../store.ts';
import { useDataLink } from '../dataLink.tsx';
import { Btn, Field, Grid2, NumberInput, Select, TextInput } from '../ui.tsx';
import { OldShellOnly, ProRow, SectionWrap } from './chrome.tsx';
import { StyleColor } from './StyleColorInput.tsx';

// The renderer's icon table and the theme registry are loaded on first use, not at import:
// importing them pulls in theme code (Themes/shared/cdnImage.ts) that reads login/api at
// import time, which suites that mock login/api partially cannot satisfy (board H4).
/* eslint-disable global-require */
const iconNames = (): string[] => Object.keys((require('../../renderer/elements.tsx') as typeof import('../../renderer/elements.tsx')).ICONS);
const builtinGraphics = () => (require('../../../Themes/registry.ts') as typeof import('../../../Themes/registry.ts')).listBuiltinGraphics();
/* eslint-enable global-require */

export type Edit = (field: string, fn: (e: LayoutElement) => LayoutElement, label?: string) => void;
export type SetField = <K extends keyof LayoutElement>(key: K, value: LayoutElement[K]) => void;
export type SetStyle = (key: keyof ElementStyle, value: StyleValue | undefined) => void;

export const TEXT_TYPES = new Set(['text']);
export const SHAPE_TYPES = new Set(['rect', 'ellipse', 'line', 'polygon', 'path']);
export const IMAGE_TYPES = new Set(['image', 'teamLogo', 'playerAvatar', 'flag', 'video']);
export const BAR_TYPES = new Set(['progress', 'healthBar']);

const isRef = (v: unknown): v is { ref: string } => !!v && typeof v === 'object' && typeof (v as any).ref === 'string';
export const num = (v: StyleValue | undefined): number | undefined => (typeof v === 'number' ? v : typeof v === 'string' && v !== '' && !isNaN(Number(v)) ? Number(v) : undefined);

// ── layer header ────────────────────────────────────────────────────────────

/**
 * "Repeats for every team": a layer inside a list is drawn once per row, so one edit (or one
 * animation rule) applies to every team / player. Says so, with how many rows the list shows.
 */
export function RepeatsNote({ chain }: { chain: LayoutElement[] }) {
  const list = [...chain].reverse().find((e) => e.type === 'repeater' && e.repeater?.source);
  if (!list) return null;
  const src = list.repeater!.source;
  const what = /players|fraggers/i.test(src) ? 'player' : /teams|standings|deadTeamList/i.test(src) ? 'team' : 'item';
  const limit = list.repeater!.limit;
  return (
    <div data-testid="repeats-note" className="mt-1 rounded border border-violet-400/25 bg-violet-500/10 px-2 py-1 text-[10px] leading-snug text-violet-100">
      Repeats for every {what}{limit ? ` (up to ${limit} rows)` : ''}. Edit this one — every row follows, and its animations play on whichever row the event happens to.
    </div>
  );
}

export function LayerHeaderSection({ el, ancestors, set, onSelect }: { el: LayoutElement; ancestors: LayoutElement[] | null; set: SetField; onSelect(ids: string[]): void }) {
  const parent = ancestors && ancestors.length > 0 ? ancestors[ancestors.length - 1] : null;
  return (
    <SectionWrap title={`${el.type}`} help="element" right={<span className="font-mono text-[10px] text-slate-600">{el.id}</span>}>
      <Field label="Name"><TextInput value={el.name} onChange={(v) => set('name', v.slice(0, 120) || undefined)} /></Field>
      {parent && (
        <button type="button" className="text-left text-[10px] text-slate-500 hover:text-amber-200" onClick={() => onSelect([parent.id])}>
          ↑ in {parent.name || parent.id}
        </button>
      )}
      {ancestors && <RepeatsNote chain={[...ancestors, el]} />}
    </SectionWrap>
  );
}

// ── position & size ─────────────────────────────────────────────────────────

export function PositionSizeSection({ el, set, onReorder }: { el: LayoutElement; set: SetField; onReorder(to: 'back' | 'front' | 1 | -1): void }) {
  return (
    <SectionWrap title="Position & size" help="layout">
      <Grid2>
        <Field label="X"><NumberInput value={el.x} onChange={(v) => v != null && set('x', v)} /></Field>
        <Field label="Y"><NumberInput value={el.y} onChange={(v) => v != null && set('y', v)} /></Field>
        <Field label="W"><NumberInput value={el.w} min={0} onChange={(v) => v != null && set('w', Math.max(0, v))} /></Field>
        <Field label="H"><NumberInput value={el.h} min={0} onChange={(v) => v != null && set('h', Math.max(0, v))} /></Field>
        <Field label="Rotation"><NumberInput value={el.rotation ?? 0} onChange={(v) => set('rotation', v || undefined)} /></Field>
        <Field label="Opacity %">
          <NumberInput value={Math.round((el.opacity ?? 1) * 100)} min={0} max={100} onChange={(v) => set('opacity', v == null || v >= 100 ? undefined : Math.max(0, v) / 100)} />
        </Field>
      </Grid2>
      <div className="flex flex-wrap items-center gap-1.5">
        <Btn small active={!el.hidden} onClick={() => set('hidden', el.hidden ? undefined : true)}>{el.hidden ? 'Hidden' : 'Visible'}</Btn>
        <Btn small active={!!el.locked} onClick={() => set('locked', el.locked ? undefined : true)}>{el.locked ? 'Locked' : 'Unlocked'}</Btn>
        <Btn small active={!!el.lockAspect} title="Keep this layer's proportions when it is resized (Shift while dragging does the same once)" onClick={() => set('lockAspect', el.lockAspect ? undefined : true)}>{el.lockAspect ? 'Proportions locked' : 'Free resize'}</Btn>
        <span className="ml-auto text-[10px] text-slate-500">Order</span>
        <Btn small title="Send to back" onClick={() => onReorder('back')}>⤓</Btn>
        <Btn small title="Backward" onClick={() => onReorder(-1)}>▼</Btn>
        <Btn small title="Forward" onClick={() => onReorder(1)}>▲</Btn>
        <Btn small title="Bring to front" onClick={() => onReorder('front')}>⤒</Btn>
      </div>
    </SectionWrap>
  );
}

// ── text ────────────────────────────────────────────────────────────────────

/** "Text" (a text layer) / "Text inside" (a shape). `bindingRow`: the old shell's text binding (Data tab in the new shell). */
export function TextSection({ el, set, setStyle, edit, fontLibrary, bindingRow, showColor = true }: {
  el: LayoutElement; set: SetField; setStyle: SetStyle; edit: Edit; fontLibrary: FontLibrary;
  bindingRow?: React.ReactNode;
  /** The new shell shows the colour in its own Colour card. */
  showColor?: boolean;
}) {
  const s = el.style || {};
  const isText = TEXT_TYPES.has(el.type);
  const problems = useMemo(() => tokenProblems(el.text || '').slice(0, 3), [el.text]);
  return (
    <SectionWrap title={isText ? 'Text' : 'Text inside'} help={isText ? 'text' : 'shapeText'}>
      {!isText && (
        <>
          <OldShellOnly>{bindingRow}</OldShellOnly>
          <ProRow><Field label="Inner spacing"><NumberInput value={num(s.padding)} min={0} onChange={(v) => setStyle('padding', v)} /></Field></ProRow>
        </>
      )}
      <Field label="Content" hint={el.bind?.text ? 'Connected to data — this typed text is used only if you disconnect it' : "Mix words and data with {{…}}, e.g. {{item.teamTag}} WIPED or {{ item.isFiring ? '•' : rank }}"}>
        <textarea
          className="min-h-[52px] w-full rounded border border-white/10 bg-black/40 px-2 py-1 text-xs text-slate-100 outline-none focus:border-amber-400/60"
          value={el.text ?? ''}
          // A shape keeps an empty text while it is being retyped (Remove text takes it out).
          onChange={(e) => (isText ? set('text', e.target.value.slice(0, 2000) || undefined) : edit('text', (x) => ({ ...x, text: e.target.value.slice(0, 2000) })))}
          onKeyDown={(e) => e.stopPropagation()}
        />
        {problems.map((p, i) => (
          <span key={i} className="text-[10px] normal-case text-amber-200" data-testid="text-expr-problem">{p.token.length > 30 ? `${p.token.slice(0, 28)}…}}` : p.token}: {p.message}</span>
        ))}
      </Field>
      <Field label="Font">
        {isRef(s.fontFamily)
          ? <div className="flex items-center gap-1"><span className="flex-1 truncate font-mono text-[10px] text-sky-200">{s.fontFamily.ref}</span><Btn small onClick={() => setStyle('fontFamily', undefined)}>✕</Btn></div>
          : <FontPicker value={typeof s.fontFamily === 'string' ? s.fontFamily : ''} emptyLabel="default" library={fontLibrary} onChange={(v) => setStyle('fontFamily', v)} />}
      </Field>
      <Grid2>
        <Field label="Size"><NumberInput value={num(s.fontSize)} min={1} onChange={(v) => setStyle('fontSize', v)} /></Field>
        <Field label="Weight"><Select value={s.fontWeight != null ? String(s.fontWeight) : undefined} allowEmpty="normal" options={['300', '400', '500', '600', '700', '800', '900']} onChange={(v) => setStyle('fontWeight', v ? Number(v) : undefined)} /></Field>
        <Field label="Align"><Select value={typeof s.align === 'string' ? s.align : undefined} allowEmpty="left" options={['left', 'center', 'right']} onChange={(v) => setStyle('align', v)} /></Field>
        <ProRow>
          <Field label="V-align"><Select value={typeof s.valign === 'string' ? s.valign : undefined} allowEmpty="middle" options={['top', 'middle', 'bottom']} onChange={(v) => setStyle('valign', v)} /></Field>
          <Field label="Line height"><NumberInput value={num(s.lineHeight)} step={0.1} onChange={(v) => setStyle('lineHeight', v)} /></Field>
          <Field label="Letter spacing"><NumberInput value={num(s.letterSpacing)} step={0.5} onChange={(v) => setStyle('letterSpacing', v)} /></Field>
          <Field label="Case"><Select value={typeof s.textTransform === 'string' ? s.textTransform : undefined} allowEmpty="as typed" options={['uppercase', 'lowercase', 'capitalize']} onChange={(v) => setStyle('textTransform', v)} /></Field>
        </ProRow>
      </Grid2>
      {showColor && <StyleColor label="Color" value={s.color} onChange={(v) => setStyle('color', v)} />}
      {!isText && <Btn small danger data-testid="remove-shape-text" onClick={() => edit('text', removeShapeText, 'Remove text')}>Remove text</Btn>}
    </SectionWrap>
  );
}

// ── bar / icon ──────────────────────────────────────────────────────────────

export function BarSection({ el, set, setStyle }: { el: LayoutElement; set: SetField; setStyle: SetStyle }) {
  const s = el.style || {};
  return (
    <SectionWrap title="Bar" help="bar">
      <StyleColor label="Track" value={s.fill} onChange={(v) => setStyle('fill', v)} />
      <StyleColor label="Bar color" value={s.color} onChange={(v) => setStyle('color', v)} />
      <Grid2>
        <Field label="Radius"><NumberInput value={num(s.radius)} min={0} onChange={(v) => setStyle('radius', v)} /></Field>
        <Field label="Max"><NumberInput value={el.max} min={1} onChange={(v) => set('max', v && v > 0 ? v : undefined)} /></Field>
      </Grid2>
    </SectionWrap>
  );
}

export function IconSection({ el, set, setStyle }: { el: LayoutElement; set: SetField; setStyle: SetStyle }) {
  const s = el.style || {};
  return (
    <SectionWrap title="Icon" help="icon">
      <Field label="Icon"><Select value={el.icon} options={iconNames()} onChange={(v) => set('icon', v)} /></Field>
      <StyleColor label="Color" value={s.color} onChange={(v) => setStyle('color', v)} />
    </SectionWrap>
  );
}

// ── HTML + CSS / code layers ────────────────────────────────────────────────

export function CssLayerSection({ el, disabled, onEdit }: { el: LayoutElement; disabled?: boolean; onEdit?(): void }) {
  return (
    <SectionWrap title="HTML + CSS">
      <div className="flex flex-col gap-1.5 text-[11px] text-slate-400">
        <span>{(el.css?.html || '').length.toLocaleString()} characters of HTML · {(el.css?.css || '').length.toLocaleString()} of CSS</span>
        <Btn small disabled={disabled || !onEdit} onClick={() => onEdit?.()} data-testid="edit-css-layer">Edit HTML / CSS…</Btn>
      </div>
    </SectionWrap>
  );
}

export function CodeLayerSection({ el, disabled, onEdit }: { el: LayoutElement; disabled?: boolean; onEdit?(): void }) {
  return (
    <SectionWrap title="Code">
      <div className="flex flex-col gap-1.5 text-[11px] text-slate-400">
        <span>{(el.code?.lang || 'tsx').toUpperCase()} · {(el.code?.source || '').length.toLocaleString()} characters{el.code?.compiledJs || el.code?.html ? '' : ' · not compiled'}</span>
        <CodeRunLine id={el.id} />
        <span className="text-slate-500">Runs in a sandbox: no network, no access to the page.</span>
        <Btn small disabled={disabled || !onEdit} onClick={() => onEdit?.()} data-testid="edit-code-layer">Edit code…</Btn>
      </div>
    </SectionWrap>
  );
}

/** What the code layer is doing on the canvas right now (code/layerStatus.ts). */
export function CodeRunLine({ id }: { id: string }) {
  const st = useCodeStatus(id);
  if (!st) return null;
  const bad = ['error', 'empty', 'outside', 'stalled'].includes(st.state);
  return (
    <div className={bad ? 'text-amber-200' : st.state === 'running' ? 'text-emerald-300' : 'text-slate-400'} data-testid="code-run-line">
      {describeStatus(st)}
      {bad && st.hint && <div className="text-slate-400">→ {st.hint}</div>}
    </div>
  );
}

// ── built-in graphic: theme / view + recolor filter ──────────────────────────

const FILTER_FNS = [
  { key: 'hue-rotate', label: 'Hue', unit: 'deg', min: -180, max: 180, def: 0 },
  { key: 'saturate', label: 'Saturation', unit: '%', min: 0, max: 300, def: 100 },
  { key: 'brightness', label: 'Brightness', unit: '%', min: 0, max: 300, def: 100 },
  { key: 'contrast', label: 'Contrast', unit: '%', min: 0, max: 300, def: 100 },
  { key: 'grayscale', label: 'Grayscale', unit: '%', min: 0, max: 100, def: 0 },
] as const;

/** "hue-rotate(40deg) saturate(120%)" -> { 'hue-rotate': 40, saturate: 120 } */
export function parseFilter(f: string | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  const re = /([a-z-]+)\((-?\d+(?:\.\d+)?)(deg|%|px)?\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(f || ''))) out[m[1]] = Number(m[2]);
  return out;
}

export function composeFilter(values: Record<string, number>): string | undefined {
  const parts = FILTER_FNS.filter((fn) => values[fn.key] != null && values[fn.key] !== fn.def).map((fn) => `${fn.key}(${values[fn.key]}${fn.unit})`);
  return parts.length ? parts.join(' ') : undefined;
}

const MAP_PICTURES = [{ value: 'auto', label: 'Map of the match' }, { value: 'erangle', label: 'Erangel' }, { value: 'miramar', label: 'Miramar' }, { value: 'rondo', label: 'Rondo' }];
const MAP_FOLLOWS = [{ value: 'none', label: 'Whole map' }, { value: 'zone', label: 'Follow the safe zone' }, { value: 'observed', label: 'Follow the observed player' }];

export function MapSection({ el, onChange }: { el: LayoutElement; onChange(patch: NonNullable<LayoutElement['map']>): void }) {
  const m = el.map || {};
  const toggle = (key: 'showZone' | 'showNames' | 'showDead', label: string, on: boolean) => (
    <label className="flex items-center gap-2 text-[11px] text-slate-300">
      <input type="checkbox" checked={on} onChange={(e) => onChange({ [key]: e.target.checked })} className="accent-amber-400" />
      {label}
    </label>
  );
  return (
    <SectionWrap title="Map" help="map" right={<span className="text-[9px] text-slate-500">desktop app</span>}>
      <Grid2>
        <Field label="Picture">
          <Select value={m.mapId || 'auto'} options={MAP_PICTURES} onChange={(v) => v && onChange({ mapId: v as any })} />
        </Field>
        <Field label="View">
          <Select value={m.follow || 'none'} options={MAP_FOLLOWS} onChange={(v) => v && onChange({ follow: v as any })} />
        </Field>
        <Field label="Dot size">
          <NumberInput value={m.dotSize ?? 14} min={1} max={200} onChange={(v) => onChange({ dotSize: Math.min(200, Math.max(1, v || 14)) })} />
        </Field>
        {m.follow === 'observed' && (
          <Field label="Zoom">
            <NumberInput value={m.zoom ?? 6} min={1} max={40} onChange={(v) => onChange({ zoom: Math.min(40, Math.max(1, v || 6)) })} />
          </Field>
        )}
      </Grid2>
      {toggle('showZone', 'Show the safe zone', m.showZone !== false)}
      {toggle('showNames', 'Show player names', m.showNames === true)}
      {toggle('showDead', 'Show dead players', m.showDead === true)}
      <div className="text-[10px] text-slate-500">Runs in the desktop app on the game's own position feed. Here it shows sample players; the map picture only loads in the desktop app.</div>
    </SectionWrap>
  );
}

export function BuiltinSection({ el, onChange }: { el: LayoutElement; onChange(patch: Partial<LayoutElement>): void }) {
  const all = useMemo(() => builtinGraphics(), []);
  // The theme list offers only the themes an admin allowed this account (plus the one this layer already uses).
  const { isAllowed } = useAllowedThemes();
  const allThemes = Array.from(new Set(all.map((g) => g.theme)));
  const ref = el.builtin || { theme: allThemes.find(isAllowed) || 'Theme1', view: 'lower' };
  const themes = allThemes.filter((t) => isAllowed(t) || t === ref.theme);
  const views = all.filter((g) => g.theme === ref.theme);
  const f = parseFilter(el.filter);
  const setF = (k: string, v: number) => onChange({ filter: composeFilter({ ...f, [k]: v }) });
  return (
    <SectionWrap title="Built-in graphic" help="builtin" right={<span className="text-[9px] text-slate-500">live</span>}>
      <Grid2>
        <Field label="Theme">
          <Select value={ref.theme} options={themes} onChange={(t) => {
            if (!t) return;
            const view = all.some((g) => g.theme === t && g.view === ref.view) ? ref.view : (all.find((g) => g.theme === t)?.view ?? ref.view);
            onChange({ builtin: { theme: t, view } });
          }} />
        </Field>
        <Field label="Graphic">
          <Select value={ref.view} options={views.map((g) => ({ value: g.view, label: g.label }))} onChange={(v) => v && onChange({ builtin: { ...ref, view: v } })} />
        </Field>
      </Grid2>
      <ProRow>
        {FILTER_FNS.map((fn) => (
          <Field key={fn.key} label={`${fn.label} ${f[fn.key] ?? fn.def}${fn.unit === 'deg' ? '°' : '%'}`}>
            <input type="range" min={fn.min} max={fn.max} value={f[fn.key] ?? fn.def} onChange={(e) => setF(fn.key, Number(e.target.value))} className="accent-amber-400" />
          </Field>
        ))}
        {el.filter && <Btn small onClick={() => onChange({ filter: undefined })}>Reset colors</Btn>}
      </ProRow>
      <div className="text-[10px] text-slate-500">Runs the theme’s own logic (recalls, kills, eliminations). Use Effects, Mask and Timeline to style and animate it.</div>
    </SectionWrap>
  );
}

// ── list (repeater) ─────────────────────────────────────────────────────────

/** The sort picker comes from the DataLink (the Inspector's DataPicker button with this layer's scope). */
export function RepeaterSection({ r, onChange, onAddEmptyState }: { r: RepeaterConfig; onChange(r: RepeaterConfig): void; onAddEmptyState?(): void }) {
  const link = useDataLink();
  const upd = (patch: Partial<RepeaterConfig>) => {
    const next = { ...r, ...patch } as any;
    Object.keys(patch).forEach((k) => { if ((patch as any)[k] === undefined) delete next[k]; });
    onChange(next);
  };
  return (
    <SectionWrap title="List (repeater)" help="repeater">
      <Field label="Source"><Select<RepeaterSource> value={r.source} options={REPEATER_SOURCES as RepeaterSource[]} onChange={(v) => v && upd({ source: v })} /></Field>
      <Grid2>
        <Field label="Limit"><NumberInput value={r.limit} min={1} max={100} onChange={(v) => v && upd({ limit: Math.max(1, v) })} /></Field>
        <ProRow><Field label="Offset"><NumberInput value={r.offset} min={0} onChange={(v) => upd({ offset: v || undefined })} /></Field></ProRow>
        <Field label="Direction"><Select value={r.direction} options={['column', 'row', 'grid']} onChange={(v) => v && upd({ direction: v as RepeaterConfig['direction'] })} /></Field>
        {r.direction === 'grid' && <Field label="Columns"><NumberInput value={r.columns} min={1} max={50} onChange={(v) => upd({ columns: v })} /></Field>}
        <Field label="Gap"><NumberInput value={r.gap} min={0} onChange={(v) => upd({ gap: v })} /></Field>
        <ProRow>
          <Field label="Item W"><NumberInput value={r.itemWidth} min={0} onChange={(v) => upd({ itemWidth: v })} /></Field>
          <Field label="Item H"><NumberInput value={r.itemHeight} min={0} onChange={(v) => upd({ itemHeight: v })} /></Field>
        </ProRow>
      </Grid2>
      <ProRow>
        <div className="flex items-center gap-1">
          <span className="flex-1 truncate font-mono text-[11px] text-slate-300">{r.sort ? `sort ${r.sort.path} ${r.sort.dir}` : 'source order'}</span>
          {link?.picker(r.sort?.path, (p) => upd({ sort: { path: p, dir: r.sort?.dir || 'desc' } }), 'Sort by')}
          {r.sort && <Btn small onClick={() => upd({ sort: { ...r.sort!, dir: r.sort!.dir === 'asc' ? 'desc' : 'asc' } })}>{r.sort.dir}</Btn>}
          {r.sort && <Btn small danger onClick={() => upd({ sort: undefined })}>✕</Btn>}
        </div>
        <div className="text-[10px] text-slate-500">Sort paths are relative to each item, e.g. <span className="font-mono">item.totalPoints</span>.</div>
        <Field label="Rows past the box" hint="“Limit” is the most rows ever drawn; this is what happens to rows that do not fit the list's own box">
          <Select value={r.overflow || 'visible'} options={[{ value: 'visible', label: 'Show them (run past the box)' }, { value: 'clip', label: 'Cut them off' }]} onChange={(v) => upd({ overflow: v === 'clip' ? 'clip' : undefined })} />
        </Field>
        {onAddEmptyState && !r.source.startsWith('item.') && (
          <div className="flex items-center gap-2">
            <Btn small onClick={onAddEmptyState} title="Adds a text layer in the same place that only shows while the list has no rows">+ Empty-state layer</Btn>
            <span className="text-[10px] text-slate-500">Shown when the list has nothing to draw.</span>
          </div>
        )}
      </ProRow>
    </SectionWrap>
  );
}

// ── attach text / text inside a shape ───────────────────────────────────────

/** Ready-made text (its player or team, "DEAD"…) attached to this layer (textPresets.ts). */
export function AttachTextSection({ getDoc, el, exec, onSelect, disabled }: { getDoc(): LayoutDocument; el: LayoutElement; exec(cmd: Command | null): void; onSelect(ids: string[]): void; disabled?: boolean }) {
  return (
    <SectionWrap title="Attach text" help="shapeText">
      <div className="text-[10px] text-slate-500">Put ready-made text on this layer — its player or team, the event’s player, “DEAD”, “RECALLED”… It moves with the layer.</div>
      <ToolbarMenu
        label="Attach ready-made text"
        testId="inspector-attach-text"
        items={presetMenu(presetsFor(getDoc(), el.id), (preset) => {
          const r = attachTextCmd(getDoc(), el.id, preset);
          if (r) { exec(r.cmd); onSelect([r.selectId]); }
        }, disabled || !!el.locked)}
      />
    </SectionWrap>
  );
}

/** A shape with no text yet: add some, or (old shell) connect it to data. */
export function AddShapeTextSection({ edit }: { edit: Edit }) {
  const link = useDataLink();
  return (
    <SectionWrap title="Text inside" help="shapeText">
      <div className="text-[10px] text-slate-500">Write text inside this shape, or connect it to live data (a team name, kills…).</div>
      <div className="flex gap-1.5">
        <Btn small data-testid="add-shape-text" onClick={() => edit('text', (e) => addShapeText(e), 'Add text')}>+ Add text</Btn>
        <OldShellOnly>
          {link?.picker(undefined, (p) => edit('text', (e) => { const t = addShapeText(e); delete t.text; return { ...t, bind: { ...(t.bind || {}), text: { path: p } } }; }, 'Connect text'), 'Connect text to data')}
        </OldShellOnly>
      </div>
      <div className="text-[10px] text-slate-500">Tip: double-click the shape on the canvas to type in it.</div>
    </SectionWrap>
  );
}
