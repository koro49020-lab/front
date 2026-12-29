// ULTRON W1: the Connect card, Only-show-when card, Check data, the shared scope
// resolver, the throttled data link and the compact live-source row.
import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

jest.mock('../../../../login/api.tsx', () => {
  const api = { get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(), delete: jest.fn(), interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } } };
  return { __esModule: true, default: api, DEFAULT_BACKEND: 'http://backend.test', RELAY_ORIGIN: 'http://127.0.0.1:8788', isOverlayRoute: () => false, isUsingRelay: () => false, getBackendOrigin: () => 'http://backend.test', getRelayOrigin: () => null, markRelayUnreachable: jest.fn(), markRelayReachable: jest.fn() };
});

/* eslint-disable import/first */
import api from '../../../../login/api.tsx';
import { clearCache } from '../../../requestCache.ts';
import { createEmptyLayout } from '../../../schema/layoutSchema.js';
import type { LayoutDocument, LayoutElement } from '../../../schema/layoutTypes.ts';
import { DesignerProvider, createDesignerStore, type DesignerActions, type DesignerSnapshot, type DesignerStore } from '../../../editor/shell/DesignerContext.tsx';
import { __resetUiModeForTests, setUiMode } from '../../../editor/shell/uiMode.ts';
import { scopeForElement } from '../../../editor/scope.ts';
import { locate } from '../../../editor/tree.ts';
import { ConnectCard } from '../../../editor/data/ConnectCard.tsx';
import { ShowWhenCard } from '../../../editor/data/ShowWhenCard.tsx';
import { CheckData } from '../../../editor/data/ProPanels.tsx';
import { createScopeResolver } from '../../../editor/data/scopeCache.ts';
import { LiveSourcePicker, LiveSourcePickerView } from '../../../editor/data/LiveSourcePicker.tsx';
import { DataLinkProvider, LinkedChip, useDataLink } from '../../../editor/dataLink.tsx';
import { useElementScope } from '../../../editor/data/useElementScope.ts';
import { useElement } from '../../../editor/shell/DesignerContext.tsx';
import { DRAG_FIELD } from '../../../editor/Canvas.tsx';
import { getPanels } from '../../../editor/shell/slots.ts';
import '../../../editor/data/register.ts';

const STATE: any = {
  tournament: { tournamentName: 'Invitational', torLogo: '/t.png' }, round: { roundName: 'Finals' }, match: { matchNo: 3 },
  derived: { teams: [{ teamId: 't1', teamName: 'Alpha Wolves', teamTag: 'AW', teamLogo: '/a.png', totalKills: 7, isAllDead: false, players: [] }, { teamId: 't2', teamName: 'Bravo', teamTag: 'BR', totalKills: 2, players: [] }] },
  status: {},
};

function makeDoc(): LayoutDocument {
  const d: any = createEmptyLayout();
  d.elements = [
    { id: 'title', type: 'text', name: 'Title', x: 0, y: 0, w: 10, h: 10, text: 'hi' },
    { id: 'list', type: 'repeater', name: 'Rows', x: 0, y: 0, w: 10, h: 10, repeater: { source: 'derived.teams', limit: 4, direction: 'column' }, children: [
      { id: 'name', type: 'text', name: 'Team name', x: 0, y: 0, w: 10, h: 10, bind: { text: { path: 'item.teamName', format: 'upper' } } },
      { id: 'odd', type: 'text', name: 'Odd', x: 0, y: 0, w: 10, h: 10, bind: { text: { path: 'item.players.length' } } },
    ] },
  ];
  return d;
}

