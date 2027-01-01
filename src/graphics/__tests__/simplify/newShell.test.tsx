// HAWK (Designer Simplify), W1 gate: the NEW shell (ss.designer.newShell = on).
//
//   1. Perf, flag on: one sim tick must not re-render the Style, Motion or Test
//      panels (target 0), and every edit / selection count stays at or below the
//      W0 baseline (perfBaseline.test.tsx, flag off).
//   2. Smoke, flag on: mount the new shell, switch Simple and Pro, open every
//      right-dock tab, and check each tab shows at least one registered panel.
//      Simple never shows a Pro-only panel. No panel hits its error boundary.
//
// How panels are counted: `registerPanel` (shell/slots.ts) is wrapped so that each
// slot's output sits in a <Profiler id={slot.id}>. A count is then "commits in
// which something inside that panel rendered", whatever file the panel lives in.
// Slot ids (style.* / data.* / motion.* / test.*) are the stable contract. The
// old panel modules (Inspector, AnimatePanel…) and every capitalised export of
// shell/TestDock.tsx are counted too.
//
// Until the new shell exists (no [data-shell="new"] root, board request H3) these
// tests log "new shell not built yet" and pass; with HAWK_GATE=1 they fail.

import React, { Profiler } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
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

// ── counters (globals: jest.mock factories are hoisted above the imports) ──
const wrapModule = (path: string, names: string[] | 'capitalised') => {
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
  const list = names === 'capitalised'
    ? Object.keys(actual).filter((k) => /^[A-Z]/.test(k) && (typeof actual[k] === 'function' || actual[k]?.$$typeof === MEMO))
    : names;
  const out: Record<string, unknown> = { ...actual };
  list.forEach((n) => { out[n] = counted(n === 'SimControls' || names === 'capitalised' ? `TestDock.${n}` : n, actual[n]); });
  return out;
};
jest.mock('../../editor/LayersPanel.tsx', () => wrapModule('../../editor/LayersPanel.tsx', ['LayersPanel']));
jest.mock('../../editor/Inspector.tsx', () => wrapModule('../../editor/Inspector.tsx', ['Inspector']));
jest.mock('../../editor/Canvas.tsx', () => wrapModule('../../editor/Canvas.tsx', ['Canvas']));
jest.mock('../../editor/StepsBar.tsx', () => wrapModule('../../editor/StepsBar.tsx', ['StepsBar']));
jest.mock('../../editor/AnimatePanel.tsx', () => wrapModule('../../editor/AnimatePanel.tsx', ['AnimatePanel']));
jest.mock('../../editor/TimelinePanel.tsx', () => wrapModule('../../editor/TimelinePanel.tsx', ['TimelinePanel']));
jest.mock('../../renderer/LayoutRenderer.tsx', () => wrapModule('../../renderer/LayoutRenderer.tsx', ['LayoutRenderer']));
jest.mock('../../editor/shell/TestDock.tsx', () => wrapModule('../../editor/shell/TestDock.tsx', 'capitalised'));
// Every registered panel renders inside a Profiler named after its slot id.
jest.mock('../../editor/shell/slots.ts', () => {
  const ReactActual = jest.requireActual('react');
  const actual = jest.requireActual('../../editor/shell/slots.ts');
  const g = globalThis as any;
  g.__simplifySlots = g.__simplifySlots || { renders: {}, mounted: new Set<string>(), meta: {} };
  const S = g.__simplifySlots;
  function Probe({ id, children }: { id: string; children: any }) {
    ReactActual.useEffect(() => { S.mounted.add(id); return () => { S.mounted.delete(id); }; }, [id]);
    return ReactActual.createElement(ReactActual.Profiler, { id, onRender: () => { S.renders[id] = (S.renders[id] || 0) + 1; } }, children);
  }
  return {
    ...actual,
    registerPanel(slot: any) {
      S.meta[slot.id] = { tab: slot.tab, dock: slot.dock, mode: slot.mode, group: slot.group || 'main' };
      return actual.registerPanel({ ...slot, render: () => ReactActual.createElement(Probe, { id: slot.id }, slot.render()) });
    },
  };
});

/* eslint-disable import/first */
import api from '../../../login/api.tsx';
import { clearCache } from '../../requestCache.ts';
import DesignerEditorPage from '../../editor/DesignerEditor.tsx';
import { setUiMode, __resetUiModeForTests, NEW_SHELL_KEY } from '../../editor/shell/uiMode.ts';
/* eslint-enable import/first */

