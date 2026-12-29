// W0 shell contracts: selector store, panel registry, Simple/Pro mode.
import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { createEmptyLayout } from '../../../schema/layoutSchema.js';
import type { LayoutDocument } from '../../../schema/layoutTypes.ts';
import {
  DesignerProvider, createDesignerStore, elementById, useDesigner, useDocSelector, useElement, useEngineSelector,
  type DesignerActions, type DesignerSnapshot,
} from '../DesignerContext.tsx';
import { __clearPanelsForTests, getPanels, registerPanel } from '../slots.ts';
import { ProOnly, UI_MODE_KEY, __resetUiModeForTests, readNewShellFlag, setUiMode, useUiMode } from '../uiMode.ts';

function snap(over: Partial<DesignerSnapshot> = {}): DesignerSnapshot {
  const doc = createEmptyLayout() as LayoutDocument;
  doc.elements = [{ id: 'a', type: 'rect', x: 0, y: 0, w: 10, h: 10 } as any, { id: 'g', type: 'group', x: 0, y: 0, w: 10, h: 10, children: [{ id: 'b', type: 'text', x: 0, y: 0, w: 1, h: 1 } as any] } as any];
  return {
    doc, selection: [], scope: {} as any, engine: null, engineState: null, lastEvents: {}, feed: {} as any, sim: null, mode: 'sim',
    readOnly: false, assets: {} as any, assetBase: undefined, fontLibrary: {} as any, uiMode: 'pro', defaults: null, liveReady: false,
    connected: false, phase: undefined, staleForMs: undefined, previewMatchId: null, distort: false, documentExtra: null, newShell: false, activeStep: 'design', contextTab: 'style', ...over,
  };
}
const actions = {} as DesignerActions;

test('a doc selector does not re-render on an engine tick; an engine selector does', () => {
  const store = createDesignerStore(snap());
  let docRenders = 0;
  let engineRenders = 0;
  function DocReader() { useDocSelector((d) => d.stage.width); docRenders++; return null; }
  function EngineReader() { const s = useEngineSelector((e) => e.state); engineRenders++; return <span data-testid="eng">{s ? 'on' : 'off'}</span>; }
  render(<DesignerProvider store={store} actions={actions}><DocReader /><EngineReader /></DesignerProvider>);
  expect([docRenders, engineRenders]).toEqual([1, 1]);
  act(() => store.set({ ...store.get(), engineState: { tick: 1 } as any }));
  act(() => store.set({ ...store.get(), engineState: { tick: 2 } as any }));
  expect(docRenders).toBe(1);
  expect(engineRenders).toBe(3);
  expect(screen.getByTestId('eng').textContent).toBe('on');
});

test('useElement finds nested layers and holds while the layer is unchanged', () => {
  const s = snap();
  expect(elementById(s.doc, 'b')?.type).toBe('text');
  expect(elementById(s.doc, 'nope')).toBeNull();
  const store = createDesignerStore(s);
  let renders = 0;
  function El() { const el = useElement('b'); renders++; return <span data-testid="el">{el?.id}</span>; }
  render(<DesignerProvider store={store} actions={actions}><El /></DesignerProvider>);
  act(() => store.set({ ...store.get(), selection: ['a'] }));
  expect(renders).toBe(1);
  expect(screen.getByTestId('el').textContent).toBe('b');
});

test('useDesigner keeps an equal derived value with a custom isEqual', () => {
  const store = createDesignerStore(snap());
  let renders = 0;
  function Sel() { useDesigner((x) => [...x.selection], (a, b) => a.join() === b.join()); renders++; return null; }
  render(<DesignerProvider store={store} actions={actions}><Sel /></DesignerProvider>);
  act(() => store.set({ ...store.get(), selection: [] }));
  expect(renders).toBe(1);
  act(() => store.set({ ...store.get(), selection: ['a'] }));
  expect(renders).toBe(2);
});

test('panel registry: filter by dock, step (incl. all), mode and order; replace and unregister', () => {
  __clearPanelsForTests();
  const off = registerPanel({ id: 'x.pro', dock: 'right', step: 'design', mode: 'pro', title: 'P', order: 1, render: () => null });
  registerPanel({ id: 'x.simple', dock: 'right', step: 'design', mode: 'simple', title: 'S', order: 2, render: () => null });
  registerPanel({ id: 'x.test', dock: 'bottom', step: 'all', mode: 'simple', title: 'T', render: () => null });
  expect(getPanels({ dock: 'right', uiMode: 'pro' }).map((p) => p.id)).toEqual(['x.pro', 'x.simple']);
  expect(getPanels({ dock: 'right', uiMode: 'simple' }).map((p) => p.id)).toEqual(['x.simple']);
  expect(getPanels({ step: 'motion' }).map((p) => p.id)).toEqual(['x.test']);
  registerPanel({ id: 'x.simple', dock: 'right', step: 'design', mode: 'simple', title: 'S2', order: 0, render: () => null });
  expect(getPanels({ dock: 'right' }).map((p) => p.title)).toEqual(['S2', 'P']);
  off();
  expect(getPanels({ dock: 'right' }).map((p) => p.id)).toEqual(['x.simple']);
  __clearPanelsForTests();
});

test('uiMode defaults to pro, persists, and ProOnly follows it; newShell flag defaults off', () => {
  localStorage.removeItem(UI_MODE_KEY);
  __resetUiModeForTests();
  function Probe() { const { mode } = useUiMode(); return <div><span data-testid="mode">{mode}</span><ProOnly fallback={<i>simple-view</i>}><b>pro-view</b></ProOnly></div>; }
  render(<Probe />);
  expect(screen.getByTestId('mode').textContent).toBe('pro');
  expect(screen.getByText('pro-view')).toBeTruthy();
  act(() => setUiMode('simple'));
  expect(screen.getByTestId('mode').textContent).toBe('simple');
  expect(screen.getByText('simple-view')).toBeTruthy();
  expect(localStorage.getItem(UI_MODE_KEY)).toBe('simple');
  expect(readNewShellFlag()).toBe(false);
  act(() => setUiMode('pro'));
  localStorage.removeItem(UI_MODE_KEY);
});
