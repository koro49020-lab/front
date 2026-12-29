// FRIDAY W1: the new shell's Style tab (editor/inspector/*).
//   1. Parity: every old Inspector section has a home; every card is registered.
//   2. Simple / Pro: Simple shows only simple cards and names a layer's Pro features.
//   3. Multi-select bulk edit: mixed values, only the layers a field fits, one undo step.
//   4. Theme swatches store { ref } in the new shell, a hex in the old one.
//   5. Perf: engine ticks re-render no card; a move re-renders only Size & position.
import React, { Profiler } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createEmptyLayout } from '../../../schema/layoutSchema.js';
import type { LayoutDocument, LayoutElement } from '../../../schema/layoutTypes.ts';
import { scopeForElement } from '../../../editor/scope.ts';
import type { Command } from '../../../editor/store.ts';
import { DesignerProvider, createDesignerStore, type DesignerActions, type DesignerSnapshot, type DesignerStore } from '../../../editor/shell/DesignerContext.tsx';
import { __clearPanelsForTests, getPanels, type SelectionInfo } from '../../../editor/shell/slots.ts';
import { __resetUiModeForTests, setUiMode, UI_MODE_KEY } from '../../../editor/shell/uiMode.ts';
import { SwatchContext, themeSwatches } from '../../../editor/ColorPicker.tsx';
import { ColorInput } from '../../../editor/ui.tsx';
import { CARDS, CARD_LIST, LEGACY_SECTIONS, cardApplies, proFeaturesUsed } from '../../../editor/inspector/cards.ts';
import { registerStyleCards } from '../../../editor/inspector/register.ts';
import { StyleColorInput, refLabel } from '../../../editor/inspector/StyleColorInput.tsx';
import { FITS, bulkStyleCmd, mixed, reach } from '../../../editor/inspector/multi.ts';
import { ColourCard, SizeCard } from '../../../editor/inspector/StyleCards.tsx';

// ── harness: a real store + actions that apply Commands with undo ────────────

const ELEMENTS: LayoutElement[] = [
  { id: 'r', type: 'rect', name: 'Box', x: 0, y: 0, w: 100, h: 50, style: { fill: '#ff0000' } } as LayoutElement,
  { id: 't', type: 'text', name: 'Title', x: 0, y: 60, w: 200, h: 40, text: 'Hi', style: { color: '#ffffff', fontSize: 20 } } as LayoutElement,
  { id: 't2', type: 'text', name: 'Sub', x: 0, y: 120, w: 200, h: 40, text: 'Yo', style: { fontSize: 30 } } as LayoutElement,
  { id: 'fx', type: 'rect', name: 'Fancy', x: 0, y: 200, w: 10, h: 10, effects: [{ type: 'dropShadow' }], customCss: 'color: red;' } as LayoutElement,
];

function makeDoc(): LayoutDocument {
  const d = createEmptyLayout() as LayoutDocument;
  d.elements = JSON.parse(JSON.stringify(ELEMENTS));
  return d;
}

function harness(selection: string[] = []) {
  const doc = makeDoc();
  const snap: DesignerSnapshot = {
    doc, selection, scope: scopeForElement(doc, selection.length === 1 ? selection[0] : null, null, {}, null), engine: null, engineState: null,
    lastEvents: {}, feed: {} as any, sim: null, mode: 'sim', readOnly: false, assets: undefined as any, assetBase: undefined,
    fontLibrary: { fonts: [], upload: jest.fn(), remove: jest.fn() } as any, uiMode: 'pro', defaults: null, liveReady: false, connected: false,
    phase: undefined, staleForMs: undefined, previewMatchId: null, distort: false, documentExtra: null,
  };
  const store: DesignerStore = createDesignerStore(snap);
  const history: Command[] = [];
  const setDoc = (d: LayoutDocument) => store.set({ ...store.get(), doc: d });
  const actions = {
    exec(cmd: Command | null) { if (!cmd) return; history.push(cmd); setDoc(cmd.apply(store.get().doc)); },
    select(ids: string[]) { store.set({ ...store.get(), selection: ids }); },
    getSnapshot: () => store.get(),
    getDoc: () => store.get().doc,
    getScope: (id: string | null) => scopeForElement(store.get().doc, id, null, {}, null),
    setDistort: jest.fn(), adjustImage: jest.fn(() => true), openCssImport: jest.fn(), openTab: jest.fn(), openMotion: jest.fn(),
  } as unknown as DesignerActions;
  const undo = () => { const c = history.pop(); if (c) setDoc(c.revert(store.get().doc)); };
  return { store, actions, history, undo };
}

