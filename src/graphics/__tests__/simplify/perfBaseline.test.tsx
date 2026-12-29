// HAWK (Designer Simplify) — the before/after render-count gate.
//
// Mounts the real Designer page (/designer/:id) in jsdom, the same way
// designerUi.test.tsx does (mocked axios, no sockets), and counts how many times
// the shell commits and how many times each key panel really renders for:
//   1. one simulated engine tick (SIMULATION bar → "HP 30%": one sendTeams frame),
//   2. one element edit command (ArrowRight nudge on the selected layer),
//   3. a selection change (click a row in Layers).
// The panels are counted by wrapping their exports (see wrap below) through
// jest.mock, so the count follows the module whatever file renders it — the
// split into editor/shell/* must not hide a panel from this test.
//
// Budgets are the W0 numbers (simplify-parity.md, "Perf baseline"). The gate is
// "at or below the baseline"; the target is fewer shell commits per tick.
// Run with PERF_REPORT=1 to print the measured numbers.

import React, { Profiler } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createEmptyLayout } from '../../schema/layoutSchema.js';

jest.mock('../../../login/api.tsx', () => {
  const api = { get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(), delete: jest.fn(), interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } } };
  return {
    __esModule: true,
    default: api,
    DEFAULT_BACKEND: 'http://backend.test',
    RELAY_ORIGIN: 'http://127.0.0.1:8788',
    isOverlayRoute: () => false,
    isUsingRelay: () => false,
    getBackendOrigin: () => 'http://backend.test',
    getRelayOrigin: () => null,
    probeRelay: async () => false,
    markRelayUnreachable: jest.fn(),
    markRelayReachable: jest.fn(),
  };
});
jest.mock('../../../dashboard/isPolling.tsx', () => ({ __esModule: true, default: () => null, stopAllPolling: jest.fn() }));
jest.mock('../../../dashboard/socketManager', () => ({ __esModule: true, default: { getInstance: () => ({ connect: () => ({ on() {}, off() {}, emit() {}, connected: false }), updateAuthToken() {}, forceDisconnect() {} }) } }));

// Counted panels. Each factory wraps the real export; behaviour is unchanged.
// `counted` keeps the original's memo comparison and calls the original function
// inside the wrapper's render, so hooks and output are identical; it only adds one
// to globalThis.__simplifyRenders[name] each time React really renders it.
// (Factories may only touch globals: jest.mock is hoisted above the imports.)
const wrap = (path: string, names: string[]) => {
  const ReactActual = jest.requireActual('react');
  const actual = jest.requireActual(path);
  const g = globalThis as any;
  g.__simplifyRenders = g.__simplifyRenders || {};
  const counts = g.__simplifyRenders;
  const MEMO = Symbol.for('react.memo');
  const counted = (name: string, c: any): any => {
    counts[name] = counts[name] || 0;
    if (c && c.$$typeof === MEMO) return ReactActual.memo(counted(name, c.type), c.compare || undefined);
    if (typeof c === 'function' && !(c.prototype && c.prototype.isReactComponent)) {
      const F = (props: any) => { counts[name] += 1; return c(props); };
      (F as any).displayName = `Counted(${name})`;
      return F;
    }
    return c;
  };
  const out: Record<string, unknown> = { ...actual };
  names.forEach((n) => { out[n] = counted(n, actual[n]); });
  return out;
};
jest.mock('../../editor/LayersPanel.tsx', () => wrap('../../editor/LayersPanel.tsx', ['LayersPanel']));
jest.mock('../../editor/Inspector.tsx', () => wrap('../../editor/Inspector.tsx', ['Inspector']));
jest.mock('../../editor/Canvas.tsx', () => wrap('../../editor/Canvas.tsx', ['Canvas']));
jest.mock('../../editor/StepsBar.tsx', () => wrap('../../editor/StepsBar.tsx', ['StepsBar']));
jest.mock('../../editor/InsertPanel.tsx', () => wrap('../../editor/InsertPanel.tsx', ['InsertPanel']));
jest.mock('../../editor/DataPanel.tsx', () => wrap('../../editor/DataPanel.tsx', ['DataPanel']));
jest.mock('../../editor/AnimatePanel.tsx', () => wrap('../../editor/AnimatePanel.tsx', ['AnimatePanel']));
jest.mock('../../editor/TimelinePanel.tsx', () => wrap('../../editor/TimelinePanel.tsx', ['TimelinePanel']));
jest.mock('../../renderer/LayoutRenderer.tsx', () => wrap('../../renderer/LayoutRenderer.tsx', ['LayoutRenderer']));

