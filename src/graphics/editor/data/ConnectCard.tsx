// The Data tab's main card (new shell, Simple and Pro):
//   Show [ Team name ▾ ] for [ each team (this row) ▾ ]
//   Now: “Alpha Wolves”      ⚠ why it is empty      When empty, show: [ … ]
//
// Built on the field registry (fieldRegistry.ts). It writes exactly the `bind`
// entries the old UI writes (bindOps.ts): picking a field = connectFieldCmd (keeps
// format / fallback / prefix / suffix), the option inputs and Disconnect =
// setBindingCmd / patchBindingCmd. A path the registry cannot express is shown as
// "Custom data" and never rewritten. Live values come from a throttled scope
// (useElementScope), so an engine tick never re-renders the Inspector or this card
// more than 4x a second.

import React, { memo, useMemo, useState } from 'react';
import type { BindableProp, DataRef, FormatterName, LayoutElement } from '../../schema/layoutTypes.ts';
import { FORMATTERS } from '../../schema/layoutSchema.js';
import { explainBinding, resolveBinding, resolvePathDetailed, type BindingScope } from '../../bindings/index.ts';
import { bindingProblem, bindingsOf, propLabel, propsForKind, valueKind } from '../../bindings/compat.ts';
import { DRAG_FIELD } from '../Canvas.tsx';
import { Btn, Section, Select, TextInput, cx } from '../ui.tsx';
import { useDesignerActions, useDesignerReadOnly, useDesignerSelection, useDocSelector, useElement } from '../shell/DesignerContext.tsx';
import { useUiMode } from '../shell/uiMode.ts';
import { bindablePropsFor } from './bindingFields.tsx';
import { connectFieldCmd, patchBindingCmd, setBindingCmd } from './bindOps.ts';
import { compose, contextFor, fieldsFor, parse, targetById, targetsFor, type FieldDef, type TargetContext, type TargetDef } from './fieldRegistry.ts';
import { useElementScope } from './useElementScope.ts';

export const previewText = (v: unknown, max = 40): string => {
  if (v === undefined) return '—';
  if (v === null) return 'null';
  if (typeof v === 'object') return Array.isArray(v) ? `[${v.length}]` : '{…}';
  const s = String(v);
  return s.length > max ? `${s.slice(0, max)}…` : s;
};

const propTitle = (p: BindableProp) => { const s = propLabel(p).replace(/^the /, ''); return s.charAt(0).toUpperCase() + s.slice(1); };

/** The property a layer shows its data in by default (the first "single value" prop it has). */
export function primaryProp(type: string): BindableProp {
  const props = bindablePropsFor(type);
  return (['text', 'src', 'value'] as BindableProp[]).find((p) => props.includes(p)) || props[0];
}

const selCls = 'h-7 w-full min-w-0 rounded border border-white/10 bg-black/40 px-1 text-[11px] text-slate-100 outline-none focus:border-amber-400/60 disabled:opacity-60';

