// ULTRON W1 golden test: the new bind writers produce byte-identical documents,
// labels and merge keys to the W0 writers (frozen copies below).
import type { BindableProp, DataRef, LayoutDocument, LayoutElement } from '../../../schema/layoutTypes.ts';
import { createEmptyLayout } from '../../../schema/layoutSchema.js';
import { editElements } from '../../../editor/store.ts';
import { connectFieldCmd, dropFieldOnLayer, patchBindingCmd, patchRef, setBindingCmd } from '../../../editor/data/bindOps.ts';
import { bindablePropsFor as newProps, BindingRow, ConditionEditor, PickerButton } from '../../../editor/data/bindingFields.tsx';
import { bindablePropsFor as oldProps } from '../../../editor/Inspector.tsx';
import { defaultPropFor, propLabel, valueKind } from '../../../bindings/compat.ts';
import { resolvePathDetailed } from '../../../bindings/index.ts';
import { locate } from '../../../editor/tree.ts';
import { scopeForElement } from '../../../editor/scope.ts';

// ── frozen W0 writers ──
const oldBindField = (doc: LayoutDocument, eid: string, prop: BindableProp, path: string) =>
  editElements(doc, [eid], (el) => ({ ...el, bind: { ...(el.bind || {}), [prop]: { ...(el.bind?.[prop] || {}), path } } }), `Bind ${prop}`);
const oldSetBind = (doc: LayoutDocument, el: LayoutElement, prop: BindableProp, ref: DataRef | undefined) =>
  editElements(doc, [el.id], (e) => {
    const bind = { ...(e.bind || {}) };
    if (ref) bind[prop] = ref; else delete bind[prop];
    const next: LayoutElement = { ...e, bind };
    if (!Object.keys(bind).length) delete next.bind;
    return next;
  }, ref ? `Bind ${prop}` : `Unbind ${prop}`, `insp:${el.id}:bind.${prop}`);
const oldUpdate = (ref: DataRef, patch: Partial<DataRef>) => {
  const next: DataRef = { ...ref, ...patch };
  (Object.keys(patch) as Array<keyof DataRef>).forEach((k) => { if (patch[k] === undefined || patch[k] === '') delete next[k]; });
  return next;
};

function docOf(elements: LayoutElement[]): LayoutDocument {
  const d: any = createEmptyLayout();
  return { ...d, elements };
}
const base = (): LayoutDocument => docOf([
  { id: 't', type: 'text', x: 0, y: 0, w: 10, h: 10, text: 'hi' } as any,
  { id: 'b', type: 'text', x: 0, y: 0, w: 10, h: 10, bind: { text: { path: 'tournament.tournamentName', format: 'upper', fallback: 'TBA', prefix: '[', suffix: ']' }, color: { path: 'tournament.primaryColor' } } } as any,
  { id: 'img', type: 'teamLogo', x: 0, y: 0, w: 10, h: 10 } as any,
  { id: 'bar', type: 'progress', x: 0, y: 0, w: 10, h: 10, bind: { value: { path: 'live.totalKills' } } } as any,
  { id: 'list', type: 'repeater', x: 0, y: 0, w: 10, h: 10, repeater: { source: 'derived.teams', limit: 4, direction: 'column' },
    children: [{ id: 'row', type: 'text', x: 0, y: 0, w: 10, h: 10, bind: { text: { path: 'item.teamName', fallback: '-' } } } as any] } as any,
]);
const same = (a: any, b: any) => {
  expect(a).not.toBeNull();
  expect(b!.label).toBe(a!.label);
  expect(b!.coalesceKey).toBe(a!.coalesceKey);
  const d = base();
  expect(JSON.stringify(b!.apply(d))).toBe(JSON.stringify(a!.apply(d)));
  expect(JSON.stringify(b!.revert(b!.apply(d)))).toBe(JSON.stringify(d));
};

test('connect (Bind / chips / drop) = W0 bindField, keeping format, fallback, prefix, suffix', () => {
  const d = base();
  for (const [id, prop, path] of [['t', 'text', 'item.teamName'], ['b', 'text', 'round.roundName'], ['img', 'src', 'item.teamLogo'], ['bar', 'value', 'item.totalKills'], ['row', 'text', 'item.teamTag'], ['b', 'visible', 'live.isRecallMap']] as const) {
    same(oldBindField(d, id, prop, path), connectFieldCmd(d, id, prop, path));
  }
  const after = connectFieldCmd(d, 'b', 'text', 'round.roundName')!.apply(d);
  expect(locate(after.elements, 'b')!.el.bind!.text).toEqual({ path: 'round.roundName', format: 'upper', fallback: 'TBA', prefix: '[', suffix: ']' });
});