/* eslint-disable import/first */
import api from '../../../login/api.tsx';
import { clearCache } from '../../requestCache.ts';
import DesignerEditorPage from '../../editor/DesignerEditor.tsx';
/* eslint-enable import/first */

jest.setTimeout(60000);

const mockApi = api as unknown as Record<'get' | 'post' | 'put' | 'patch' | 'delete', jest.Mock>;

/**
 * W0 baseline budgets (measured 2026-12-24 on the pre-split DesignerEditor.tsx).
 * A number may only go DOWN. Raising one needs HAWK's sign-off on the board.
 */
// Same numbers on 3 of 3 runs against a copy of the pre-split editor. Known costs:
// a sim tick re-renders the Inspector and the AnimatePanel (they take engine
// state / scope props), which the new DesignerContext selectors should remove.
const BUDGET: Record<string, Record<string, number>> = {
  tick: { shellCommits: 2, LayoutRenderer: 1, Canvas: 1, StepsBar: 1, Inspector: 1, AnimatePanel: 1, LayersPanel: 0, InsertPanel: 0, DataPanel: 0, TimelinePanel: 0 },
  edit: { shellCommits: 3, LayoutRenderer: 3, Canvas: 3, StepsBar: 3, Inspector: 1, // was 3 on W0; 1 since JARVIS's F2 (ratcheted at the W0 gate)
          AnimatePanel: 1, LayersPanel: 1, InsertPanel: 0, DataPanel: 0, TimelinePanel: 0 },
  select: { shellCommits: 2, LayoutRenderer: 1, Canvas: 1, StepsBar: 1, Inspector: 1, AnimatePanel: 1, LayersPanel: 1, InsertPanel: 0, DataPanel: 0, TimelinePanel: 0 },
};
// A panel that is not mounted at all scores 0, which passes a budget trivially: the
// mounted-panels check below makes sure the ones the default view shows are still there.
const MUST_RENDER_ON_SELECT = ['Canvas', 'Inspector', 'LayersPanel', 'LayoutRenderer'];

const ELEMENTS = [
  { id: 'title', type: 'text', name: 'Title', x: 10, y: 10, w: 300, h: 60, text: 'Hello' },
  { id: 'box', type: 'rect', name: 'Box', x: 400, y: 10, w: 200, h: 100, style: { fill: '#ff0000' } },
  {
    id: 'list', type: 'repeater', name: 'Teams', x: 0, y: 200, w: 400, h: 600,
    repeater: { source: 'derived.teams', limit: 16, direction: 'column', itemHeight: 36 },
    children: [{ id: 'tname', type: 'text', name: 'Team name', x: 0, y: 0, w: 300, h: 36, bind: { text: { path: 'item.teamName' } } }],
  },
];

const layoutFull = () => ({
  _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', name: 'Perf overlay', publicId: 'pub12345', schemaVersion: 1, draftRev: 1, publishedRev: 0,
  publishedAt: null, productionLocked: false, defaults: { tournamentId: null, roundId: null, matchMode: 'selectedMatch' },
  assetBase: '', createdAt: '2026-09-30T00:00:00Z', updatedAt: '2026-09-30T00:00:00Z',
  draft: { ...createEmptyLayout(), elements: ELEMENTS },
});

