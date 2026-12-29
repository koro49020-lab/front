// The new shell's other Data-tab panels:
//   BindingsPanel  (Pro)    every bindable property as the classic binding row (typed path,
//                           DataPicker, format / fallback / prefix / suffix)
//   AllFields      (Pro)    every field the data has, searchable; Bind or drag onto a layer
//   CheckData      (Simple) the design's connections and which ones need a look
//   DataSourceCard (Simple) Sample / Live and the live source, when nothing is selected
//   FieldChips     (Simple) draggable everyday fields for the Add dock
//
// Perf (P1/P2/P4): AllFields walks a category only while it is open (so the lazy
// derived views — fraggers, standings — are not computed for a closed one) and reads
// data at 1 Hz; CheckData resolves only while it is open, at 1 Hz, through the shared
// scope resolver; the binding rows use the 250 ms throttled scope.

import React, { memo, useMemo, useState } from 'react';
import type { BindableProp } from '../../schema/layoutTypes.ts';
import { isSafePath } from '../../schema/layoutSchema.js';
import type { BindingScope } from '../../bindings/index.ts';
import { KIND_LABEL, bindingsOf, propLabel, propsForKind, type ValueKind } from '../../bindings/compat.ts';
import { FIELD_CATEGORIES, listFields, previewValue, searchFields, type FieldEntry } from '../../bindings/fieldCatalog.ts';
import { DRAG_FIELD } from '../Canvas.tsx';
import { listConnections } from '../DataPanel.tsx';
import { flatten } from '../tree.ts';
import { Btn, Section, cx } from '../ui.tsx';
import {
  useDataSource, useDesigner, useDesignerActions, useDesignerReadOnly, useDesignerSelection, useDocSelector, useElement, shallowEqual,
} from '../shell/DesignerContext.tsx';
import { useUiMode } from '../shell/uiMode.ts';
import { BindingRow, bindablePropsFor } from './bindingFields.tsx';
import { connectFieldCmd, setBindingCmd } from './bindOps.ts';
import { compose, FIELDS, targetById } from './fieldRegistry.ts';
import { LiveSourcePickerView } from './LiveSourcePicker.tsx';
import { useElementScope } from './useElementScope.ts';

const SLOW_MS = 1000;

// ── Pro: classic binding rows ───────────────────────────────────────────────

export const BindingsPanel = memo(function BindingsPanel() {
  const selection = useDesignerSelection();
  const id = selection.length === 1 ? selection[0] : null;
  const el = useElement(id);
  const readOnly = useDesignerReadOnly();
  const actions = useDesignerActions();
  const scope = useElementScope(id);
  if (!el) return null;
  const setBind = (p: BindableProp, r: Parameters<typeof setBindingCmd>[3]) => { if (!readOnly) actions.exec(setBindingCmd(actions.getDoc(), el.id, p, r)); };
  return (
    <Section title="Data addresses" help="data">
      <div className="flex flex-col gap-2" data-testid="data-bindings">
        {bindablePropsFor(el.type).map((p) => <BindingRow key={p} prop={p} el={el} scope={scope} setBind={setBind} disabled={readOnly} />)}
        {scope.item !== undefined && <div className="text-[10px] text-slate-500">Inside a repeater: use <span className="font-mono text-slate-300">item.*</span>, <span className="font-mono text-slate-300">rank</span>, <span className="font-mono text-slate-300">index</span>.</div>}
        {scope.event !== undefined && <div className="text-[10px] text-slate-500">Event-driven: use <span className="font-mono text-slate-300">event.payload.*</span>.</div>}
      </div>
    </Section>
  );
});

// ── Pro: all fields ─────────────────────────────────────────────────────────

const KIND_CLASS: Record<ValueKind, string> = {
  text: 'bg-slate-500/20 text-slate-200', number: 'bg-sky-500/20 text-sky-200', boolean: 'bg-violet-500/20 text-violet-200',
  image: 'bg-emerald-500/20 text-emerald-200', color: 'bg-pink-500/20 text-pink-200', list: 'bg-amber-500/20 text-amber-200',
  object: 'bg-amber-500/20 text-amber-200', empty: 'bg-white/10 text-slate-400',
};

/** Only the roots of one category (so listFields walks nothing else). */
const rootsOf = (scope: BindingScope, roots: string[]): BindingScope => {
  const out: Record<string, unknown> = {};
  for (const r of roots) if ((scope as Record<string, unknown>)[r] !== undefined) out[r] = (scope as Record<string, unknown>)[r];
  return out as BindingScope;
};

