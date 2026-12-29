// The only ways the Designer writes a `bind` entry, as pure Command builders.
//
// There are two write behaviours today and both are kept byte-for-byte:
//   connect  (Data tab Bind / chips / canvas drop)  keeps the ref's format, fallback,
//            prefix and suffix and only swaps the path; label "Bind <prop>", no merge key.
//            Was DesignerEditor's bindField.
//   set      (Inspector binding row)  replaces / deletes the whole ref and removes an
//            empty `bind`; label "Bind <prop>" / "Unbind <prop>", merge key
//            `insp:<id>:bind.<prop>` (typing coalesces into one undo step).
//            Was Inspector's useEdit().setBind.
// Every edit is an editElements Command, so undo / redo are untouched.
// Golden test: __tests__/simplify/data/bindOps.test.ts.

import type { BindableProp, DataRef, LayoutDocument } from '../../schema/layoutTypes.ts';
import { resolvePathDetailed, type BindingScope } from '../../bindings/index.ts';
import { defaultPropFor, propLabel, valueKind, type ValueKind } from '../../bindings/compat.ts';
import { editElements, type Command } from '../store.ts';
import { locate } from '../tree.ts';
import { bindablePropsFor } from './bindingFields.tsx';

/** Connect `prop` to `path`, keeping the existing ref's options (format, fallback, prefix, suffix). */
export function connectFieldCmd(doc: LayoutDocument, id: string, prop: BindableProp, path: string): Command | null {
  return editElements(doc, [id], (el) => ({ ...el, bind: { ...(el.bind || {}), [prop]: { ...(el.bind?.[prop] || {}), path } } }), `Bind ${prop}`);
}

/** Replace (or, with undefined, remove) the whole ref of `prop`. */
export function setBindingCmd(doc: LayoutDocument, id: string, prop: BindableProp, ref: DataRef | undefined): Command | null {
  return editElements(doc, [id], (e) => {
    const bind = { ...(e.bind || {}) };
    if (ref) bind[prop] = ref; else delete bind[prop];
    const next = { ...e, bind };
    if (!Object.keys(bind).length) delete (next as { bind?: unknown }).bind;
    return next;
  }, ref ? `Bind ${prop}` : `Unbind ${prop}`, `insp:${id}:bind.${prop}`);
}

/** The ref with `patch` applied; keys set to undefined or '' are removed (the binding row's update()). */
export function patchRef(ref: DataRef, patch: Partial<DataRef>): DataRef {
  const next: DataRef = { ...ref, ...patch };
  (Object.keys(patch) as Array<keyof DataRef>).forEach((k) => { if (patch[k] === undefined || patch[k] === '') delete next[k]; });
  return next;
}

/** Patch the existing ref of `prop` (no-op when it is not bound). */
export function patchBindingCmd(doc: LayoutDocument, id: string, prop: BindableProp, patch: Partial<DataRef>): Command | null {
  const ref = locate(doc.elements, id)?.el.bind?.[prop];
  if (!ref) return null;
  return setBindingCmd(doc, id, prop, patchRef(ref, patch));
}

export interface DropResult {
  cmd: Command | null;
  prop: BindableProp | null;
  /** The one-line banner shown after the drop (same words as before). */
  message: string;
  /** The layer to select after a successful drop. */
  selectId?: string;
}

/**
 * A field dragged onto a layer: bind the property that fits what the field holds.
 * `expectedKind` (from the field registry) is used only when the value is empty right now.
 */
export function dropFieldOnLayer(doc: LayoutDocument, targetId: string | null | undefined, path: string, scope: BindingScope | null, expectedKind?: ValueKind): DropResult {
  const el = targetId ? locate(doc.elements, targetId)?.el : null;
  if (!el) return { cmd: null, prop: null, message: 'Drop the field on a layer to connect that layer to it.' };
  const found = scope ? resolvePathDetailed(scope, path) : { found: false, value: undefined };
  let kind = valueKind(found.found ? found.value : undefined);
  if (kind === 'empty' && expectedKind) kind = expectedKind;
  const prop = defaultPropFor(bindablePropsFor(el.type), kind);
  if (!prop) return { cmd: null, prop: null, message: `“${el.name || el.type}” has no property that ${path} can drive. Select the layer and use the Data section on the right to choose one.` };
  return { cmd: connectFieldCmd(doc, el.id, prop, path), prop, selectId: el.id, message: `Connected ${propLabel(prop)} of “${el.name || el.type}” to ${path}.` };
}