test('set (binding row, Disconnect) = W0 Inspector setBind, incl. removing an empty bind', () => {
  const d = base();
  const el = (id: string) => locate(d.elements, id)!.el;
  same(oldSetBind(d, el('t'), 'text', { path: 'match.matchNo' }), setBindingCmd(d, 't', 'text', { path: 'match.matchNo' }));
  same(oldSetBind(d, el('b'), 'text', undefined), setBindingCmd(d, 'b', 'text', undefined));
  same(oldSetBind(d, el('bar'), 'value', undefined), setBindingCmd(d, 'bar', 'value', undefined)); // bind removed entirely
  expect('bind' in locate(setBindingCmd(d, 'bar', 'value', undefined)!.apply(d).elements, 'bar')!.el).toBe(false);
  same(oldSetBind(d, el('row'), 'text', { path: 'item.teamName', fallback: 'x' }), setBindingCmd(d, 'row', 'text', { path: 'item.teamName', fallback: 'x' }));
});

test('patch (fallback / prefix / suffix / format inputs) = W0 BindingRow.update', () => {
  const d = base();
  const ref = locate(d.elements, 'b')!.el.bind!.text!;
  for (const patch of [{ fallback: 'N/A' }, { fallback: undefined }, { prefix: '' }, { suffix: 'pts' }, { format: undefined }, { format: 'pad2' as any }]) {
    expect(patchRef(ref, patch)).toEqual(oldUpdate(ref, patch));
    same(oldSetBind(d, locate(d.elements, 'b')!.el, 'text', oldUpdate(ref, patch)), patchBindingCmd(d, 'b', 'text', patch));
  }
  expect(patchBindingCmd(d, 't', 'text', { fallback: 'x' })).toBeNull(); // not bound: nothing to patch
});

test('drop picks the same property and says the same thing as W0 onDropField', () => {
  const d = base();
  const state: any = { tournament: { tournamentName: 'Cup', torLogo: '/a.png', primaryColor: '#ff0000' }, derived: { teams: [{ teamName: 'A', teamLogo: '/l.png' }] } };
  const old = (path: string, id: string | null) => {
    const el = id ? locate(d.elements, id)?.el : null;
    if (!el) return { message: 'Drop the field on a layer to connect that layer to it.' };
    const found = resolvePathDetailed(scopeForElement(d, el.id, state, {}, null), path);
    const prop = defaultPropFor(oldProps(el.type), valueKind(found.found ? found.value : undefined));
    if (!prop) return { message: `“${el.name || el.type}” has no property that ${path} can drive. Select the layer and use the Data section on the right to choose one.` };
    return { prop, message: `Connected ${propLabel(prop)} of “${el.name || el.type}” to ${path}.` };
  };
  for (const [path, id] of [['tournament.tournamentName', 't'], ['tournament.torLogo', 'img'], ['tournament.primaryColor', 't'], ['derived.teams', 't'], ['tournament.tournamentName', null], ['nope.nothing', 'img']] as const) {
    const r = dropFieldOnLayer(d, id, path, id ? scopeForElement(d, id, state, {}, null) : null);
    const o: any = old(path, id);
    expect(r.message).toBe(o.message);
    expect(r.prop ?? undefined).toBe(o.prop);
    if (o.prop) same(oldBindField(d, id!, o.prop, path), r.cmd);
  }
  // only new: an EMPTY value uses the registry's expected kind
  expect(dropFieldOnLayer(d, 'img', 'tournament.sponsorLogo', scopeForElement(d, 'img', state, {}, null), 'image').prop).toBe('src');
});

test('bindingFields is the same code the Inspector had', () => {
  for (const t of ['text', 'image', 'teamLogo', 'progress', 'rect', 'line', 'icon', 'group', 'repeater', 'map']) expect(newProps(t)).toEqual(oldProps(t));
  expect(typeof BindingRow).toBe('function');
  expect(typeof ConditionEditor).toBe('function');
  expect(typeof PickerButton).toBe('function');
});
