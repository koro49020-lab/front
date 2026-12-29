// Binding fields shared by the Inspector (old shell) and the Data tab (new shell):
// which properties a layer type can bind, the DataPicker button, one binding row
// (path + format / fallback / prefix / suffix) and the single-rule condition editor.
//
// Moved from Inspector.tsx (owner ULTRON since W1); behaviour is identical — the
// Inspector re-exports these. They write the same `bind` DataRef the renderer
// resolves: there is no second binding system.

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { BindableProp, Condition, DataRef, FormatterName, LayoutElement, Operator } from '../../schema/layoutTypes.ts';
import { FORMATTERS, OPERATORS, isSafePath } from '../../schema/layoutSchema.js';
import { explainBinding, resolveBinding, resolvePathDetailed, type BindingScope } from '../../bindings/index.ts';
import { bindingProblem, propLabel } from '../../bindings/compat.ts';
import { DataPicker } from '../DataPicker.tsx';
import { Btn, Grid2, Select, TextInput, cx } from '../ui.tsx';

const TEXT_TYPES = new Set(['text']);
const SHAPE_TYPES = new Set(['rect', 'ellipse', 'line', 'polygon', 'path']);
const IMAGE_TYPES = new Set(['image', 'teamLogo', 'playerAvatar', 'flag', 'video']);
const BAR_TYPES = new Set(['progress', 'healthBar']);

const FRAME_TYPES = new Set(['rect', 'ellipse', 'polygon', 'path']);

/** Which bindable properties make sense for each element type. */
export function bindablePropsFor(type: string): BindableProp[] {
  if (TEXT_TYPES.has(type)) return ['text', 'color', 'visible', 'opacity'];
  if (IMAGE_TYPES.has(type)) return ['src', 'visible', 'opacity'];
  if (BAR_TYPES.has(type)) return ['value', 'max', 'color', 'fill', 'visible'];
  // A shape that can hold a picture: `src` is that picture (a player portrait in a hexagon…).
  // …and can hold its own text (a label inside the shape), which connects to data like a text layer.
  if (FRAME_TYPES.has(type)) return ['fill', 'stroke', 'src', 'text', 'color', 'visible', 'opacity'];
  if (SHAPE_TYPES.has(type)) return ['fill', 'stroke', 'visible', 'opacity'];
  if (type === 'icon') return ['color', 'visible', 'opacity'];
  return ['visible', 'opacity', 'x', 'y'];
}

/** Picker popover width; it is drawn in a portal so a scrolling panel can never clip it. */
const PICKER_W = 300;

export function PickerButton({ scope, value, onPick, label = 'Connect to live data' }: { scope: BindingScope; value?: string; onPick(p: string): void; label?: string }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; maxH: number } | null>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      const left = Math.max(8, Math.min(r.right - PICKER_W, window.innerWidth - PICKER_W - 8));
      const below = window.innerHeight - r.bottom - 12;
      // Not enough room underneath: open upwards instead.
      if (below < 240 && r.top > below) setPos({ left, top: Math.max(8, r.top - 4 - Math.min(420, r.top - 12)), maxH: Math.min(420, r.top - 12) });
      else setPos({ left, top: r.bottom + 4, maxH: Math.min(420, below) });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open]);
  return (
    <div className="relative" ref={anchor}>
      <Btn small onClick={() => setOpen(!open)} active={open}>{label}</Btn>
      {open && pos && createPortal(
        <div className="fixed z-[60] [&>div]:!max-h-[inherit]" style={{ left: pos.left, top: pos.top, width: PICKER_W, maxHeight: pos.maxH }}>
          <DataPicker
            scope={scope}
            value={value}
            onPick={(p) => { if (isSafePath(p)) { onPick(p); setOpen(false); } }}
            onClose={() => setOpen(false)}
          />
        </div>,
        document.body,
      )}
    </div>
  );
}

const preview = (v: unknown) => {
  if (v === undefined) return '—';
  if (v === null) return 'null';
  if (typeof v === 'object') return Array.isArray(v) ? `[${v.length}]` : '{…}';
  const s = String(v);
  return s.length > 40 ? `${s.slice(0, 40)}…` : s;
};

/** A bindable property as a short title: "Text", "Picture", "Bar value". */
const propTitle = (p: BindableProp) => { const s = propLabel(p).replace(/^the /, ''); return s.charAt(0).toUpperCase() + s.slice(1); };

