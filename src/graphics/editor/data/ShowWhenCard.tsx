// "Only show when…" for the new shell's Data tab, in plain words:
//   Show this layer only when [ Eliminated? ▾ ] of [ each team (this row) ▾ ] [ is yes ▾ ]
// It writes the same single-rule `visibleWhen` the Inspector's ConditionEditor writes
// (Edit visibleWhen, merge key insp:<id>:visibleWhen). A compound rule, or a path the
// registry cannot name, is edited with the raw ConditionEditor, as before.

import React, { memo, useMemo, useState } from 'react';
import type { Condition, LayoutDocument, Operator } from '../../schema/layoutTypes.ts';
import { evaluateCondition } from '../../bindings/index.ts';
import { editElements, type Command } from '../store.ts';
import { Btn, Section, cx } from '../ui.tsx';
import { useDesignerActions, useDesignerReadOnly, useDesignerSelection, useDocSelector, useElement } from '../shell/DesignerContext.tsx';
import { useUiMode } from '../shell/uiMode.ts';
import { ConditionEditor } from './bindingFields.tsx';
import { compose, contextFor, fieldsFor, parse, targetById, targetsFor, type FieldDef } from './fieldRegistry.ts';
import { useElementScope } from './useElementScope.ts';

/** Same write as the Inspector's set('visibleWhen', c). */
export function setVisibleWhenCmd(doc: LayoutDocument, id: string, cond: Condition | undefined): Command | null {
  return editElements(doc, [id], (e) => {
    const next = { ...e, visibleWhen: cond };
    if (cond === undefined) delete (next as { visibleWhen?: unknown }).visibleWhen;
    return next;
  }, 'Edit visibleWhen', `insp:${id}:visibleWhen`);
}

const OPS: Array<{ op: Operator; label: string; value?: unknown; needsValue?: boolean; kinds?: string[] }> = [
  { op: 'equals', label: 'is yes', value: true, kinds: ['boolean'] },
  { op: 'equals', label: 'is no', value: false, kinds: ['boolean'] },
  { op: 'exists', label: 'has a value' },
  { op: 'notExists', label: 'is empty' },
  { op: 'equals', label: 'is', needsValue: true },
  { op: 'notEquals', label: 'is not', needsValue: true },
  { op: 'greaterThan', label: 'is more than', needsValue: true, kinds: ['number'] },
  { op: 'lessThan', label: 'is less than', needsValue: true, kinds: ['number'] },
  { op: 'contains', label: 'contains', needsValue: true, kinds: ['text'] },
];

const opKey = (o: { op: Operator; value?: unknown; needsValue?: boolean }) => (o.needsValue ? o.op : `${o.op}:${String(o.value ?? '')}`);
const parseValue = (v: string): unknown => (v === 'true' ? true : v === 'false' ? false : v !== '' && !isNaN(Number(v)) ? Number(v) : v);

