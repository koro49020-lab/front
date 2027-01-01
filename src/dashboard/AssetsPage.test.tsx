import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { filterAssets, TournamentAssets } from './AssetsPage';

const mockGet = jest.fn();
const mockPut = jest.fn();
jest.mock('../login/api.tsx', () => ({
  __esModule: true,
  default: { get: (...a: any[]) => mockGet(...a), put: (...a: any[]) => mockPut(...a) },
  RELAY_ORIGIN: 'http://127.0.0.1:8788',
}));
// The asset colour store talks to the local relay with fetch (never the backend).
const mockFetch = jest.fn();
beforeEach(() => {
  mockFetch.mockReset();
  mockFetch.mockImplementation((url: string, init?: any) => Promise.resolve({
    ok: true,
    json: () => Promise.resolve(init?.method === 'POST' ? {} : { rev: 0, items: {} }),
  }));
  (global as any).fetch = mockFetch;
});
jest.mock('./Navbar', () => ({ __esModule: true, default: () => null }));
jest.mock('./OverlayBackgroundPicker', () => ({ __esModule: true, default: () => <div>picker</div> }));
jest.mock('./SceneBackground.tsx', () => ({ __esModule: true, default: () => <div>bg-preview</div> }));

const img = (id: string, label: string, category?: string) => ({
  id, label, category, url: `https://res.cloudinary.com/x/image/upload/${id}.webp`, w: 100, h: 50, bytes: 2048,
});
const list: TournamentAssets[] = [
  { tournamentId: 't1', tournamentName: 'GG Elite', assets: [img('a', 'Sponsor Board', 'Sponsors'), img('b', 'Logo')] },
  { tournamentId: 't2', tournamentName: 'Test Cup', assets: [],
    overlayBackground: { url: 'https://res.cloudinary.com/x/video/upload/v.mp4', kind: 'video', w: 1920, h: 1080, fit: 'cover' } as any },
  { tournamentId: 't3', tournamentName: 'Winter', assets: [
    { id: 'c', label: 'Intro clip', url: 'https://res.cloudinary.com/x/video/upload/c.mp4', kind: 'video', w: 1920, h: 1080, bytes: 9, duration: 5 },
  ] },
  { tournamentId: 't4', tournamentName: 'Empty Open', assets: [], overlayBackground: null },
];

test('filterAssets hides tournaments with no background and no assets, narrows by search', () => {
  expect(filterAssets(list, '', '').map(t => t.tournamentId)).toEqual(['t1', 't2', 't3']);
  expect(filterAssets(list, '', '', new Set(['t4'])).map(t => t.tournamentId)).toEqual(['t1', 't2', 't3', 't4']);
  expect(filterAssets(list, '', 'empty')).toEqual([]);
  expect(filterAssets(list, 't3', '').map(t => t.tournamentId)).toEqual(['t3']);
  expect(filterAssets(list, '', 'sponsor').map(t => t.tournamentId)).toEqual(['t1']);
  expect(filterAssets(list, '', 'general').map(t => t.tournamentId)).toEqual(['t1', 't3']); // no category = General
  expect(filterAssets(list, '', 'test cup').map(t => t.tournamentId)).toEqual(['t2']);
});

test('page lists every tournament with editable assets, videos as <video>, one request', async () => {
  mockGet.mockResolvedValue({ data: { tournaments: list } });
  const { default: AssetsPage } = await import('./AssetsPage');
  const { container } = render(<AssetsPage />);
  await waitFor(() => expect(screen.getByText('Sponsor Board')).toBeTruthy());
  expect(mockGet).toHaveBeenCalledTimes(1);
  expect(mockGet).toHaveBeenCalledWith('/tournaments/assets/all');
  expect(screen.getByText('GG Elite')).toBeTruthy();
  expect(screen.getByText('Test Cup')).toBeTruthy();
  expect(screen.getByText(/VIDEO BACKGROUND/)).toBeTruthy();
  // The video asset previews with a <video>, not a blank <img>.
  expect(container.querySelector('video[src^="https://res.cloudinary.com/x/video/upload/c.mp4"]')).toBeTruthy();
  // The empty tournament is hidden until picked in "Add to another tournament".
  expect(screen.queryByText('Empty Open', { selector: '.as-section-name' })).toBeNull();
  expect(screen.getAllByText('Add asset')).toHaveLength(3);
  fireEvent.change(screen.getByDisplayValue('+ Add to another tournament…'), { target: { value: 't4' } });
  expect(screen.getByText('Empty Open', { selector: '.as-section-name' })).toBeTruthy();
  expect(screen.getAllByText('Add asset')).toHaveLength(1); // filtered to that tournament
});