const selectionOf = (doc: LayoutDocument, ids: string[]): SelectionInfo => ({
  kind: ids.length === 0 ? 'none' : ids.length === 1 ? 'single' : 'multi',
  types: new Set(ids.map((id) => doc.elements.find((e) => e.id === id)?.type).filter(Boolean) as string[]),
});

/** Renders the Style tab the way the dock does: the registered, visible cards for this selection and mode. */
function StyleTab({ sel, mode }: { sel: SelectionInfo; mode: 'simple' | 'pro' }) {
  const panels = getPanels({ dock: 'right', tab: 'style', uiMode: mode, selection: sel });
  return <>{panels.map((p) => <div key={p.id} data-panel={p.id}>{p.render()}</div>)}</>;
}

beforeEach(() => {
  localStorage.clear();
  __resetUiModeForTests();
  __clearPanelsForTests();
  registerStyleCards();
});

// ── 1. parity ────────────────────────────────────────────────────────────────

test('every old Inspector section (A, 1–30) has exactly one home, and every card home exists', () => {
  const ids = LEGACY_SECTIONS.map((s) => s.id);
  expect(ids).toEqual(['A', ...Array.from({ length: 30 }, (_, i) => String(i + 1))]);
  for (const s of LEGACY_SECTIONS) {
    if (s.home.startsWith('card:')) expect({ id: s.id, card: !!CARDS[s.home.slice(5)] }).toEqual({ id: s.id, card: true });
    else expect(s.home).toMatch(/^(data:|motion:|topbar$)/);
  }
});

test('every card is registered on the right dock Style tab with its mode and group', () => {
  const panels = getPanels({ dock: 'right', tab: 'style' });
  expect(panels.map((p) => p.id).sort()).toEqual(CARD_LIST.map((c) => c.id).sort());
  for (const p of panels) expect({ id: p.id, mode: p.mode, group: p.group }).toEqual({ id: p.id, mode: CARDS[p.id].mode, group: CARDS[p.id].group });
});

test('each selection kind gets its cards: one per type in Simple, More ▸ cards only in Pro', () => {
  const one = (type: string): SelectionInfo => ({ kind: 'single', types: new Set([type]) });
  const ids = (sel: SelectionInfo, mode: 'simple' | 'pro', group?: 'main' | 'more') => getPanels({ dock: 'right', tab: 'style', uiMode: mode, selection: sel, group }).map((p) => p.id);
  expect(ids(one('text'), 'simple')).toEqual(['style.layer', 'style.text', 'style.colour', 'style.size']);
  expect(ids(one('image'), 'simple')).toEqual(['style.layer', 'style.picture', 'style.size']);
  for (const [type, main] of [['progress', 'style.bar'], ['icon', 'style.icon'], ['repeater', 'style.list'], ['map', 'style.map'], ['builtin', 'style.builtin']]) {
    expect(ids(one(type), 'simple')).toContain(main);
  }
  expect(ids(one('css'), 'simple')).not.toContain('style.css');
  expect(ids(one('css'), 'pro')).toContain('style.css');
  expect(ids(one('rect'), 'pro', 'more')).toEqual(['style.outline', 'style.transform', 'style.effects', 'style.mask', 'style.styleWhen', 'style.customCss']);
  expect(ids(one('builtin'), 'pro', 'more')).not.toContain('style.customCss');
  expect(ids({ kind: 'none', types: new Set() }, 'simple')).toEqual(['style.doc.theme', 'style.doc.canvas']);
  expect(ids({ kind: 'multi', types: new Set(['rect', 'text']) }, 'simple')).toEqual(['style.multi.size', 'style.multi.colour', 'style.multi.text']);
  // Simple never lists a Pro card.
  for (const c of CARD_LIST) if (c.mode === 'pro') expect(cardApplies(c, one('rect')) && ids(one('rect'), 'simple').includes(c.id)).toBe(false);
});

// ── 2. Simple / Pro ──────────────────────────────────────────────────────────

test('Simple: a layer with Pro styling says so, and the Pro-only rows are hidden', () => {
  localStorage.setItem(UI_MODE_KEY, 'simple');
  __resetUiModeForTests();
  const h = harness(['fx']);
  expect(proFeaturesUsed(h.store.get().doc.elements[3])).toEqual(['Effects', 'Custom CSS']);
  render(<DesignerProvider store={h.store} actions={h.actions}><StyleTab sel={selectionOf(h.store.get().doc, ['fx'])} mode="simple" /></DesignerProvider>);
  expect(screen.getByTestId('pro-features-notice').textContent).toContain('Effects, Custom CSS');
  expect(screen.queryByText('Fill by data')).toBeNull(); // a Pro row of the Colour card
  act(() => { setUiMode('pro'); });
  expect(screen.queryByTestId('pro-features-notice')).toBeNull();
  expect(screen.getByText('Fill by data')).toBeInTheDocument();
});

