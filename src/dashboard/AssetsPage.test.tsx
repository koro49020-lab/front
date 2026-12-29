import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { filterAssets, TournamentAssets } from './AssetsPage';

const mockGet = jest.fn();
const mockPut = jest.fn();
jest.mock('../login/api.tsx', () => ({
  __esModule: true,
  default: { get: (...a: any[]) => mockGet(...a), put: (...a: any[]) => mockPut(...a) },
}));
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
