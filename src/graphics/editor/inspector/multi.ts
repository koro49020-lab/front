// Multi-select bulk edit (simplify W1, owner FRIDAY): which fields a selection shares,
// whether their values agree, and one Command that sets a field on every layer it fits.
// Pure: no React, so it is unit-tested directly.
//
// One field = one editElements() call with the coalesce key `insp:multi:<field>`, so typing
// or scrubbing is one undo step for the whole selection. A layer the field does not fit is
// returned unchanged, and editElements skips unchanged layers (store.ts), so a mixed
// selection never gets stray style keys.

import type { ElementStyle, LayoutDocument, LayoutElement, StyleValue } from '../../schema/layoutTypes.ts';
import { TEXT_SHAPE_TYPES } from '../../schema/layoutSchema.js';
import { type Command, editElements } from '../store.ts';

export type Mixed<T> = { kind: 'same'; value: T | undefined } | { kind: 'mixed' } | { kind: 'none' };

const SHAPES = new Set(['rect', 'ellipse', 'line', 'polygon', 'path']);
const IMAGES = new Set(['image', 'teamLogo', 'playerAvatar', 'flag', 'video']);
const BARS = new Set(['progress', 'healthBar']);
const TEXT_SHAPES = new Set<string>(TEXT_SHAPE_TYPES as string[]);

/** Which layers a bulk field fits. */
export const FITS = {
  any: (_e: LayoutElement) => true,
  fill: (e: LayoutElement) => SHAPES.has(e.type) || e.type === 'group' || e.type === 'repeater',
  stroke: (e: LayoutElement) => SHAPES.has(e.type) || e.type === 'group' || e.type === 'repeater',
  radius: (e: LayoutElement) => e.type === 'rect' || e.type === 'group' || e.type === 'repeater' || IMAGES.has(e.type) || BARS.has(e.type),
  /** Text layers and shapes that hold text. */
  text: (e: LayoutElement) => e.type === 'text' || (TEXT_SHAPES.has(e.type) && (e.text != null || !!e.bind?.text)),
  /** Things whose `style.color` is their main colour: text (and text in shapes), bars, icons. */
  color: (e: LayoutElement) => FITS.text(e) || BARS.has(e.type) || e.type === 'icon',
  boxShadow: (e: LayoutElement) => SHAPES.has(e.type) || e.type === 'group' || e.type === 'repeater',
} as const;
export type FitName = keyof typeof FITS;

/** Stable key for comparing values: refs by their ref, objects by JSON. */
function keyOf(v: unknown): unknown {
  if (v && typeof v === 'object') return JSON.stringify(v);
  return v;
}

/** Do the layers the field fits agree on its value? `none` = it fits none of them. */
export function mixed<T>(els: LayoutElement[], get: (e: LayoutElement) => T | undefined, fits: (e: LayoutElement) => boolean = FITS.any): Mixed<T> {
  const list = els.filter(fits);
  if (!list.length) return { kind: 'none' };
  const first = get(list[0]);
  const k = keyOf(first);
  return list.every((e) => Object.is(keyOf(get(e)), k)) ? { kind: 'same', value: first } : { kind: 'mixed' };
}

/** "applies to 3 of 5" when a field fits only part of the selection, else null. */
export function reach(els: LayoutElement[], fits: (e: LayoutElement) => boolean): string | null {
  const n = els.filter(fits).length;
  return n && n < els.length ? `applies to ${n} of ${els.length}` : null;
}

export function withStyleKeys(e: LayoutElement, patch: Partial<Record<keyof ElementStyle, unknown>>): LayoutElement {
  const style: Record<string, unknown> = { ...(e.style || {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === '' || v === null) delete style[k];
    else style[k] = v;
  }
  const next: LayoutElement = { ...e, style: style as ElementStyle };
  if (!Object.keys(style).length) delete next.style;
  return next;
}

/** One undoable command: `fn` on every selected layer the field fits. */
export function bulkCmd(doc: LayoutDocument, ids: string[], field: string, fits: (e: LayoutElement) => boolean, fn: (e: LayoutElement) => LayoutElement, label = `Edit ${field}`): Command | null {
  return editElements(doc, ids, (e) => (fits(e) ? fn(e) : e), label, `insp:multi:${field}`);
}

/** Set one style key on every layer it fits. */
export function bulkStyleCmd(doc: LayoutDocument, ids: string[], key: keyof ElementStyle, value: StyleValue | undefined, fits: (e: LayoutElement) => boolean, label = `Edit ${String(key)}`): Command | null {
  return bulkCmd(doc, ids, `style.${String(key)}`, fits, (e) => withStyleKeys(e, { [key]: value }), label);
}

/** Set one top-level field (opacity, rotation, hidden…) on every layer. */
export function bulkFieldCmd<K extends keyof LayoutElement>(doc: LayoutDocument, ids: string[], key: K, value: LayoutElement[K] | undefined, label = `Edit ${String(key)}`): Command | null {
  return bulkCmd(doc, ids, String(key), FITS.any, (e) => {
    const next = { ...e, [key]: value } as LayoutElement;
    if (value === undefined) delete (next as any)[key];
    return next;
  }, label);
}