test('a card folds and remembers it', () => {
  const h = harness(['t']);
  const { unmount } = render(<DesignerProvider store={h.store} actions={h.actions}><StyleTab sel={selectionOf(h.store.get().doc, ['t'])} mode="pro" /></DesignerProvider>);
  expect(screen.getByText('Content')).toBeInTheDocument();
  fireEvent.click(screen.getByTestId('card-toggle-style.text'));
  expect(screen.queryByText('Content')).toBeNull();
  unmount();
  render(<DesignerProvider store={h.store} actions={h.actions}><StyleTab sel={selectionOf(h.store.get().doc, ['t'])} mode="pro" /></DesignerProvider>);
  expect(screen.queryByText('Content')).toBeNull();
});

test('editing through a card is one undoable Command on the real document', () => {
  const h = harness(['t']);
  render(<DesignerProvider store={h.store} actions={h.actions}><StyleTab sel={selectionOf(h.store.get().doc, ['t'])} mode="pro" /></DesignerProvider>);
  const size = within(document.querySelector('[data-card="style.text"]') as HTMLElement).getAllByRole('spinbutton')[0];
  fireEvent.change(size, { target: { value: '44' } });
  expect(h.store.get().doc.elements[1].style?.fontSize).toBe(44);
  h.undo();
  expect(h.store.get().doc.elements[1].style?.fontSize).toBe(20);
});

// ── 3. multi-select ──────────────────────────────────────────────────────────

test('mixed() and reach()', () => {
  const doc = makeDoc();
  const [r, t, t2] = doc.elements;
  expect(mixed([t, t2], (e) => e.style?.fontSize as number, FITS.text)).toEqual({ kind: 'mixed' });
  expect(mixed([r, t], (e) => e.style?.fill, FITS.fill)).toEqual({ kind: 'same', value: '#ff0000' });
  expect(mixed([t, t2], (e) => e.style?.fill, FITS.fill)).toEqual({ kind: 'none' });
  expect(mixed([r, t], (e) => e.style?.color, FITS.any)).toEqual({ kind: 'mixed' });
  expect(reach([r, t, t2], FITS.text)).toBe('applies to 2 of 3');
  expect(reach([t, t2], FITS.text)).toBeNull();
});

test('a bulk field changes only the layers it fits, in one undo step', () => {
  const h = harness(['r', 't']);
  h.actions.exec(bulkStyleCmd(h.actions.getDoc(), ['r', 't'], 'fill', { ref: 'theme.colors.primary' }, FITS.fill, 'Fill'));
  const [r, t] = h.store.get().doc.elements;
  expect(r.style?.fill).toEqual({ ref: 'theme.colors.primary' });
  expect(t.style?.fill).toBeUndefined();
  expect(t).toBe(h.store.get().doc.elements[1]);
  h.actions.exec(bulkStyleCmd(h.actions.getDoc(), ['t', 't2'], 'fontSize', 50, FITS.text));
  expect(h.store.get().doc.elements.slice(1, 3).map((e) => e.style?.fontSize)).toEqual([50, 50]);
  h.undo();
  expect(h.store.get().doc.elements.slice(1, 3).map((e) => e.style?.fontSize)).toEqual([20, 30]);
});

test('the multi cards show "Mixed" and set every selected layer', () => {
  const h = harness(['t', 't2']);
  render(<DesignerProvider store={h.store} actions={h.actions}><StyleTab sel={selectionOf(h.store.get().doc, ['t', 't2'])} mode="pro" /></DesignerProvider>);
  const textCard = document.querySelector('[data-card="style.multi.text"]') as HTMLElement;
  const sizeInput = within(textCard).getAllByRole('spinbutton')[0] as HTMLInputElement;
  expect(sizeInput.placeholder).toBe('Mixed');
  expect(sizeInput.value).toBe('');
  fireEvent.change(sizeInput, { target: { value: '36' } });
  expect(h.store.get().doc.elements.slice(1, 3).map((e) => e.style?.fontSize)).toEqual([36, 36]);
  expect((within(textCard).getAllByRole('spinbutton')[0] as HTMLInputElement).value).toBe('36');
  // rotation / opacity / hidden for the whole selection
  fireEvent.click(screen.getByRole('checkbox', { name: /Hidden/ }));
  expect(h.store.get().doc.elements.slice(1, 3).map((e) => e.hidden)).toEqual([true, true]);
});

