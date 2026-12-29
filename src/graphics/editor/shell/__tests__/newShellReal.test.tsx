// W1 new shell with the REAL panel registrations (FRIDAY / ULTRON / MARK): every tab and
// step renders in Simple and Pro without a panel crashing (PanelBoundary error card).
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
  try { localStorage.setItem('designer.guide.seen', '1'); } catch { /* no storage */ }
  Object.values(mockApi).forEach((m) => typeof m === 'function' && 'mockReset' in m && m.mockReset());
  mockApi.get.mockImplementation(async (url: string) => (url === `/overlay-layouts/${ID}` ? { data: layoutFull() } : { data: [] }));
});
afterEach(() => { __resetUiModeForTests(); });

const crashed = () => Array.from(document.querySelectorAll('div')).filter((d) => / hit an error: /.test(d.textContent || '') && d.children.length <= 2).map((d) => d.textContent);

test('real registrations: every step and tab, Simple and Pro, with a layer selected, renders without a panel error', async () => {
  localStorage.setItem(NEW_SHELL_KEY, '1');
  __resetUiModeForTests();
  mount();
  const rail = await screen.findByTestId('step-rail');
  // select the text layer through the Layers tab
  fireEvent.click(within(screen.getByTestId('add-dock')).getByText('Layers'));
  fireEvent.click(within(screen.getByTestId('add-dock')).getByText('Title'));
  for (const mode of ['simple', 'pro'] as const) {
    act(() => setUiMode(mode));
    for (const step of ['template', 'design', 'data', 'motion', 'publish']) {
      fireEvent.click(rail.querySelector(`[data-step="${step}"]`)!);
    }
    for (const tab of ['style', 'data', 'motion']) {
      fireEvent.click(screen.getByTestId(`right-tab-${tab}`));
      const more = screen.queryByTestId('context-more');
      if (more) fireEvent.click(more);
      expect(crashed()).toEqual([]);
    }
  }
  expect(document.querySelector('[data-panel="motion.rules"]')).not.toBeNull(); // MARK's real registration, not the fallback
  fireEvent.click(screen.getByTestId('right-tab-data'));
  expect(document.querySelectorAll('[data-panel^="data."]').length).toBeGreaterThan(0); // ULTRON's
  fireEvent.click(screen.getByTestId('right-tab-style'));
  expect(document.querySelectorAll('[data-panel]').length).toBeGreaterThan(0); // FRIDAY's (or fallback Inspector if none yet)
  expect(screen.getByTestId('test-dock')).toBeInTheDocument();
  expect(document.querySelector('[data-shell="new"]')).not.toBeNull();
});