jest.setTimeout(90000);

const STRICT = !!process.env.HAWK_GATE;
const mockApi = api as unknown as Record<'get' | 'post' | 'put' | 'patch' | 'delete', jest.Mock>;
const renderCounts: Record<string, number> = (globalThis as any).__simplifyRenders || {};
const slots: { renders: Record<string, number>; mounted: Set<string>; meta: Record<string, { tab?: string; dock: string; mode: string; group: string }> } =
  (globalThis as any).__simplifySlots || { renders: {}, mounted: new Set(), meta: {} };

/** W0 baseline (flag off), the ceiling for the new shell. */
const W0 = {
  edit: { shellCommits: 3, LayoutRenderer: 3, Canvas: 3, StepsBar: 3 },
  select: { shellCommits: 2, LayoutRenderer: 1, Canvas: 1, StepsBar: 1 },
  tick: { shellCommits: 2, LayoutRenderer: 1, Canvas: 1, StepsBar: 1 },
};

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

let commits = 0;
const onRender = () => { commits += 1; };
const settle = (ms = 700) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const layerRow = (name: string) => screen.getByText(name, { selector: '[data-layer-id] span' });

beforeEach(() => {
  window.localStorage.clear();
  clearCache();
  try { localStorage.setItem('designer.guide.seen', '1'); localStorage.setItem(NEW_SHELL_KEY, '1'); } catch { /* no storage */ }
  __resetUiModeForTests();
  Object.values(mockApi).forEach((m) => typeof m === 'function' && 'mockReset' in m && m.mockReset());
  mockApi.get.mockImplementation(async (url: string) => (url.startsWith('/overlay-layouts/') ? { data: layoutFull() } : { data: [] }));
  mockApi.put.mockImplementation(async (_url: string, body: any) => ({ data: { ...layoutFull(), draftRev: body.expectedRev + 1, draft: body.draft } }));
});

/** Mounts the editor with the flag on. Returns false (or fails, under HAWK_GATE) when the new shell is not there yet. */
async function mountNewShell(): Promise<boolean> {
  render(
    <MemoryRouter initialEntries={['/designer/aaaaaaaaaaaaaaaaaaaaaaaa']}>
      <Routes>
        <Route path="/designer/:id" element={<Profiler id="designer-shell" onRender={onRender}><DesignerEditorPage /></Profiler>} />
      </Routes>
    </MemoryRouter>
  );
  await screen.findByText('Title', { selector: '[data-layer-id] span' });
  await settle(1200);
  const built = !!document.querySelector('[data-shell="new"]');
  if (!built) {
    if (STRICT) throw new Error('HAWK_GATE: the new shell did not render ([data-shell="new"] missing with ss.designer.newShell=1)');
    // eslint-disable-next-line no-console
    console.warn('[simplify] new shell not built yet: flag-on checks skipped');
  }
  return built;
}

function resetAll() {
  Object.keys(renderCounts).forEach((k) => { renderCounts[k] = 0; });
  Object.keys(slots.renders).forEach((k) => { slots.renders[k] = 0; });
  commits = 0;
}
const sumSlots = (prefix: string) => Object.entries(slots.renders).filter(([k]) => k.startsWith(prefix)).reduce((a, [, n]) => a + n, 0);
const sumTestDock = () => Object.entries(renderCounts).filter(([k]) => k.startsWith('TestDock.')).reduce((a, [, n]) => a + n, 0);

async function measure(action: () => void): Promise<Record<string, number>> {
  await settle();
  resetAll();
  await act(async () => { action(); });
  await settle();
  return {
    shellCommits: commits,
    LayoutRenderer: renderCounts.LayoutRenderer || 0, Canvas: renderCounts.Canvas || 0, StepsBar: renderCounts.StepsBar || 0,
    Inspector: renderCounts.Inspector || 0, AnimatePanel: renderCounts.AnimatePanel || 0, LayersPanel: renderCounts.LayersPanel || 0,
    'slots:style': sumSlots('style.'), 'slots:data': sumSlots('data.'), 'slots:motion': sumSlots('motion.'), 'slots:test': sumSlots('test.'),
    TestDock: sumTestDock(),
  };
}