// ── 4. theme swatches ────────────────────────────────────────────────────────

const SWATCHES = themeSwatches({ primary: '#e11d2e', text: '#ffffff' }, { primaryColor: '#123456' });

test('themeSwatches carries refs; refLabel names them', () => {
  expect(SWATCHES.map((s) => s.ref)).toEqual(['theme.colors.primary', 'theme.colors.text', 'tournament.primaryColor']);
  expect(refLabel('theme.colors.primary')).toBe('Theme · primary');
  expect(refLabel('tournament.secondaryColor')).toBe('Tournament · secondary');
  expect(refLabel('item.color')).toBe('Data · item.color');
});

test('new shell: a design swatch stores { ref }; Detach keeps the colour as a hex', () => {
  const onChange = jest.fn();
  const { rerender } = render(<SwatchContext.Provider value={SWATCHES}><StyleColorInput value="#000000" onChange={onChange} /></SwatchContext.Provider>);
  fireEvent.click(screen.getByTitle('Open the colour picker'));
  fireEvent.click(screen.getByTitle(/primary · follows the theme/));
  expect(onChange).toHaveBeenLastCalledWith({ ref: 'theme.colors.primary' });
  fireEvent.click(screen.getByTitle(/Tournament primary · follows the tournament/));
  expect(onChange).toHaveBeenLastCalledWith({ ref: 'tournament.primaryColor' });
  rerender(<SwatchContext.Provider value={SWATCHES}><StyleColorInput value={{ ref: 'theme.colors.primary' }} onChange={onChange} /></SwatchContext.Provider>);
  expect(screen.getByText('Theme · primary')).toBeInTheDocument();
  fireEvent.click(screen.getByTestId('detach-color'));
  expect(onChange).toHaveBeenLastCalledWith('#e11d2e');
});

test('old shell / plain ColorInput: a swatch still copies the hex', () => {
  const onChange = jest.fn();
  render(<SwatchContext.Provider value={SWATCHES}><ColorInput value="#000000" onChange={onChange} /></SwatchContext.Provider>);
  fireEvent.click(screen.getByTitle('Open the colour picker'));
  fireEvent.click(screen.getByTitle('primary · #e11d2e'));
  expect(onChange).toHaveBeenLastCalledWith('#e11d2e');
});

test('the Colour card writes a theme ref onto the layer', () => {
  const h = harness(['r']);
  render(
    <SwatchContext.Provider value={SWATCHES}>
      <DesignerProvider store={h.store} actions={h.actions}><ColourCard /></DesignerProvider>
    </SwatchContext.Provider>,
  );
  const card = document.querySelector('[data-card="style.colour"]') as HTMLElement;
  fireEvent.click(within(card).getAllByTitle('Open the colour picker')[0]);
  fireEvent.click(within(card).getByTitle(/primary · follows the theme/));
  expect(h.store.get().doc.elements[0].style?.fill).toEqual({ ref: 'theme.colors.primary' });
});

// ── 5. perf ─────────────────────────────────────────────────────────────────

test('engine ticks re-render no card; moving the layer re-renders only Size & position', () => {
  const h = harness(['r']);
  const commits: Record<string, number> = {};
  const count = (id: string) => () => { commits[id] = (commits[id] || 0) + 1; };
  render(
    <DesignerProvider store={h.store} actions={h.actions}>
      <Profiler id="colour" onRender={count('colour')}><ColourCard /></Profiler>
      <Profiler id="size" onRender={count('size')}><SizeCard /></Profiler>
    </DesignerProvider>,
  );
  Object.keys(commits).forEach((k) => { commits[k] = 0; });
  for (let i = 0; i < 20; i++) act(() => { h.store.set({ ...h.store.get(), engineState: { tick: i } as any, lastEvents: {}, scope: { tick: i } as any }); });
  expect(commits).toEqual({ colour: 0, size: 0 });
  for (let i = 1; i <= 5; i++) act(() => { h.store.set({ ...h.store.get(), doc: { ...h.store.get().doc, elements: h.store.get().doc.elements.map((e) => (e.id === 'r' ? { ...e, x: i } : e)) } }); });
  expect(commits).toEqual({ colour: 0, size: 5 });
  // An edit to another layer re-renders neither.
  act(() => { h.store.set({ ...h.store.get(), doc: { ...h.store.get().doc, elements: h.store.get().doc.elements.map((e) => (e.id === 't' ? { ...e, x: 9 } : e)) } }); });
  expect(commits).toEqual({ colour: 0, size: 5 });
});