export function BindingRow({ prop, el, scope, setBind, disabled }: { prop: BindableProp; el: LayoutElement; scope: BindingScope; setBind(p: BindableProp, r: DataRef | undefined): void; disabled?: boolean }) {
  const ref = el.bind?.[prop];
  const [draftPath, setDraftPath] = useState(ref?.path || '');
  useEffect(() => setDraftPath(ref?.path || ''), [ref?.path]);
  const live = ref ? resolveBinding(ref, scope) : undefined;
  const raw = ref ? resolvePathDetailed(scope, ref.path) : null;
  // Why it shows what it shows: no match picked, still loading, list too short… (bindings/explain.ts)
  const why = ref ? explainBinding(scope, ref.path) : null;
  const found = why?.state === 'ok';
  const hasFallback = ref?.fallback !== undefined && ref.fallback !== '';
  // Does what the field holds make sense for this property? (a list as text, a word as a width…)
  const problem = ref && raw?.found ? bindingProblem(prop, raw.value, ref) : null;
  const update = (patch: Partial<DataRef>) => {
    if (!ref) return;
    const next: DataRef = { ...ref, ...patch };
    (Object.keys(patch) as Array<keyof DataRef>).forEach((k) => { if (patch[k] === undefined || patch[k] === '') delete next[k]; });
    setBind(prop, next);
  };
  const commitPath = (p: string) => {
    if (!p) return setBind(prop, undefined);
    if (!isSafePath(p)) return; // rejected: stays in the input, shown red
    setBind(prop, { ...(ref || {}), path: p });
  };
  return (
    <div className="rounded border border-white/5 bg-white/[0.02] p-2" data-binding={prop}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400" title={`Technical name: ${prop}`}>{propTitle(prop)}</span>
        <div className="flex items-center gap-1">
          {!disabled && <PickerButton scope={scope} value={ref?.path} onPick={commitPath} label={ref ? 'Change' : 'Connect to live data'} />}
          {ref && !disabled && <Btn small danger onClick={() => setBind(prop, undefined)} title="Remove binding">✕</Btn>}
        </div>
      </div>
      <input
        aria-label={`${prop} binding path`}
        className={cx(
          'w-full rounded border bg-black/40 px-2 py-1 font-mono text-[11px] text-slate-100 outline-none',
          draftPath && !isSafePath(draftPath) ? 'border-red-500/60' : 'border-white/10 focus:border-amber-400/60'
        )}
        placeholder="not connected (or type a data address)"
        value={draftPath}
        disabled={disabled}
        onChange={(e) => setDraftPath(e.target.value)}
        onBlur={() => draftPath !== (ref?.path || '') && commitPath(draftPath)}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') commitPath(draftPath); }}
      />
      {draftPath && !isSafePath(draftPath) && <div className="mt-1 text-[10px] text-red-300">Not an allowed path</div>}
      {ref && (
        <>
          <div className={cx('mt-1 truncate font-mono text-[10px]', found ? 'text-emerald-300' : 'text-amber-300')} data-binding-state={why?.state}>
            {found ? `= ${preview(live)}` : hasFallback ? `shows “${preview(live)}” (text for missing data)` : 'shows nothing'}
          </div>
          {!found && why?.message && <div className="mt-0.5 text-[10px] leading-snug text-amber-200/90" data-binding-why>{why.message}</div>}
          {problem && <div className={cx('mt-1 text-[10px]', problem.level === 'error' ? 'text-red-300' : 'text-amber-200')} data-binding-problem={problem.level}>{problem.message}</div>}
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <Select<FormatterName>
              value={ref.format}
              allowEmpty="Show as it is"
              options={FORMATTERS as FormatterName[]}
              onChange={(v) => update({ format: v })}
            />
            <TextInput value={ref.fallback == null ? '' : String(ref.fallback)} placeholder="Text when data is missing" title="Shown while the field is empty or missing (fallback). A real 0 is shown as 0." onChange={(v) => update({ fallback: v === '' ? undefined : v })} />
            <TextInput value={ref.prefix} placeholder="Text before" title="Added before the value (prefix)" onChange={(v) => update({ prefix: v || undefined })} />
            <TextInput value={ref.suffix} placeholder="Text after" title="Added after the value (suffix)" onChange={(v) => update({ suffix: v || undefined })} />
          </div>
        </>
      )}
    </div>
  );
}

// ── visibility condition (single rule; compound conditions are shown read-only) ──

export function ConditionEditor({ cond, scope, onChange, disabled }: { cond: Condition | undefined; scope: BindingScope; onChange(c: Condition | undefined): void; disabled?: boolean }) {
  if (cond && !('path' in cond)) {
    return (
      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
        <span className="truncate font-mono">{JSON.stringify(cond).slice(0, 60)}</span>
        {!disabled && <Btn small danger onClick={() => onChange(undefined)}>Clear</Btn>}
      </div>
    );
  }
  const rule = cond as { path: string; op: Operator; value?: any } | undefined;
  const noValue = rule && (rule.op === 'exists' || rule.op === 'notExists');
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1">
        <span className="flex-1 truncate font-mono text-[11px] text-slate-300">{rule?.path || 'always visible'}</span>
        {!disabled && <PickerButton scope={scope} value={rule?.path} onPick={(p) => onChange({ path: p, op: rule?.op || 'exists', value: rule?.value })} label={rule ? 'Change' : 'Add rule'} />}
        {rule && !disabled && <Btn small danger onClick={() => onChange(undefined)}>✕</Btn>}
      </div>
      {rule && (
        <Grid2>
          <Select<Operator> value={rule.op} options={OPERATORS as Operator[]} onChange={(op) => op && onChange({ ...rule, op })} />
          {!noValue && (
            <TextInput
              value={rule.value == null ? '' : String(rule.value)}
              placeholder="value"
              onChange={(v) => onChange({ ...rule, value: v === 'true' ? true : v === 'false' ? false : v !== '' && !isNaN(Number(v)) ? Number(v) : v })}
            />
          )}
        </Grid2>
      )}
    </div>
  );
}