test('rename saves through the assets PUT', async () => {
  mockGet.mockResolvedValue({ data: { tournaments: [list[0]] } });
  mockPut.mockImplementation((_url: string, body: any) => Promise.resolve({ data: body }));
  const { default: AssetsPage } = await import('./AssetsPage');
  render(<AssetsPage />);
  await waitFor(() => expect(screen.getByText('Logo')).toBeTruthy());
  fireEvent.click(screen.getAllByTitle('Rename')[1]);
  const input = screen.getByDisplayValue('Logo');
  fireEvent.change(input, { target: { value: 'Main logo' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  await waitFor(() => expect(mockPut).toHaveBeenCalled());
  const [url, body] = mockPut.mock.calls[0];
  expect(url).toBe('/tournaments/t1/assets');
  expect(body.assets.map((a: any) => a.label)).toEqual(['Sponsor Board', 'Main logo']);
  await waitFor(() => expect(screen.getByText('Main logo')).toBeTruthy());
});

test('background COPY LINK puts the asset.html link (fit + colour adjustments) on the clipboard', async () => {
  const { backgroundLink } = await import('./hudAssets.ts');
  const bg = { url: 'https://res.cloudinary.com/x/video/upload/v.mp4', fit: 'cover', hue: 30, sat: 100, light: 80 };
  const link = backgroundLink(bg, 'https://site.test');
  expect(link.startsWith('https://site.test/asset.html#')).toBe(true);
  const p = new URLSearchParams(link.split('#')[1]);
  expect(p.get('u')).toBe(bg.url);
  expect(p.get('fit')).toBe('cover');
  expect(p.get('h')).toBe('30');
  expect(p.get('s')).toBeNull(); // default left out
  expect(p.get('l')).toBe('80');
  expect(new URLSearchParams(backgroundLink({ url: bg.url, fit: 'contain' }, 'o').split('#')[1]).get('fit')).toBeNull();

  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  mockGet.mockResolvedValue({ data: { tournaments: [list[1]] } });
  const { default: AssetsPage } = await import('./AssetsPage');
  render(<AssetsPage />);
  await waitFor(() => expect(screen.getByText('COPY LINK')).toBeTruthy());
  fireEvent.click(screen.getByText('COPY LINK'));
  await waitFor(() => expect(screen.getByText(/Link copied/)).toBeTruthy());
  expect(writeText.mock.calls[0][0]).toContain('/asset.html#u=https%3A%2F%2Fres.cloudinary.com%2Fx%2Fvideo%2Fupload%2Fv.mp4&fit=cover');
});

test('admins get OTHER ACCOUNTS: look at other accounts\u2019 assets and ADD one to their own tournament', async () => {
  localStorage.setItem('user', JSON.stringify({ _id: 'me', isAdmin: true }));
  const shared = [{
    tournamentId: 'o1', tournamentName: 'Their Cup', ownerId: 'u2', ownerName: 'otheradmin', ownerRole: 'admin',
    assets: [img('z', 'Their Banner', 'Sponsors')], overlayBackground: null,
  }];
  mockGet.mockImplementation((url: string) => Promise.resolve({ data: { tournaments: url.endsWith('/shared') ? shared : [list[0]] } }));
  mockPut.mockImplementation((_url: string, body: any) => Promise.resolve({ data: body }));
  const { default: AssetsPage } = await import('./AssetsPage');
  render(<AssetsPage />);
  await waitFor(() => expect(screen.getByText('Sponsor Board')).toBeTruthy());
  fireEvent.click(screen.getByText('OTHER ACCOUNTS'));
  await waitFor(() => expect(screen.getByText('Their Banner')).toBeTruthy());
  expect(mockGet).toHaveBeenCalledWith('/tournaments/assets/shared');
  expect(screen.getByText('otheradmin')).toBeTruthy();
  fireEvent.click(screen.getByText('ADD'));
  await waitFor(() => expect(screen.getByText('Added to GG Elite.')).toBeTruthy());
  const [url, body] = mockPut.mock.calls[mockPut.mock.calls.length - 1];
  expect(url).toBe('/tournaments/t1/assets');
  expect(body.assets).toHaveLength(3);
  expect(body.assets[2].url).toBe(shared[0].assets[0].url);
  expect(body.assets[2].id).not.toBe('z');
  // back on MY ASSETS the copy is there
  fireEvent.click(screen.getByText('MY ASSETS'));
  expect(screen.getByText('Their Banner')).toBeTruthy();
  localStorage.removeItem('user');
});

test('non-admins see no OTHER ACCOUNTS tab', async () => {
  localStorage.setItem('user', JSON.stringify({ _id: 'me', isAdmin: false }));
  mockGet.mockResolvedValue({ data: { tournaments: [list[0]] } });
  const { default: AssetsPage } = await import('./AssetsPage');
  render(<AssetsPage />);
  await waitFor(() => expect(screen.getByText('Sponsor Board')).toBeTruthy());
  expect(screen.queryByText('OTHER ACCOUNTS')).toBeNull();
  localStorage.removeItem('user');
});

test('BG tick on an asset makes it the background; ticking it again removes it', async () => {
  localStorage.removeItem('user');
  mockGet.mockResolvedValue({ data: { tournaments: [list[0]] } });
  mockPut.mockImplementation((_url: string, body: any) => Promise.resolve({ data: body }));
  const { default: AssetsPage } = await import('./AssetsPage');
  const { container } = render(<AssetsPage />);
  await waitFor(() => expect(screen.getByText('Sponsor Board')).toBeTruthy());
  const ticks = () => Array.from(container.querySelectorAll('button.hd-asset-bg')) as HTMLButtonElement[];
  expect(ticks()).toHaveLength(2);
  mockPut.mockClear();
  fireEvent.click(ticks()[0]);
  await waitFor(() => expect(screen.getByText(/is now the background/)).toBeTruthy());
  expect(mockPut).toHaveBeenCalledWith('/tournaments/t1', { overlayBackground: expect.objectContaining({ url: list[0].assets[0].url, kind: 'image', w: 100, h: 50, fit: 'cover' }) });
  expect(ticks()[0].getAttribute('aria-pressed')).toBe('true');
  expect(ticks()[1].getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(ticks()[0]);
  await waitFor(() => expect(screen.getByText('Background removed.')).toBeTruthy());
  expect(mockPut).toHaveBeenLastCalledWith('/tournaments/t1', { overlayBackground: null });
  expect(ticks()[0].getAttribute('aria-pressed')).toBe('false');
});

test('palette on a tile sets hue / saturation through the local relay only, live on the tile', async () => {
  jest.useFakeTimers();
  try {
    mockGet.mockReset();
    mockPut.mockReset();
    mockGet.mockResolvedValue({ data: { tournaments: [list[0]] } });
    const { default: AssetsPage } = await import('./AssetsPage');
    const { container } = render(<AssetsPage />);
    await waitFor(() => expect(screen.getByText('Logo')).toBeTruthy());
    fireEvent.click(screen.getAllByTitle(/Hue \/ saturation/)[1]);
    fireEvent.change(screen.getByLabelText('Hue'), { target: { value: '90' } });
    fireEvent.change(screen.getByLabelText('Saturation'), { target: { value: '140' } });
    jest.advanceTimersByTime(200);
    await Promise.resolve();
    jest.advanceTimersByTime(200);
    await waitFor(() => {
      const posts = mockFetch.mock.calls.filter(([, init]) => init?.method === 'POST');
      expect(posts.length).toBeGreaterThan(0);
      const last = JSON.parse(posts[posts.length - 1][1].body);
      expect(last).toEqual({ url: list[0].assets[1].url, hue: 90, sat: 140 });
      expect(posts.every(([u]) => u === 'http://127.0.0.1:8788/local/asset-adjust')).toBe(true);
    });
    // The tile and the preview show the colour; nothing was saved to the backend.
    const thumbs = Array.from(container.querySelectorAll('img')).filter((i) => i.style.filter.includes('hue-rotate(90deg)'));
    expect(thumbs.length).toBeGreaterThanOrEqual(2);
    expect(mockPut).not.toHaveBeenCalled();
  } finally {
    jest.useRealTimers();
  }
});
