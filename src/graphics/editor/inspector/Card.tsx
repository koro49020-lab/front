// New-shell Style card chrome and the hooks every card uses (simplify W1, owner FRIDAY).
//
// A card is a fold: title, Pro badge, ⓘ help, and a body that remembers whether it was
// open (localStorage `ss.designer.card.<id>`). Inside, the body is drawn with the
// new-shell InspectorChrome (bare sections, Simple hides <ProRow>, swatches store refs)
// and a DataLink whose scope is read when it is needed, not on every engine tick.
//
// Performance rule: a card reads only its own slices of DesignerContext —
// `useCardElement(id, { geometry: false })` ignores x / y / w / h / rotation, so a drag
// re-renders the Size card and nothing else; nothing here subscribes to engine data.

import React, { useMemo, useState } from 'react';
import type { ElementStyle, LayoutElement, StyleValue } from '../../schema/layoutTypes.ts';
import type { BindingScope } from '../../bindings/index.ts';
import { InfoButton } from '../Help.tsx';
import type { HelpTopic } from '../helpContent.ts';
import { DataLinkContext, type DataLink } from '../dataLink.tsx';
import { PickerButton } from '../data/bindingFields.tsx';
import { editElements } from '../store.ts';
import { cx } from '../ui.tsx';
import { elementById, useDesigner, useDesignerActions, useDesignerReadOnly } from '../shell/DesignerContext.tsx';
import { useUiMode } from '../shell/uiMode.ts';
import { InspectorChromeContext, type InspectorChrome } from './chrome.tsx';
import type { Edit, SetField, SetStyle } from './TypeCards.tsx';

export const CARD_KEY = (id: string) => `ss.designer.card.${id}`;

function readOpen(id: string, def: boolean): boolean {
  try {
    const v = window.localStorage.getItem(CARD_KEY(id));
    return v === null ? def : v === '1';
  } catch { return def; }
}

