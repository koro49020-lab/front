// W1 new shell (ss.designer.newShell): the frame mounts, Simple/Pro, StepRail jumps,
// Add | Layers, the context dock, registered panels, and the classic shell when off.
import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createEmptyLayout } from '../../../schema/layoutSchema.js';

jest.mock('../../../../login/api.tsx', () => {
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
    markRelayUnreachable: jest.fn(),
    markRelayReachable: jest.fn(),
    probeRelay: () => Promise.resolve(false),
  };
});
jest.mock('../../../../dashboard/isPolling.tsx', () => ({ __esModule: true, default: () => null, stopAllPolling: jest.fn() }));
jest.mock('../../../../dashboard/socketManager', () => ({ __esModule: true, default: { getInstance: () => ({ connect: () => ({ on() {}, off() {}, emit() {}, connected: false }), updateAuthToken() {}, forceDisconnect() {} }) } }));

// eslint-disable-next-line import/first
import api from '../../../../login/api.tsx';
// eslint-disable-next-line import/first
import { clearCache } from '../../../requestCache.ts';
// eslint-disable-next-line import/first
import DesignerEditorPage from '../../DesignerEditor.tsx';
// eslint-disable-next-line import/first
import { NEW_SHELL_KEY, UI_MODE_KEY, __resetUiModeForTests, setUiMode } from '../uiMode.ts';
// eslint-disable-next-line import/first
import { __clearPanelsForTests, registerPanel } from '../slots.ts';
// eslint-disable-next-line import/first
import { railSteps } from '../StepRail.tsx';

const mockApi = api as unknown as Record<'get' | 'post' | 'put' | 'patch' | 'delete', jest.Mock>;
const ID = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const layoutFull = () => ({
  _id: ID, name: 'My overlay', publicId: 'pub12345', schemaVersion: 1, draftRev: 1, publishedRev: 0,
  publishedAt: null, productionLocked: false, defaults: { tournamentId: null, roundId: null, matchMode: 'selectedMatch' },
  assetBase: '', createdAt: '2026-09-30T00:00:00Z', updatedAt: '2026-09-30T00:00:00Z',
  draft: { ...createEmptyLayout(), elements: [{ id: 'title', type: 'text', name: 'Title', x: 10, y: 10, w: 300, h: 60, text: 'Hello' }] },
});

function mount() {
  return render(
    <MemoryRouter initialEntries={[`/designer/${ID}`]}>
      <Routes><Route path="/designer/:id" element={<DesignerEditorPage />} /></Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  clearCache();
  __resetUiModeForTests();
  __clearPanelsForTests();
  try { localStorage.setItem('designer.guide.seen', '1'); } catch { /* no storage */ }
  Object.values(mockApi).forEach((m) => typeof m === 'function' && 'mockReset' in m && m.mockReset());
  mockApi.get.mockImplementation(async (url: string) => (url === `/overlay-layouts/${ID}` ? { data: layoutFull() } : { data: [] }));
});
afterEach(() => { __clearPanelsForTests(); __resetUiModeForTests(); });

test('flag off: the classic shell, and the new frame is absent', async () => {
  mount();
  expect(await screen.findByTestId('steps-bar')).toBeInTheDocument();
  expect(screen.queryByTestId('new-topbar')).toBeNull();
  expect(screen.queryByTestId('step-rail')).toBeNull();
  expect(screen.getByRole('group', { name: 'Preview data source' })).toBeInTheDocument(); // top-bar LIVE/SIM
});