function FieldRow({ f, onBind, disabled }: { f: FieldEntry; onBind?(f: FieldEntry): void; disabled?: boolean }) {
  const single = f.kind !== 'list' && f.kind !== 'object';
  return (
    <div
      data-field={f.path}
      draggable={single && !disabled}
      onDragStart={(e) => { e.dataTransfer.setData(DRAG_FIELD, f.path); e.dataTransfer.setData('text/plain', f.path); e.dataTransfer.effectAllowed = 'copy'; }}
      title={`${f.path}${f.description ? `\n${f.description}` : ''}`}
      className="flex items-center gap-1.5 rounded px-1.5 py-1 text-[11px] hover:bg-white/5"
    >
      <span className={cx('shrink-0 rounded px-1 text-[9px] font-semibold uppercase', KIND_CLASS[f.kind])}>{KIND_LABEL[f.kind]}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-mono text-slate-200">{f.label}</span>
        {f.description && <span className="block truncate text-[10px] text-slate-500">{f.description}</span>}
      </span>
      <span className="max-w-[72px] shrink-0 truncate font-mono text-[10px] text-slate-500">{previewValue(f.value, 14)}</span>
      {onBind && single && !disabled && <Btn small onClick={() => onBind(f)} aria-label={`Bind ${f.path}`}>Bind</Btn>}
    </div>
  );
}

export const AllFields = memo(function AllFields() {
  const selection = useDesignerSelection();
  const id = selection.length === 1 ? selection[0] : null;
  const el = useElement(id);
  const readOnly = useDesignerReadOnly();
  const actions = useDesignerActions();
  const scope = useElementScope(id, SLOW_MS);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const searching = query.trim() !== '';
  const found = useMemo(() => (searching ? searchFields(listFields(scope), query) : []), [searching, scope, query]);
  const bind = el && !readOnly ? (f: FieldEntry) => {
    if (!isSafePath(f.path)) return;
    const p = propsForKind(bindablePropsFor(el.type), f.kind)[0];
    if (p) actions.exec(connectFieldCmd(actions.getDoc(), el.id, p, f.path));
  } : undefined;
  return (
    <Section title="All fields" help="dataPanel">
      <div data-testid="all-fields">
        <input
          type="search"
          aria-label="Search data fields"
          placeholder="Search: team name, kills, logo…"
          className="w-full rounded border border-white/10 bg-black/40 px-2 py-1 text-[11px] text-slate-100 outline-none focus:border-amber-400/60"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') setQuery(''); }}
        />
        <div className="mt-1 max-h-[420px] overflow-auto">
          {searching
            ? <>{found.slice(0, 200).map((f) => <FieldRow key={f.path} f={f} onBind={bind} disabled={readOnly} />)}
              {found.length === 0 && <div className="px-2 py-3 text-[11px] text-slate-500">No field matches “{query}”.</div>}
              {found.length > 200 && <div className="px-2 py-1 text-[10px] text-slate-500">{found.length - 200} more: type more to narrow it down.</div>}</>
            : FIELD_CATEGORIES.map((cat) => {
              if (!cat.roots.some((r) => (scope as Record<string, unknown>)[r] !== undefined)) return null;
              const isOpen = open[cat.id] ?? (cat.id === 'row' || cat.id === 'event');
              return (
                <div key={cat.id} data-category={cat.id}>
                  <button type="button" aria-expanded={isOpen} title={cat.hint} onClick={() => setOpen((o) => ({ ...o, [cat.id]: !isOpen }))} className="flex w-full items-center gap-1 rounded px-1.5 py-1 text-left text-[11px] font-medium text-slate-200 hover:bg-white/5">
                    <span className="w-3 text-slate-500">{isOpen ? '▾' : '▸'}</span>
                    <span className="flex-1">{cat.label}</span>
                  </button>
                  {isOpen && <CategoryFields scope={scope} roots={cat.roots} onBind={bind} disabled={readOnly} />}
                </div>
              );
            })}
        </div>
      </div>
    </Section>
  );
});