/** The fold. `pro`: a small Pro badge (the card only shows in Pro). */
export function Card({ id, title, help, pro, defaultOpen = true, right, children }: {
  id: string; title: string; help?: HelpTopic; pro?: boolean; defaultOpen?: boolean; right?: React.ReactNode; children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(() => readOpen(id, defaultOpen));
  const toggle = () => {
    const next = !open;
    setOpen(next);
    try { window.localStorage.setItem(CARD_KEY(id), next ? '1' : '0'); } catch { /* no storage */ }
  };
  return (
    <section className="border-b border-white/5" data-card={id} data-open={open ? '1' : '0'}>
      <div className="flex items-center gap-1.5 px-3 py-2">
        <button type="button" aria-expanded={open} onClick={toggle} className="flex min-w-0 flex-1 items-center gap-1.5 text-left" data-testid={`card-toggle-${id}`}>
          <span className="w-2.5 text-[9px] text-slate-500">{open ? '▾' : '▸'}</span>
          <span className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">{title}</span>
          {pro && <span className="rounded bg-violet-500/20 px-1 text-[8px] font-semibold uppercase tracking-wide text-violet-200">Pro</span>}
        </button>
        {help && <InfoButton topic={help} />}
        {right}
      </div>
      {open && <div className="flex flex-col gap-2 px-3 pb-3">{children}</div>}
    </section>
  );
}

/** The new-shell chrome for card bodies (Simple follows the Simple/Pro switch). */
export function CardChrome({ children }: { children?: React.ReactNode }) {
  const { isSimple } = useUiMode();
  const value = useMemo<InspectorChrome>(() => ({ bare: true, simple: isSimple, followTheme: true }), [isSimple]);
  return <InspectorChromeContext.Provider value={value}>{children}</InspectorChromeContext.Provider>;
}

/**
 * DataPicker button whose scope is read when it is drawn (it redraws on its own click),
 * so the data values in the picker are fresh without the card following engine ticks.
 */
function LazyPicker({ getScope, current, onPick, label }: { getScope(): BindingScope; current?: string; onPick(p: string): void; label?: string }) {
  const [, bump] = useState(0);
  return (
    <div onClickCapture={() => bump((n) => n + 1)}>
      <PickerButton scope={getScope()} value={current} onPick={onPick} label={label} />
    </div>
  );
}

/**
 * The data link for a Style card. Its `scope` is taken when the card draws (layer edits,
 * selection) — a Style card shows no live values, so it never re-renders on a tick.
 * (ULTRON's throttled DataLinkProvider is for panels that DO show live values.)
 */
export function CardDataLink({ id, version, children }: { id: string | null; version: unknown; children?: React.ReactNode }) {
  const actions = useDesignerActions();
  const link = useMemo<DataLink>(() => {
    const getScope = () => actions.getScope(id);
    return {
      scope: getScope(),
      getScope,
      picker: (current, onPick, label) => <LazyPicker getScope={getScope} current={current} onPick={onPick} label={label} />,
    };
  }, [actions, id, version]); // eslint-disable-line react-hooks/exhaustive-deps
  return <DataLinkContext.Provider value={link}>{children}</DataLinkContext.Provider>;
}

/** The single selected layer's id, or null (0 or 2+ selected). */
export function useSingleId(): string | null {
  return useDesigner((s) => (s.selection.length === 1 ? s.selection[0] : null));
}

const GEOMETRY = new Set(['x', 'y', 'w', 'h', 'rotation']);
/** Equal when every key except x / y / w / h / rotation is the same object. */
export function sameExceptGeometry(a: LayoutElement | null, b: LayoutElement | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const ka = Object.keys(a).filter((k) => !GEOMETRY.has(k));
  const kb = Object.keys(b).filter((k) => !GEOMETRY.has(k));
  if (ka.length !== kb.length) return false;
  return ka.every((k) => Object.is((a as any)[k], (b as any)[k]));
}

/** One layer for a card. `geometry: false` = moving / resizing it does not re-render the card. */
export function useCardElement(id: string | null, opts: { geometry?: boolean } = {}): LayoutElement | null {
  const geometry = opts.geometry !== false;
  return useDesigner((s) => elementById(s.doc, id), geometry ? undefined : sameExceptGeometry);
}

export interface ElementEdits { edit: Edit; set: SetField; setStyle: SetStyle }

/** Stable edit helpers for one layer: each builds its Command against the document at call time. */
export function useElementEdit(id: string | null): ElementEdits {
  const actions = useDesignerActions();
  const readOnly = useDesignerReadOnly();
  return useMemo(() => {
    const edit: Edit = (field, fn, label = `Edit ${field}`) => {
      if (!id || readOnly) return;
      actions.exec(editElements(actions.getDoc(), [id], fn, label, `insp:${id}:${field}`));
    };
    const set: SetField = (key, value) => edit(String(key), (e) => {
      const next = { ...e, [key]: value };
      if (value === undefined || (value as unknown) === '') delete (next as any)[key];
      return next;
    });
    const setStyle: SetStyle = (key: keyof ElementStyle, value: StyleValue | undefined) => edit(`style.${key}`, (e) => {
      const style: ElementStyle = { ...(e.style || {}) };
      if (value === undefined || value === '') delete style[key];
      else (style as any)[key] = value;
      const next: LayoutElement = { ...e, style };
      if (!Object.keys(style).length) delete next.style;
      return next;
    });
    return { edit, set, setStyle };
  }, [actions, id, readOnly]);
}

/** Card body wrapper: read-only fieldset + new-shell chrome + this layer's data link. */
export function CardBody({ id, version, children, className }: { id: string | null; version: unknown; children?: React.ReactNode; className?: string }) {
  const readOnly = useDesignerReadOnly();
  return (
    <fieldset disabled={readOnly} className={cx('min-w-0', className)}>
      <CardChrome>
        <CardDataLink id={id} version={version}>{children}</CardDataLink>
      </CardChrome>
    </fieldset>
  );
}
