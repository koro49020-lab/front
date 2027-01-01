import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

jest.mock('../../login/api', () => {
  const m = { get: jest.fn(() => Promise.resolve({ data: { assets: [] } })), post: jest.fn(), put: jest.fn() };
  return { __esModule: true, default: m };
});
jest.mock('../showState.ts', () => ({ getShowState: () => ({ showState: null, infoCtl: null }), subscribeShowState: () => () => {} }));
jest.mock('../../Themes/shared/hooks/rankingPager.ts', () => ({ holdRankingPageLocal: () => {} }));

// eslint-disable-next-line import/first
import InfoSceneEditor from '../InfoSceneEditor.tsx';

beforeAll(() => {
  (global as any).ResizeObserver = class { observe() {} disconnect() {} };
});

const groups = [{ label: 'Post-match', options: [{ value: 'overall:OverAllData', label: 'Overall' }, { value: 'awards:Awards', label: 'Awards' }] }];

function setup(picks: { pick: string; theme: string | null }[] = [{ pick: 'overall:OverAllData', theme: null }]) {
  const onSave = jest.fn();
  render(
    <InfoSceneEditor
      groups={groups}
      themes={['Theme1', 'Theme2']}
      initial={{ picks, shuffle: false, intervalSec: 30 }}
      initialScene={{ background: null, layouts: {} }}
      background={null}
      active={false}
      saving={false}
      error={null}
      tournamentId=""
      previewUrl={() => 'http://x/preview'}
      onSave={onSave}
      onStop={() => {}}
      onClose={() => {}}
    />,
  );
  return onSave;
}

test('a single overlay: placement buttons and nudge end up in the saved draft', () => {
  const onSave = setup();
  const stage = document.querySelector('.ise-stage-wrap') as HTMLElement;
  fireEvent.keyDown(stage, { key: 'ArrowRight', shiftKey: true });
  fireEvent.click(screen.getByText('Save'));
  const [draft, scene] = onSave.mock.calls[0];
  expect(draft.picks).toHaveLength(1);
  expect(draft.picks[0].layout).toEqual({ x: 10, y: 0, s: 1 });
  expect(scene).toEqual({ background: null, layouts: {} });
});

test('adding a second overlay makes a rotation, each with its own placement', () => {
  const onSave = setup();
  fireEvent.change(screen.getByDisplayValue('+ Add overlay…'), { target: { value: 'awards:Awards' } });
  fireEvent.change(screen.getByTitle(/^Width in stage px/).querySelector('input')!, { target: { value: '960' } });
  expect(screen.getByText('Save & start rotation')).toBeTruthy();
  fireEvent.click(screen.getByText('Save & start rotation'));
  const [draft] = onSave.mock.calls[0];
  expect(draft.picks.map((p: any) => p.pick)).toEqual(['overall:OverAllData', 'awards:Awards']);
  expect(draft.picks[0].layout ?? null).toBeNull(); // untouched = the default (full screen)
  expect(draft.picks[1].layout).toEqual({ x: 0, y: 0, s: 0.5, sy: 1 });
});

test('the live preview is the selected overlay link', () => {
  setup();
  expect((document.querySelector('iframe') as HTMLIFrameElement).src).toBe('http://x/preview');
});

test('the tournament background shows on the canvas; the editor has no upload of its own', () => {
  const url = 'https://res.cloudinary.com/dd35z2nd/image/upload/v1/tournaments/assets/bg.webp';
  const old = { url: 'https://res.cloudinary.com/dd35z2nd/image/upload/v1/old.webp', kind: 'image' as const, w: 1, h: 1, fit: 'cover' as const };
  const onSave = jest.fn();
  render(
    <React.StrictMode>
      <InfoSceneEditor
        groups={groups}
        themes={[]}
        initial={{ picks: [{ pick: 'overall:OverAllData', theme: null }], shuffle: false, intervalSec: 30 }}
        initialScene={{ background: old, layouts: {} }}
        background={{ url, kind: 'image', w: 1920, h: 1080, fit: 'cover' }}
        active={false}
        saving={false}
        error={null}
        tournamentId="t1"
        previewUrl={() => null}
        onSave={onSave}
        onStop={() => {}}
        onClose={() => {}}
      />
    </React.StrictMode>,
  );
  expect((document.querySelector('.ise-stage-wrap img') as HTMLImageElement).src).toBe(url);
  expect(document.querySelector('input[type=file]')).toBeNull();
  expect(screen.getByText(/Overlay background/)).toBeTruthy();
  fireEvent.click(screen.getByText('Save'));
  // The scene keeps what it held; DisplayHud moves it to the tournament.
  expect(onSave.mock.calls[0][1].background).toEqual(old);
});