function harness(selection: string[], over: Partial<DesignerSnapshot> = {}) {
  const doc = makeDoc();
  const scopeOf = (d: LayoutDocument, sel: string[]) => scopeForElement(d, sel.length === 1 ? sel[0] : null, STATE, {}, null);
  const base: DesignerSnapshot = {
    doc, selection, scope: scopeOf(doc, selection), engine: null, engineState: STATE, lastEvents: {}, feed: {} as any, sim: null, mode: 'sim',
    readOnly: false, assets: {} as any, assetBase: undefined, fontLibrary: {} as any, uiMode: 'simple', defaults: null, liveReady: false,
    connected: false, phase: undefined, staleForMs: undefined, previewMatchId: null, distort: false, documentExtra: null, ...over,
  } as DesignerSnapshot;
  const store: DesignerStore = createDesignerStore(base);
  const labels: string[] = [];
  const actions = {
    exec: (cmd: any) => { if (!cmd) return; labels.push(cmd.label); const d = cmd.apply(store.get().doc); store.set({ ...store.get(), doc: d, scope: scopeOf(d, store.get().selection) }); },
    getDoc: () => store.get().doc,
    getSnapshot: () => store.get(),
    getScope: (id: string | null) => scopeForElement(store.get().doc, id, STATE, {}, null),
    select: (ids: string[]) => store.set({ ...store.get(), selection: ids }),
    setBanner: jest.fn(), setMode: jest.fn(), setDefaults: jest.fn(), setPreviewMatchId: jest.fn(),
  } as unknown as DesignerActions;
  const el = (id: string): LayoutElement => locate(store.get().doc.elements, id)!.el;
  return { store, actions, labels, el };
}

beforeEach(() => { localStorage.clear(); __resetUiModeForTests(); setUiMode('simple'); clearCache(); (api.get as jest.Mock).mockReset(); });

test('a row layer reads "Show Team name for each team", with the live value; changing the field keeps the options', () => {
  const h = harness(['name']);
  render(<DesignerProvider store={h.store} actions={h.actions}><ConnectCard /></DesignerProvider>);
  const field = screen.getByLabelText('Field to show') as HTMLSelectElement;
  const whose = screen.getByLabelText('Whose data') as HTMLSelectElement;
  expect(field.value).toBe('team.name');
  expect(whose.value).toBe('row');
  expect(whose.selectedOptions[0].textContent).toBe('each team (this row)');
  expect(screen.getByText(/Now: “ALPHA WOLVES”/)).toBeInTheDocument();
  fireEvent.change(field, { target: { value: 'team.tag' } });
  expect(h.el('name').bind!.text).toEqual({ path: 'item.teamTag', format: 'upper' }); // connect keeps the format
  expect(h.labels).toEqual(['Bind text']);
});

test('team #N: picking a target then a number rewrites the path, keeping the field', () => {
  const h = harness(['name']);
  render(<DesignerProvider store={h.store} actions={h.actions}><ConnectCard /></DesignerProvider>);
  fireEvent.change(screen.getByLabelText('Whose data'), { target: { value: 'rank' } });
  expect(h.el('name').bind!.text!.path).toBe('derived.teams[0].teamName');
  fireEvent.change(screen.getByLabelText('Number'), { target: { value: '2' } });
  expect(h.el('name').bind!.text!.path).toBe('derived.teams[1].teamName');
  expect(screen.getByText(/Now: “BRAVO”/)).toBeInTheDocument();
});

test('an unconnected layer: first pick chooses the property that fits; fallback and Disconnect write the classic way', () => {
  const h = harness(['title']);
  render(<DesignerProvider store={h.store} actions={h.actions}><ConnectCard /></DesignerProvider>);
  const whose = screen.getByLabelText('Whose data') as HTMLSelectElement;
  expect(Array.from(whose.options).map((o) => o.value)).not.toContain('row'); // not inside a list
  fireEvent.change(whose, { target: { value: 'tournament' } });
  fireEvent.change(screen.getByLabelText('Field to show'), { target: { value: 'tournament.name' } });
  expect(h.el('title').bind).toEqual({ text: { path: 'tournament.tournamentName' } });
  fireEvent.change(screen.getByPlaceholderText('nothing'), { target: { value: 'TBA' } });
  expect(h.el('title').bind!.text).toEqual({ path: 'tournament.tournamentName', fallback: 'TBA' });
  fireEvent.click(screen.getByTestId('connect-disconnect'));
  expect('bind' in h.el('title')).toBe(false);
  expect(h.labels).toEqual(['Bind text', 'Bind text', 'Unbind text']);
});