/** One connection: "Show [field] for [target]" for one property of the layer. */
export function ConnectRow({ el, prop, ctx, scope, simple, disabled, onRemoveDraft }: {
  el: LayoutElement; prop: BindableProp | null; ctx: TargetContext; scope: BindingScope; simple: boolean; disabled?: boolean;
  /** A draft row (nothing bound yet) can be dismissed. */
  onRemoveDraft?(): void;
}) {
  const actions = useDesignerActions();
  const ui = useUiMode();
  const ref: DataRef | undefined = prop ? el.bind?.[prop] : undefined;
  const parsed = useMemo(() => (ref ? parse(ref.path, ctx) : null), [ref, ctx]);
  const mode = simple ? 'simple' : 'pro';
  const targets = useMemo(() => {
    const list = targetsFor(ctx, mode);
    // A binding made in Pro on a Pro-only target stays editable in Simple.
    return parsed && !list.includes(parsed.target) ? [...list, parsed.target] : list;
  }, [ctx, mode, parsed]);
  const [draftTarget, setDraftTarget] = useState<{ id: string; n: number } | null>(null);
  const target: TargetDef | undefined = (draftTarget && targetById(draftTarget.id)) || parsed?.target || targets[0];
  const n = draftTarget?.n ?? parsed?.n ?? 1;
  const fields = useMemo(() => {
    if (!target) return [] as FieldDef[];
    const list = fieldsFor(target, ctx, mode);
    return parsed && parsed.target === target && !list.includes(parsed.field) ? [...list, parsed.field] : list;
  }, [target, ctx, mode, parsed]);
  const field = parsed && (!draftTarget || (draftTarget.id === parsed.target.id && draftTarget.n === (parsed.n ?? 1))) ? parsed.field : null;
  const candidates = bindablePropsFor(el.type);

  const exec = actions.exec;
  /** Pick `f` for the current target: connect (keeping the ref's options). */
  const pick = (f: FieldDef | undefined, t: TargetDef | undefined = target, nn = n) => {
    if (!f || !t || disabled) return;
    const path = compose(t, f, ctx, t.takesN ? nn : undefined);
    if (!path) return;
    let p = prop;
    if (!p) {
      const raw = resolvePathDetailed(scope, path);
      const k = raw.found && valueKind(raw.value) !== 'empty' ? valueKind(raw.value) : f.kind;
      p = propsForKind(candidates, k)[0] ?? null;
      if (!p) { actions.setBanner(`“${el.name || el.type}” has no property that ${f.label} can drive.`); return; }
    }
    exec(connectFieldCmd(actions.getDoc(), el.id, p, path));
    setDraftTarget(null);
  };
  const changeTarget = (id: string, nn = n) => {
    const t = targetById(id);
    if (!t) return;
    setDraftTarget({ id, n: nn });
    // Keep the same field when the new target has it: one step, nothing to re-pick.
    const same = field || parsed?.field;
    if (ref && same && compose(t, same, ctx, t.takesN ? nn : undefined)) pick(same, t, nn);
  };

  // ── a binding the registry cannot name ──
  if (ref && !parsed) {
    const now = resolveBinding(ref, scope);
    const why = explainBinding(scope, ref.path);
    return (
      <div className="rounded border border-white/10 bg-white/[0.02] p-2" data-connect-row={prop} data-connect-custom>
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{propTitle(prop!)} · custom data</span>
          {!disabled && <Btn small danger onClick={() => exec(setBindingCmd(actions.getDoc(), el.id, prop!, undefined))} title="Remove binding">Disconnect</Btn>}
        </div>
        <div className="truncate font-mono text-[10px] text-sky-200" title={ref.path}>{ref.path}</div>
        <div className={cx('mt-1 truncate text-[11px]', why.found ? 'text-emerald-300' : 'text-amber-300')}>Now: “{previewText(now)}”</div>
        {!why.found && why.message && <div className="mt-0.5 text-[10px] leading-snug text-amber-200/90" data-connect-why>{why.message}</div>}
        {simple && <Btn small className="mt-1.5" onClick={() => ui.setMode('pro')}>Edit in Pro</Btn>}
      </div>
    );
  }

  const live = ref ? resolveBinding(ref, scope) : undefined;
  const raw = ref ? resolvePathDetailed(scope, ref.path) : null;
  const why = ref ? explainBinding(scope, ref.path) : null;
  const problem = ref && prop && raw?.found ? bindingProblem(prop, raw.value, ref) : null;
  const dragPath = field && target ? compose(target, field, ctx, target.takesN ? n : undefined) : null;
  const update = (patch: Partial<DataRef>) => { if (prop && ref && !disabled) exec(patchBindingCmd(actions.getDoc(), el.id, prop, patch)); };

  return (
    <div className="rounded border border-white/10 bg-white/[0.02] p-2" data-connect-row={prop || 'new'}>
      <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
        <span className="shrink-0">Show</span>
        <select
          aria-label="Field to show"
          className={selCls}
          value={field?.id || ''}
          disabled={disabled || !target}
          onChange={(e) => pick(fields.find((x) => x.id === e.target.value))}
        >
          <option value="">{ref ? '— pick a field —' : 'Connect to live data…'}</option>
          {groupFields(fields).map(([group, list]) => (
            <optgroup key={group} label={group}>
              {list.map((x) => {
                const p = target ? compose(target, x, ctx, target.takesN ? n : undefined) : null;
                const r = p ? resolvePathDetailed(scope, p) : null;
                const empty = !r?.found || r.value === null || r.value === '' || r.value === undefined;
                return <option key={x.id} value={x.id}>{x.label}{empty ? ' (empty now)' : ` — ${previewText(r!.value, 18)}`}</option>;
              })}
            </optgroup>
          ))}
        </select>
        {dragPath && !disabled && (
          <span
            draggable
            role="button"
            aria-label={`Drag ${field!.label} onto a layer`}
            title="Drag onto any layer to show this there"
            className="cursor-grab select-none px-0.5 text-slate-500 hover:text-slate-200"
            onDragStart={(e) => { e.dataTransfer.setData(DRAG_FIELD, dragPath); e.dataTransfer.setData('text/plain', dragPath); e.dataTransfer.effectAllowed = 'copy'; }}
          >⠿</span>
        )}
      </div>
      <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-300">
        <span className="shrink-0">for</span>
        <select aria-label="Whose data" className={selCls} value={target?.id || ''} disabled={disabled} onChange={(e) => changeTarget(e.target.value)}>
          {targets.map((t) => <option key={t.id} value={t.id}>{t.label(ctx, t.takesN ? n : undefined).replace(/#\d+/, '#N')}</option>)}
        </select>
        {target?.takesN && (
          <input
            aria-label="Number"
            type="number"
            min={1}
            max={99}
            className="h-7 w-12 shrink-0 rounded border border-white/10 bg-black/40 px-1 text-[11px] text-slate-100 outline-none"
            value={n}
            disabled={disabled}
            onChange={(e) => { const v = Math.max(1, Math.min(99, Math.round(Number(e.target.value) || 1))); changeTarget(target.id, v); }}
            onKeyDown={(e) => e.stopPropagation()}
          />
        )}
      </div>

      {ref && prop && (
        <>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
            <span className={cx('min-w-0 truncate', why?.state === 'ok' ? 'text-emerald-300' : 'text-amber-300')} data-connect-now data-binding-state={why?.state}>
              Now: “{previewText(live)}”
            </span>
            <span className="shrink-0 text-[10px] text-slate-500" title={`Technical name: ${prop}`}>into {propTitle(prop)}</span>
          </div>
          {why && why.state !== 'ok' && why.message && <div className="mt-0.5 text-[10px] leading-snug text-amber-200/90" data-connect-why>⚠ {why.message}</div>}
          {problem && <div className={cx('mt-1 text-[10px]', problem.level === 'error' ? 'text-red-300' : 'text-amber-200')} data-connect-problem={problem.level}>{problem.message}</div>}
          <label className="mt-1.5 flex items-center gap-1.5 text-[10px] text-slate-400">
            <span className="shrink-0">When empty, show</span>
            <TextInput value={ref.fallback == null ? '' : String(ref.fallback)} placeholder="nothing" title="Shown while the field is empty or missing (fallback). A real 0 is shown as 0." disabled={disabled} onChange={(v) => update({ fallback: v === '' ? undefined : v })} />
          </label>
          <details className="mt-1 text-[10px] text-slate-400">
            <summary className="cursor-pointer select-none text-slate-500 hover:text-slate-300">More ▸</summary>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              <TextInput value={ref.prefix} placeholder="Text before" title="Added before the value (prefix)" disabled={disabled} onChange={(v) => update({ prefix: v || undefined })} />
              <TextInput value={ref.suffix} placeholder="Text after" title="Added after the value (suffix)" disabled={disabled} onChange={(v) => update({ suffix: v || undefined })} />
              <div className="col-span-2">
                <Select<FormatterName> value={ref.format} allowEmpty="Show as it is" options={FORMATTERS as FormatterName[]} onChange={(v) => update({ format: v })} />
              </div>
            </div>
          </details>
          {!disabled && (
            <div className="mt-1.5 flex justify-end">
              <Btn small danger onClick={() => exec(setBindingCmd(actions.getDoc(), el.id, prop, undefined))} data-testid="connect-disconnect">Disconnect</Btn>
            </div>
          )}
        </>
      )}
      {!ref && onRemoveDraft && <div className="mt-1 flex justify-end"><Btn small onClick={onRemoveDraft}>Cancel</Btn></div>}
    </div>
  );
}

function groupFields(fields: FieldDef[]): Array<[string, FieldDef[]]> {
  const out = new Map<string, FieldDef[]>();
  for (const x of fields) { const l = out.get(x.group) || []; l.push(x); out.set(x.group, l); }
  return Array.from(out.entries());
}

/** The whole card for the single selected layer. */
export const ConnectCard = memo(function ConnectCard() {
  const selection = useDesignerSelection();
  const id = selection.length === 1 ? selection[0] : null;
  const el = useElement(id);
  const doc = useDocSelector((d) => d);
  const readOnly = useDesignerReadOnly();
  const ui = useUiMode();
  const scope = useElementScope(id);
  // Where the layer sits (repeater rows, event): only changes with the document.
  const ctx = useMemo(() => contextFor(doc, id), [doc, id]);
  const [extra, setExtra] = useState<BindableProp[]>([]);
  const [draftOpen, setDraftOpen] = useState(true);

  if (!el) {
    return (
      <Section title="Show data" help="data">
        <div className="text-[11px] text-slate-400" data-testid="connect-empty">
          {selection.length > 1 ? 'Select one layer to connect it to live data.' : 'Select a layer, then Connect to live data: a team name, kills, a logo…'}
        </div>
      </Section>
    );
  }
  const candidates = bindablePropsFor(el.type);
  const bound = bindingsOf(el).map((b) => b.prop);
  const main = primaryProp(el.type);
  const rows: Array<BindableProp | null> = [...bound];
  if (!bound.length && draftOpen) rows.push(null); // "Show [field] for [target]" before anything is bound
  extra.filter((p) => !bound.includes(p)).forEach((p) => rows.push(p));
  const addable = candidates.filter((p) => !bound.includes(p) && !extra.includes(p));
  const simple = ui.isSimple;

  return (
    <Section title="Show data" help="data">
      <div className="flex flex-col gap-2" data-testid="connect-card">
        {rows.map((p, i) => (
          <ConnectRow
            key={`${el.id}:${p || 'new'}:${i}`}
            el={el}
            prop={p}
            ctx={ctx}
            scope={scope}
            simple={simple}
            disabled={readOnly || !!el.locked}
            onRemoveDraft={p === null ? undefined : () => setExtra((x) => x.filter((q) => q !== p))}
          />
        ))}
        {!bound.length && !draftOpen && <Btn small onClick={() => setDraftOpen(true)}>Connect to live data</Btn>}
        {!readOnly && addable.length > 0 && (bound.length > 0 || extra.length > 0) && (
          <select
            aria-label="Show more data"
            className={selCls}
            value=""
            onChange={(e) => { const p = e.target.value as BindableProp; if (p) setExtra((x) => [...x, p]); }}
          >
            <option value="">+ Show more data…</option>
            {addable.map((p) => <option key={p} value={p}>{propTitle(p)}</option>)}
          </select>
        )}
        {ctx.rowSource && <div className="text-[10px] text-slate-500">This layer repeats for every row of its list: “each … (this row)” shows that row’s own value.</div>}
        {main && !bound.includes(main) && bound.length > 0 && <div className="text-[10px] text-slate-500">{propTitle(main)} is typed by hand.</div>}
      </div>
    </Section>
  );
});