export const ShowWhenCard = memo(function ShowWhenCard() {
  const selection = useDesignerSelection();
  const id = selection.length === 1 ? selection[0] : null;
  const el = useElement(id);
  const doc = useDocSelector((d) => d);
  const readOnly = useDesignerReadOnly();
  const ui = useUiMode();
  const actions = useDesignerActions();
  const scope = useElementScope(id);
  const ctx = useMemo(() => contextFor(doc, id), [doc, id]);
  const [raw, setRaw] = useState(false);
  const [draft, setDraft] = useState<{ target?: string; n?: number; field?: string }>({});
  if (!el) return null;

  const cond = el.visibleWhen;
  const rule = cond && 'path' in cond ? cond as { path: string; op: Operator; value?: unknown } : null;
  const parsed = rule ? parse(rule.path, ctx) : null;
  const d = readOnly || !!el.locked;
  const write = (c: Condition | undefined) => { if (!d) actions.exec(setVisibleWhenCmd(actions.getDoc(), el.id, c)); };
  const showsNow = cond ? evaluateCondition(cond, scope) : true;

  if ((cond && !parsed) || raw) {
    return (
      <Section title="Only show when…" help="showWhen">
        <ConditionEditor cond={cond} scope={scope} disabled={d} onChange={write} />
        {!cond || parsed ? <Btn small className="mt-1.5" onClick={() => setRaw(false)}>Plain words</Btn> : null}
      </Section>
    );
  }

  const mode = ui.isSimple ? 'simple' : 'pro';
  const targets = targetsFor(ctx, mode);
  const target = targetById(draft.target || parsed?.target.id || '') || targets[0];
  const n = draft.n ?? parsed?.n ?? 1;
  const fields = target ? fieldsFor(target, ctx, mode) : [];
  const field: FieldDef | undefined = (draft.field && fields.find((x) => x.id === draft.field)) || (parsed && parsed.target === target ? parsed.field : undefined);
  const ops = OPS.filter((o) => !o.kinds || (field && o.kinds.includes(field.kind)));
  const current = rule ? ops.find((o) => o.op === rule.op && (o.needsValue || Object.is(o.value, rule.value) || o.value === undefined)) : undefined;

  const commit = (f: FieldDef | undefined, op = current || ops[0], value: unknown = rule?.value) => {
    if (!f || !target) return;
    const path = compose(target, f, ctx, target.takesN ? n : undefined);
    if (!path || !op) return;
    const next: Condition = op.needsValue ? { path, op: op.op, value } as Condition : op.value !== undefined ? { path, op: op.op, value: op.value } as Condition : { path, op: op.op } as Condition;
    write(next);
    setDraft({});
  };

  return (
    <Section title="Only show when…" help="showWhen">
      <div className="flex flex-col gap-1.5 text-[11px] text-slate-300" data-testid="show-when-card">
        <select aria-label="Show only when field" className="h-7 rounded border border-white/10 bg-black/40 px-1 text-[11px] text-slate-100" disabled={d} value={field?.id || ''}
          onChange={(e) => { const f = fields.find((x) => x.id === e.target.value); setDraft((x) => ({ ...x, field: f?.id })); commit(f, OPS.filter((o) => !o.kinds || (f && o.kinds.includes(f.kind)))[0], undefined); }}>
          <option value="">{rule ? '— pick a field —' : 'Always shown (pick a field to add a rule)'}</option>
          {fields.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
        <div className="flex items-center gap-1.5">
          <span className="shrink-0">of</span>
          <select aria-label="Show only when target" className="h-7 min-w-0 flex-1 rounded border border-white/10 bg-black/40 px-1 text-[11px] text-slate-100" disabled={d} value={target?.id || ''}
            onChange={(e) => setDraft({ target: e.target.value, n })}>
            {targets.map((t) => <option key={t.id} value={t.id}>{t.label(ctx, t.takesN ? n : undefined).replace(/#\d+/, '#N')}</option>)}
          </select>
          {target?.takesN && (
            <input aria-label="Number" type="number" min={1} max={99} className="h-7 w-12 rounded border border-white/10 bg-black/40 px-1 text-[11px] text-slate-100" value={n} disabled={d}
              onChange={(e) => setDraft((x) => ({ ...x, target: target.id, n: Math.max(1, Math.min(99, Math.round(Number(e.target.value) || 1))) }))} onKeyDown={(e) => e.stopPropagation()} />
          )}
        </div>
        {rule && field && (
          <div className="flex items-center gap-1.5">
            <select aria-label="Condition" className="h-7 min-w-0 flex-1 rounded border border-white/10 bg-black/40 px-1 text-[11px] text-slate-100" disabled={d} value={current ? opKey(current) : ''}
              onChange={(e) => { const o = ops.find((x) => opKey(x) === e.target.value); if (o) commit(field, o, o.needsValue ? rule.value : undefined); }}>
              {!current && <option value="">{rule.op}</option>}
              {ops.map((o) => <option key={opKey(o)} value={opKey(o)}>{o.label}</option>)}
            </select>
            {current?.needsValue && (
              <input aria-label="Value" className="h-7 w-24 rounded border border-white/10 bg-black/40 px-1 text-[11px] text-slate-100" disabled={d} value={rule.value == null ? '' : String(rule.value)}
                onChange={(e) => write({ ...rule, value: parseValue(e.target.value) } as Condition)} onKeyDown={(e) => e.stopPropagation()} />
            )}
          </div>
        )}
        {rule && (
          <div className="flex items-center justify-between gap-2">
            <span className={cx('text-[10px]', showsNow ? 'text-emerald-300' : 'text-amber-200')} data-testid="show-when-now">{showsNow ? 'Shown right now' : 'Hidden right now'}</span>
            {!d && <Btn small danger onClick={() => write(undefined)}>Remove rule</Btn>}
          </div>
        )}
        {ui.isPro && <Btn small onClick={() => setRaw(true)}>Edit as data address</Btn>}
      </div>
    </Section>
  );
});