test('an empty field says why; a path the registry cannot name is shown as custom data and left alone', () => {
  const h = harness(['odd']);
  render(<DesignerProvider store={h.store} actions={h.actions}><ConnectCard /></DesignerProvider>);
  const row = document.querySelector('[data-connect-custom]') as HTMLElement;
  expect(row).toHaveTextContent('item.players.length');
  expect(within(row).getByText('Edit in Pro')).toBeInTheDocument();
  expect(h.labels).toEqual([]);

  const h2 = harness(['title']);
  h2.actions.exec({ label: 'seed', apply: (d: any) => ({ ...d, elements: d.elements.map((e: any) => (e.id === 'title' ? { ...e, bind: { text: { path: 'round.day' } } } : e)) }), revert: (d: any) => d } as any);
  render(<DesignerProvider store={h2.store} actions={h2.actions}><ConnectCard /></DesignerProvider>);
  expect(document.querySelectorAll('[data-connect-why]').length).toBeGreaterThan(0);
});

test('the field option is draggable onto the canvas with its composed path', () => {
  const h = harness(['name']);
  render(<DesignerProvider store={h.store} actions={h.actions}><ConnectCard /></DesignerProvider>);
  const data: Record<string, string> = {};
  fireEvent.dragStart(screen.getByLabelText('Drag Team name onto a layer'), { dataTransfer: { setData: (k: string, v: string) => { data[k] = v; }, effectAllowed: '' } });
  expect(data[DRAG_FIELD]).toBe('item.teamName');
});

test('engine ticks re-render a preview at most once per 250 ms (throttled scope), and never a doc-only reader', () => {
  jest.useFakeTimers();
  try {
    const h = harness(['name']);
    let previews = 0;
    let docOnly = 0;
    const Preview = () => { useElementScope('name'); previews++; return null; };
    const DocOnly = () => { useElement('name'); docOnly++; return null; };
    render(<DesignerProvider store={h.store} actions={h.actions}><Preview /><DocOnly /></DesignerProvider>);
    const start = previews;
    // 20 engine ticks in 1 s, each a new scope for the selected layer
    for (let i = 0; i < 20; i++) { act(() => { h.store.set({ ...h.store.get(), engineState: { ...STATE }, scope: scopeForElement(h.store.get().doc, 'name', STATE, {}, null) }); jest.advanceTimersByTime(50); }); }
    act(() => { jest.advanceTimersByTime(300); });
    expect(previews - start).toBeGreaterThanOrEqual(3);
    expect(previews - start).toBeLessThanOrEqual(6); // 20 ticks → about 4-5 renders
    expect(docOnly).toBe(1);
  } finally { jest.useRealTimers(); }
});

test('the throttled data link re-renders linked chips at most ~4x a second, not the tree under it', () => {
  jest.useFakeTimers();
  try {
    const h = harness(['name']);
    let consumer = 0;
    let plain = 0;
    const Consumer = () => { useDataLink(); consumer++; return <LinkedChip path="item.teamName" onDetach={() => {}} />; };
    const Plain = () => { plain++; return null; };
    render(<DesignerProvider store={h.store} actions={h.actions}><DataLinkProvider elementId="name"><Consumer /><Plain /></DataLinkProvider></DesignerProvider>);
    const start = consumer;
    for (let i = 0; i < 20; i++) { act(() => { h.store.set({ ...h.store.get(), scope: scopeForElement(h.store.get().doc, 'name', STATE, {}, null) }); jest.advanceTimersByTime(50); }); }
    act(() => { jest.advanceTimersByTime(300); });
    expect(consumer - start).toBeLessThanOrEqual(6);
    expect(plain).toBe(1);
    expect(screen.getByText(/= Alpha Wolves/)).toBeInTheDocument();
  } finally { jest.useRealTimers(); }
});

test('Only show when: plain words write the classic single-rule visibleWhen', () => {
  const h = harness(['name']);
  render(<DesignerProvider store={h.store} actions={h.actions}><ShowWhenCard /></DesignerProvider>);
  fireEvent.change(screen.getByLabelText('Show only when field'), { target: { value: 'team.eliminated' } });
  expect(h.el('name').visibleWhen).toEqual({ path: 'item.isAllDead', op: 'equals', value: true });
  fireEvent.change(screen.getByLabelText('Condition'), { target: { value: 'equals:false' } });
  expect(h.el('name').visibleWhen).toEqual({ path: 'item.isAllDead', op: 'equals', value: false });
  expect(screen.getByTestId('show-when-now')).toHaveTextContent('Shown right now');
  fireEvent.click(screen.getByText('Remove rule'));
  expect('visibleWhen' in h.el('name')).toBe(false);
  expect(h.labels).toEqual(['Edit visibleWhen', 'Edit visibleWhen', 'Edit visibleWhen']);
});