const report: Record<string, unknown> = {};
afterAll(() => { if (process.env.PERF_REPORT) console.log(`[simplify new-shell perf]\n${JSON.stringify(report, null, 1)}`); });

/** The sim "HP 30%" control, wherever the new shell put it (new TestDock: under More ▾, [data-sim="hp30"]). Opened before measuring. */
async function revealHp30(): Promise<() => HTMLElement> {
  const find = () => (document.querySelector('[data-sim="hp30"]') as HTMLElement | null) || screen.queryByText('HP 30%');
  if (!find()) {
    const more = screen.queryByTestId('test-more-button');
    if (more) { await act(async () => { fireEvent.click(more); }); await settle(300); }
  }
  if (!find()) throw new Error('no HP 30% sim control in the new shell (TestDock More ▾ / data-sim="hp30")');
  return () => find()!;
}

test('new shell perf: a sim tick re-renders no Style, Motion or Test panel', async () => {
  if (!(await mountNewShell())) return;
  fireEvent.click(layerRow('Box'));
  // The sim controls live in the Animate step's test bar (3-step shell, 2027-01-01).
  await act(async () => { fireEvent.click(document.querySelector('[data-testid="step-rail"] [data-step="motion"]')!); });
  await settle(300);
  const hp30 = await revealHp30();
  const got = await measure(() => { fireEvent.click(hp30()); });
  report.tick = got;
  expect({ Inspector: got.Inspector, 'slots:style': got['slots:style'], AnimatePanel: got.AnimatePanel, 'slots:motion': got['slots:motion'], 'slots:test': got['slots:test'], TestDock: got.TestDock })
    .toEqual({ Inspector: 0, 'slots:style': 0, AnimatePanel: 0, 'slots:motion': 0, 'slots:test': 0, TestDock: 0 });
  const over = Object.entries(W0.tick).filter(([k, max]) => got[k] > max).map(([k, max]) => `${k}: ${got[k]} > ${max}`);
  expect(over).toEqual([]);
});

test('new shell perf: one edit and one selection change stay within the W0 budget', async () => {
  if (!(await mountNewShell())) return;
  fireEvent.click(layerRow('Box'));
  const edit = await measure(() => { fireEvent.keyDown(window, { key: 'ArrowRight' }); });
  const select = await measure(() => { fireEvent.click(layerRow('Title')); });
  report.edit = edit;
  report.select = select;
  const over = [
    ...Object.entries(W0.edit).filter(([k, max]) => edit[k] > max).map(([k, max]) => `edit ${k}: ${edit[k]} > ${max}`),
    ...Object.entries(W0.select).filter(([k, max]) => select[k] > max).map(([k, max]) => `select ${k}: ${select[k]} > ${max}`),
  ];
  expect(over).toEqual([]);
});

test('new shell smoke: Simple and Pro, every right-dock tab shows its panels', async () => {
  if (!(await mountNewShell())) return;
  fireEvent.click(layerRow('Box'));
  await settle(300);
  const seen: Record<string, string[]> = {};
  for (const mode of ['simple', 'pro'] as const) {
    await act(async () => { setUiMode(mode); });
    await settle(300);
    for (const tab of ['style', 'data', 'motion'] as const) {
      // 3-step shell: the step picks the right-dock tab (style = Design).
      const btn = document.querySelector(`[data-testid="step-rail"] [data-step="${tab === 'style' ? 'design' : tab}"]`)!;
      await act(async () => { fireEvent.click(btn); });
      await settle(300);
      const mounted = Array.from(slots.mounted).filter((id) => slots.meta[id]?.dock === 'right' && slots.meta[id]?.tab === tab);
      seen[`${mode}:${tab}`] = mounted;
      expect({ mode, tab, panels: mounted.length > 0 }).toEqual({ mode, tab, panels: true });
      if (mode === 'simple') expect({ mode, tab, proOnly: mounted.filter((id) => slots.meta[id].mode === 'pro') }).toEqual({ mode, tab, proOnly: [] });
      expect(screen.queryAllByText(/hit an error/)).toHaveLength(0);
    }
  }
  report.smoke = seen;
  // Pro shows at least what Simple shows, on every tab.
  for (const tab of ['style', 'data', 'motion']) expect(seen[`pro:${tab}`].length).toBeGreaterThanOrEqual(seen[`simple:${tab}`].length);
});