test('flag on: new frame, Simple by default, Simple|Pro toggle remembered', async () => {
  localStorage.setItem(NEW_SHELL_KEY, '1');
  __resetUiModeForTests();
  mount();
  expect(await screen.findByTestId('step-rail')).toBeInTheDocument();
  expect(screen.getByTestId('new-topbar')).toBeInTheDocument();
  expect(screen.queryByTestId('steps-bar')).toBeNull();
  // LIVE/SIM moved out of the top bar into the Test bar
  expect(within(screen.getByTestId('new-topbar')).queryByText('SIMULATION')).toBeNull();
  // Design step: the bottom bar is only chips; the test controls come with Link data / Animate
  expect(within(screen.getByTestId('test-bar')).queryByTestId('test-dock-mode')).toBeNull();
  fireEvent.click(screen.getByTestId('step-next'));
  expect(within(screen.getByTestId('test-bar')).getByTestId('test-dock-mode')).toBeInTheDocument();
  expect(screen.getByTestId('engine-phase')).toBeInTheDocument();
  const toggle = screen.getByTestId('ui-mode-switch');
  expect(within(toggle).getByText('Simple').getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(within(toggle).getByText('Pro'));
  expect(within(toggle).getByText('Pro').getAttribute('aria-pressed')).toBe('true');
  expect(localStorage.getItem(UI_MODE_KEY)).toBe('pro');
});

test('flag on: Add | Layers, templates first and no HTML/Code in Simple; HTML/Code back in Pro', async () => {
  localStorage.setItem(NEW_SHELL_KEY, '1');
  __resetUiModeForTests();
  mount();
  const dock = await screen.findByTestId('add-dock');
  expect(within(dock).getByText('Add')).toBeInTheDocument();
  expect(within(dock).getByText('Layers')).toBeInTheDocument();
  expect(within(dock).queryByText('Insert')).toBeNull();
  fireEvent.click(within(dock).getByText('Add'));
  expect(within(dock).getByTestId('add-sections')).toBeInTheDocument();
  expect(within(dock).queryByTestId('insert-html-css')).toBeNull();
  const titles = Array.from(dock.querySelectorAll('div')).map((d) => d.textContent || '');
  const firstTemplates = titles.findIndex((t) => t.startsWith('Templates'));
  const firstParts = titles.findIndex((t) => t.startsWith('Live parts'));
  expect(firstTemplates).toBeGreaterThan(-1);
  expect(firstTemplates).toBeLessThan(firstParts);
  act(() => setUiMode('pro'));
  expect(within(dock).getByTestId('insert-html-css')).toBeInTheDocument();
});

test('flag on: 3 steps pick the right dock; registered panels replace the fallback; pro panels hide in Simple', async () => {
  localStorage.setItem(NEW_SHELL_KEY, '1');
  __resetUiModeForTests();
  registerPanel({ id: 'data.test', dock: 'right', tab: 'data', step: 'data', mode: 'simple', title: 'T', render: () => <div>simple data card</div> });
  registerPanel({ id: 'data.pro', dock: 'right', tab: 'data', step: 'data', mode: 'pro', title: 'P', render: () => <div>pro data card</div> });
  mount();
  const rail = await screen.findByTestId('step-rail');
  const dock = screen.getByTestId('context-dock');
  expect(rail.querySelectorAll('[data-step]')).toHaveLength(3);
  expect(within(dock).queryByRole('tab')).toBeNull(); // the step is the tab
  expect(within(dock).getByTestId('right-step-design')).toBeInTheDocument();
  expect(screen.getByTestId('tool-palette')).toBeInTheDocument();
  fireEvent.click(rail.querySelector('[data-step="data"]')!);
  expect(within(dock).getByTestId('right-step-data')).toBeInTheDocument();
  expect(screen.queryByTestId('tool-palette')).toBeNull(); // drawing tools only in Design
  expect(within(screen.getByTestId('add-dock')).getByText('Live data')).toBeInTheDocument();
  expect(within(dock).getByText('simple data card')).toBeInTheDocument();
  expect(within(dock).queryByText('pro data card')).toBeNull();
  fireEvent.click(within(dock).getByTestId('context-pro-hint'));
  expect(within(dock).getByText('pro data card')).toBeInTheDocument();
  // Motion has nothing registered: the classic rules panel is the fallback
  fireEvent.click(screen.getByTestId('step-next'));
  expect(within(dock).getByTestId('right-step-motion')).toBeInTheDocument();
  expect(within(screen.getByTestId('add-dock')).queryByText('Add')).toBeNull();
  expect(screen.getByTestId('step-next').textContent).toContain('publish');
  fireEvent.click(screen.getByTestId('step-back'));
  expect(within(dock).getByTestId('right-step-data')).toBeInTheDocument();
});

test('railSteps folds the progress steps into 3 (Design, Link data, Animate) and keeps the data hint', () => {
  const steps = [
    { id: 'start', label: 'Start', done: true, hint: '1 layer' },
    { id: 'size', label: 'Size', done: true, hint: '' },
    { id: 'data', label: 'Connect data', done: false, hint: 'Select a layer and press “Connect to live data”' },
    { id: 'animate', label: 'Motion', done: false, optional: true, hint: 'Optional' },
    { id: 'preview', label: 'Try', done: true, hint: '' },
    { id: 'check', label: 'Check', done: true, hint: '' },
    { id: 'save', label: 'Saved', done: true, hint: '' },
    { id: 'publish', label: 'On air', done: false, hint: 'Publish' },
  ] as any;
  const r = railSteps(steps);
  expect(r.map((s) => s.id)).toEqual(['design', 'data', 'motion']);
  expect(r.map((s) => s.label)).toEqual(['Design', 'Link data', 'Animate']);
  expect(r.map((s) => s.done)).toEqual([true, false, false]);
  expect(r[1].hint).toContain('Connect to live data');
  expect(r[2].optional).toBe(true);
});