function CategoryFields({ scope, roots, onBind, disabled }: { scope: BindingScope; roots: string[]; onBind?(f: FieldEntry): void; disabled?: boolean }) {
  const sub = rootsOf(scope, roots);
  // Recomputed only when one of this category's roots changes (tournament / round stay put).
  const key = roots.map((r) => (sub as Record<string, unknown>)[r]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const list = useMemo(() => listFields(sub), key);
  return (
    <div className="pl-3">
      {list.slice(0, 300).map((f) => <FieldRow key={f.path} f={f} onBind={onBind} disabled={disabled} />)}
      {list.length > 300 && <div className="px-2 py-1 text-[10px] text-slate-500">{list.length - 300} more: search to find them.</div>}
    </div>
  );
}

// ── Simple: check data ──────────────────────────────────────────────────────

const STATUS_DOT = { ok: 'bg-emerald-400', missing: 'bg-amber-400', warning: 'bg-amber-400', error: 'bg-red-400' } as const;

export const CheckData = memo(function CheckData() {
  const count = useDocSelector((d) => flatten(d.elements).reduce((n, { el }) => n + bindingsOf(el).length, 0));
  const [open, setOpen] = useState(false);
  return (
    <Section title="Check data" help="dataPanel">
      <button type="button" className="w-full text-left text-[11px] text-slate-300 hover:text-slate-100" aria-expanded={open} onClick={() => setOpen(!open)} data-testid="check-data-toggle">
        {open ? '▾' : '▸'} {count ? `${count} connection${count === 1 ? '' : 's'} in this design` : 'Nothing in this design is connected to data yet.'}
      </button>
      {open && count > 0 && <ConnectionList />}
    </Section>
  );
});

function ConnectionList() {
  const data = useDesigner((s) => ({ doc: s.doc, state: s.engineState, lastEvents: s.lastEvents, feed: s.feed, selected: s.selection.length === 1 ? s.selection[0] : null, mode: s.mode }), { isEqual: shallowEqual, throttleMs: SLOW_MS });
  const actions = useDesignerActions();
  const list = useMemo(() => listConnections(data.doc, data.state, data.lastEvents, data.feed), [data.doc, data.state, data.lastEvents, data.feed]);
  const bad = list.filter((c) => c.status !== 'ok').length;
  return (
    <div className="mt-1.5" data-testid="connections">
      {bad > 0 && <div className="mb-1 text-[10px] text-amber-200">{bad} to check</div>}
      {list.map((c) => (
        <button key={`${c.elementId}:${c.prop}`} type="button" data-connection={c.status} onClick={() => actions.select([c.elementId])}
          className={cx('mb-1 block w-full rounded border p-1.5 text-left hover:bg-white/5', data.selected === c.elementId ? 'border-amber-400/50' : 'border-white/5')}>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-200">
            <span className={cx('h-2 w-2 shrink-0 rounded-full', STATUS_DOT[c.status])} />
            <span className="min-w-0 flex-1 truncate">{c.layer}</span>
            <span className="shrink-0 text-[10px] text-slate-500">{propLabel(c.prop).replace(/^the /, '')}</span>
          </div>
          <div className={cx('text-[10px]', c.status === 'ok' ? 'text-slate-500' : c.status === 'error' ? 'text-red-300' : 'text-amber-200')}>{c.detail}</div>
        </button>
      ))}
      {data.mode === 'sim' && <div className="mt-1 text-[10px] text-slate-500">Checked against the simulation's sample data.</div>}
    </div>
  );
}

// ── Simple: data source (nothing selected) ─────────────────────────────────

export const DataSourceCard = memo(function DataSourceCard() {
  const ds = useDataSource();
  const readOnly = useDesignerReadOnly();
  const ui = useUiMode();
  return (
    <Section title="Where the data comes from" help="liveData">
      <div className="flex flex-col gap-1.5" data-testid="data-source-card">
        <div className="flex gap-1">
          <Btn small active={ds.mode === 'sim'} onClick={() => ds.setMode('sim')}>Sample</Btn>
          <Btn small active={ds.mode === 'live'} onClick={() => ds.setMode('live')}>Live</Btn>
        </div>
        {ds.mode === 'sim'
          ? <div className="text-[10px] text-slate-500">Sample data: a made-up match, not a real one.</div>
          : ds.defaults && <LiveSourcePickerView defaults={ds.defaults} onDefaults={ds.setDefaults} matchId={ds.previewMatchId} onMatch={ds.setPreviewMatchId} phase={ds.phase} readOnly={readOnly} showMatchMode={ui.isPro} />}
      </div>
    </Section>
  );
});

// ── Simple: everyday fields to drag (Add dock) ──────────────────────────────

const CHIPS: Array<[string, string, number?]> = [
  ['tournament', 'tournament.name'], ['tournament', 'tournament.logo'], ['round', 'round.name'],
  ['match', 'match.number'], ['match', 'match.map'], ['match', 'match.teamsAlive'], ['match', 'match.playersAlive'], ['match', 'match.totalKills'],
  ['topTeam', 'team.name'], ['killLeader', 'player.name'], ['killLeader', 'player.kills'], ['lastElim', 'team.name'],
];

export const FieldChips = memo(function FieldChips() {
  const readOnly = useDesignerReadOnly();
  const chips = useMemo(() => CHIPS.map(([t, fid]) => {
    const target = targetById(t)!;
    const field = FIELDS.find((x) => x.id === fid)!;
    const path = compose(target, field, {}, undefined)!;
    const label = t === 'tournament' || t === 'round' || t === 'match' ? field.label : `${field.label} · ${target.label({})}`;
    return { path, label };
  }), []);
  return (
    <div className="px-3 py-2" data-testid="field-chips">
      <div className="mb-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">Live data · drag onto a layer</div>
      <div className="flex flex-wrap gap-1">
        {chips.map((c) => (
          <span key={c.path} draggable={!readOnly} title={c.path}
            onDragStart={(e) => { e.dataTransfer.setData(DRAG_FIELD, c.path); e.dataTransfer.setData('text/plain', c.path); e.dataTransfer.effectAllowed = 'copy'; }}
            className="cursor-grab rounded border border-emerald-400/30 px-1.5 py-[1px] text-[10px] text-emerald-200 hover:bg-emerald-400/10">
            {c.label}
          </span>
        ))}
      </div>
    </div>
  );
});