test('default is 1920×1080 full screen; X, Y, W and H are each set on their own', () => {
  const onSave = setup();
  const field = (t: RegExp) => screen.getByTitle(t).querySelector('input') as HTMLInputElement;
  expect(field(/^Width in stage px/).value).toBe('1920');
  expect(field(/^Height in stage px/).value).toBe('1080');
  fireEvent.change(field(/^Width in stage px/), { target: { value: '960' } });
  fireEvent.change(field(/^Height in stage px/), { target: { value: '300' } });
  fireEvent.click(screen.getByText('Save'));
  // Top-left corner stays put; height is its own scale.
  expect(onSave.mock.calls[0][0].picks[0].layout).toEqual({ x: 0, y: 0, s: 0.5, sy: 0.2778 });
});

test('with Keep 16:9 on, typing a width sets the height too', () => {
  const onSave = setup();
  fireEvent.click(screen.getByLabelText(/Keep 16:9/));
  fireEvent.change(screen.getByTitle(/^Width in stage px/).querySelector('input')!, { target: { value: '960' } });
  fireEvent.click(screen.getByText('Save'));
  expect(onSave.mock.calls[0][0].picks[0].layout).toEqual({ x: 0, y: 0, s: 0.5 });
});

test('crop fields cut the sides off; the rest stays put on screen and W/H follow', () => {
  const onSave = setup();
  fireEvent.change(screen.getByTitle('Crop left').querySelector('input')!, { target: { value: '200' } });
  fireEvent.change(screen.getByTitle('Crop bottom').querySelector('input')!, { target: { value: '80' } });
  expect((screen.getByTitle(/^Width in stage px/).querySelector('input') as HTMLInputElement).value).toBe('1720');
  expect((screen.getByTitle(/^Height in stage px/).querySelector('input') as HTMLInputElement).value).toBe('1000');
  fireEvent.click(screen.getByText('Save'));
  expect(onSave.mock.calls[0][0].picks[0].layout).toEqual({ x: 200, y: 0, s: 1, crop: { l: 200, t: 0, r: 0, b: 80 } });
});

test('preview match: only the canvas iframe changes; the saved draft does not carry it', () => {
  localStorage.clear();
  const previewUrl = jest.fn((_p: string, _t: string | null, m?: string | null) => `http://x/preview/${m || 'live'}`);
  const onSave = jest.fn();
  render(
    <InfoSceneEditor
      groups={groups}
      themes={['Theme1']}
      initial={{ picks: [{ pick: 'overall:OverAllData', theme: null }, { pick: 'awards:Awards', theme: null }], shuffle: false, intervalSec: 30 }}
      initialScene={{ background: null, layouts: {} }}
      background={null}
      active={false}
      saving={false}
      error={null}
      tournamentId=""
      previewUrl={previewUrl}
      previewMatches={[{ id: 'm1', label: 'Match 1' }, { id: 'm2', label: 'Match 2' }]}
      liveMatchId="m2"
      roundKey="t_r"
      loopStored
      onSave={onSave}
      onStop={() => {}}
      onClose={() => {}}
    />,
  );
  expect(screen.getByText(/Your saved loop/)).toBeTruthy();
  expect((document.querySelector('iframe') as HTMLIFrameElement).src).toBe('http://x/preview/live');
  fireEvent.change(screen.getByDisplayValue('Live match (Match 2)'), { target: { value: 'm1' } });
  expect((document.querySelector('iframe') as HTMLIFrameElement).src).toBe('http://x/preview/m1');
  expect(screen.getByText(/Preview only/)).toBeTruthy();
  expect(localStorage.getItem('hudInfoPreviewMatch:t_r')).toBe('m1');
  fireEvent.click(screen.getByText('Save & start rotation'));
  const [draft] = onSave.mock.calls[0];
  expect(Object.keys(draft).sort()).toEqual(['intervalSec', 'picks', 'shuffle']);
});