const renderCounts: Record<string, number> = (globalThis as any).__simplifyRenders || {};
const resetCounts = () => { Object.keys(renderCounts).forEach((k) => { renderCounts[k] = 0; }); };

let commits = 0;
const onRender = () => { commits += 1; };

/** Let timers, the simulation's setTimeout(0) frames and the 250 ms settled checks run out. */
const settle = (ms = 700) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

async function mountEditor() {
  render(
    <MemoryRouter initialEntries={['/designer/aaaaaaaaaaaaaaaaaaaaaaaa']}>
      <Routes>
        <Route path="/designer/:id" element={<Profiler id="designer-shell" onRender={onRender}><DesignerEditorPage /></Profiler>} />
      </Routes>
    </MemoryRouter>
  );
  await screen.findByText('Title', { selector: '[data-layer-id] span' });
  // SIMULATION is the default preview: wait for its bar and for the first data to land.
  await screen.findByText('HP 30%');
  await settle(1200);
}

/** Counts for one action, from a quiet start. */
async function measure(action: () => void | Promise<void>): Promise<Record<string, number>> {
  await settle();
  resetCounts();
  commits = 0;
  await act(async () => { await action(); });
  await settle();
  return { shellCommits: commits, ...renderCounts };
}

const report: Record<string, Record<string, number>> = {};

beforeEach(() => {
  window.localStorage.clear();
  clearCache();
  try { localStorage.setItem('designer.guide.seen', '1'); } catch { /* no storage */ }
  Object.values(mockApi).forEach((m) => typeof m === 'function' && 'mockReset' in m && m.mockReset());
  mockApi.get.mockImplementation(async (url: string) => (url.startsWith('/overlay-layouts/') ? { data: layoutFull() } : { data: [] }));
  mockApi.put.mockImplementation(async (_url: string, body: any) => ({ data: { ...layoutFull(), draftRev: body.expectedRev + 1, draft: body.draft } }));
});

afterAll(() => {
  if (process.env.PERF_REPORT) console.log(`[simplify perf]\n${JSON.stringify(report, null, 1)}`);
});

function expectWithinBudget(kind: keyof typeof BUDGET, got: Record<string, number>) {
  report[kind] = got;
  const over = Object.entries(BUDGET[kind]).filter(([k, max]) => (got[k] ?? 0) > max).map(([k, max]) => `${k}: ${got[k]} > ${max}`);
  expect(over).toEqual([]);
}

test('perf: one simulated engine tick (HP 30%)', async () => {
  await mountEditor();
  // Select something first, so the Inspector shows a layer (a tick must not re-render it).
  fireEvent.click(screen.getByText('Box', { selector: '[data-layer-id] span' }));
  const got = await measure(() => { fireEvent.click(screen.getByText('HP 30%')); });
  expectWithinBudget('tick', got);
});

test('perf: one element edit command (ArrowRight nudge)', async () => {
  await mountEditor();
  fireEvent.click(screen.getByText('Box', { selector: '[data-layer-id] span' }));
  const got = await measure(() => { fireEvent.keyDown(window, { key: 'ArrowRight' }); });
  expectWithinBudget('edit', got);
  // The nudge really happened (the Inspector shows the new X).
  const x = within(screen.getByText('X').closest('label')!).getByRole('spinbutton') as HTMLInputElement;
  expect(x.value).toBe('401');
});

test('perf: selection change (click a layer row)', async () => {
  await mountEditor();
  fireEvent.click(screen.getByText('Box', { selector: '[data-layer-id] span' }));
  const got = await measure(() => { fireEvent.click(screen.getByText('Title', { selector: '[data-layer-id] span' })); });
  expectWithinBudget('select', got);
  // The counters still see the real panels (a refactor that bypasses the counted module would read 0 everywhere).
  expect(MUST_RENDER_ON_SELECT.filter((k) => !(got[k] > 0))).toEqual([]);
});