test('Check data lists connections only when opened', () => {
  const h = harness([]);
  render(<DesignerProvider store={h.store} actions={h.actions}><CheckData /></DesignerProvider>);
  expect(screen.getByTestId('check-data-toggle')).toHaveTextContent('2 connections in this design');
  expect(screen.queryByTestId('connections')).toBeNull();
  fireEvent.click(screen.getByTestId('check-data-toggle'));
  expect(screen.getByTestId('connections').querySelectorAll('[data-connection]').length).toBe(2);
});

test('the shared scope resolver gives the same scope as scopeForElement', () => {
  const doc = makeDoc();
  const r = createScopeResolver(doc, STATE, {}, null);
  for (const id of [null, 'title', 'list', 'name', 'odd']) expect(r(id)).toEqual(scopeForElement(doc, id, STATE, {}, null));
});

test('slots: the Data tab panels are registered with the right modes', () => {
  const ids = (uiMode: 'simple' | 'pro', kind: 'none' | 'single') => getPanels({ dock: 'right', tab: 'data', uiMode, selection: { kind, types: new Set(['text']) } }).map((p) => p.id);
  expect(ids('simple', 'single')).toEqual(['data.connect', 'data.showWhen', 'data.check']);
  expect(ids('pro', 'single')).toEqual(['data.connect', 'data.showWhen', 'data.check', 'data.bindings', 'data.fields']);
  expect(ids('simple', 'none')).toEqual(['data.source', 'data.check']);
});

describe('LiveSourcePicker', () => {
  const T = 'tA', R = 'rB', M = 'mC';
  beforeEach(() => {
    (api.get as jest.Mock).mockImplementation(async (url: string) => {
      if (url === '/tournaments') return { data: [{ _id: T, tournamentName: 'R2R Finals' }] };
      if (url === `/tournaments/${T}/rounds`) return { data: [{ _id: R, roundName: 'Day 1' }] };
      if (url === `/tournaments/${T}/rounds/${R}/matches`) return { data: [{ _id: M, matchNo: 4, map: 'Erangel' }] };
      throw new Error('unexpected ' + url);
    });
  });

  test('one row: picking a tournament clears round + pin, the match pins the preview, phase is shown', async () => {
    const onDefaults = jest.fn();
    const onMatch = jest.fn();
    const { rerender } = render(<LiveSourcePickerView defaults={{ tournamentId: null, roundId: null, matchMode: 'selectedMatch' }} onDefaults={onDefaults} matchId={null} onMatch={onMatch} />);
    await screen.findByText('R2R Finals');
    fireEvent.change(screen.getByLabelText('Tournament'), { target: { value: T } });
    expect(onMatch).toHaveBeenCalledWith(null);
    expect(onDefaults).toHaveBeenCalledWith({ tournamentId: T, roundId: null });
    rerender(<LiveSourcePickerView defaults={{ tournamentId: T, roundId: R, matchMode: 'selectedMatch' }} onDefaults={onDefaults} matchId={null} onMatch={onMatch} phase="CONNECTED" />);
    await screen.findByText('Match 4 · Erangel');
    fireEvent.change(screen.getByLabelText('Match'), { target: { value: M } });
    expect(onMatch).toHaveBeenLastCalledWith(M);
    expect(screen.getByTestId('live-phase')).toHaveTextContent('connected · live');
    expect(screen.getByTestId('live-source-picker').className).toMatch(/h-8/);
  });

  test('connected version renders nothing and fetches nothing in Sample mode', async () => {
    const h = harness([], { mode: 'sim', defaults: { tournamentId: T, roundId: R, matchMode: 'selectedMatch' } as any });
    render(<DesignerProvider store={h.store} actions={h.actions}><LiveSourcePicker /></DesignerProvider>);
    expect(screen.queryByTestId('live-source-picker')).toBeNull();
    await new Promise((r) => setTimeout(r, 20));
    expect(api.get).not.toHaveBeenCalled();
    act(() => h.store.set({ ...h.store.get(), mode: 'live' }));
    await waitFor(() => expect(screen.getByTestId('live-source-picker')).toBeInTheDocument());
    expect((api.get as jest.Mock).mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining(['/tournaments']));
  });
});
