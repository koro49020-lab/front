// Info scene (overlayInfo.ts): background + placement on the 1920×1080 stage.
jest.mock('../showState.ts', () => ({
  getShowState: () => ({ showState: null, infoCtl: null }),
  subscribeShowState: () => () => {},
}));
jest.mock('../../Themes/shared/hooks/rankingPager.ts', () => ({ holdRankingPageLocal: () => {} }));

const BG = 'https://res.cloudinary.com/dd35z2nd/video/upload/v1/tournaments/assets/bg.mp4';

function load() {
  let mod: typeof import('../overlayInfo.ts');
  jest.isolateModules(() => { mod = require('../overlayInfo.ts'); });
  return mod!;
}

beforeEach(() => localStorage.clear());

test('no placement saved: the overlay fills the 1920×1080 stage', () => {
  const m = load();
  m.applyOverlayInfo({ view: 'OverAllData', theme: 'Theme2', stamp: 10 });
  const info = m.getOverlayInfoSnapshot();
  expect(info.layout).toEqual(m.DEFAULT_INFO_LAYOUT);
  expect(m.DEFAULT_INFO_LAYOUT).toEqual({ x: 0, y: 0, s: 1 });
  expect(info.background).toBeNull();
});

test('single pick uses its view placement and the background; kind comes from the URL', () => {
  const m = load();
  m.applyOverlayInfo({
    view: 'OverAllData', theme: null, stamp: 10,
    scene: { background: { url: BG, kind: 'image', w: 1920, h: 1080 }, layouts: { OverAllData: { x: 100, y: 50, s: 1 } } },
  });
  const info = m.getOverlayInfoSnapshot();
  expect(info.layout).toEqual({ x: 100, y: 50, s: 1 });
  expect(info.background).toMatchObject({ url: BG, kind: 'video', fit: 'cover' });
});

test('rotation item placement wins over the view placement, else falls back to it', () => {
  const m = load();
  const stamp = Date.now();
  m.applyOverlayInfo({
    view: 'OverAllData', theme: null, stamp,
    rotation: { stamp, intervalSec: 60, shuffle: false, items: [
      { view: 'OverAllData', layout: { x: 7, y: 8, s: 0.5 } },
      { view: 'Awards' },
    ] },
    scene: { background: null, layouts: { OverAllData: { x: 1, y: 1, s: 1 } } },
  });
  expect(m.getOverlayInfoSnapshot()).toMatchObject({ view: 'OverAllData', rotating: true, layout: { x: 7, y: 8, s: 0.5 } });
});

test('the scene survives a reload (localStorage) and an answer without a scene keeps it', () => {
  const m1 = load();
  m1.applyOverlayInfo({ view: 'Awards', stamp: 5, scene: { background: { url: BG }, layouts: { Awards: { x: 3, y: 4, s: 2 } } } });
  const m2 = load();
  expect(m2.getOverlayInfoSnapshot().layout).toEqual({ x: 3, y: 4, s: 2 });
  m2.applyOverlayInfo({ view: 'Awards', stamp: 6 });
  expect(m2.getOverlayInfoSnapshot().background?.url).toBe(BG);
});

test('foreign background URLs are ignored', () => {
  const m = load();
  m.applyOverlayInfo({ view: 'Awards', stamp: 5, scene: { background: { url: 'https://evil.example/a.mp4' } } });
  expect(m.getOverlayInfoSnapshot().background).toBeNull();
});

test('video poster: a JPG of the first frame; the video itself plays as stored', () => {
  const { videoPosterUrl, isVideoUrl } = require('../sceneMedia.ts');
  const src = 'https://res.cloudinary.com/dd35z2nd/video/upload/v17/tournaments/assets/intro.mp4';
  expect(isVideoUrl(src)).toBe(true);
  expect(videoPosterUrl(src)).toBe('https://res.cloudinary.com/dd35z2nd/video/upload/so_0,c_limit,w_640,h_360,q_auto/v17/tournaments/assets/intro.jpg');
});

test('a layout keeps a separate height scale, dropped when equal to the width scale', () => {
  const m = load();
  expect(m.cleanLayout({ x: 1, y: 2, s: 0.5, sy: 0.25 })).toEqual({ x: 1, y: 2, s: 0.5, sy: 0.25 });
  expect(m.cleanLayout({ x: 1, y: 2, s: 0.5, sy: 0.5 })).toEqual({ x: 1, y: 2, s: 0.5 });
  expect(m.layoutSy({ x: 0, y: 0, s: 0.7 })).toBe(0.7);
});

test('crop: kept and clamped, and the shown box is the part left times the scale', () => {
  const m = load();
  const l = m.cleanLayout({ x: 10, y: 20, s: 0.5, crop: { l: 100, t: 0, r: 20, b: 80 } });
  expect(l).toEqual({ x: 10, y: 20, s: 0.5, crop: { l: 100, t: 0, r: 20, b: 80 } });
  expect(m.layoutBox(l)).toEqual({ x: 10, y: 20, w: 900, h: 500 });
  expect(m.cleanLayout({ x: 0, y: 0, s: 1, crop: { l: 0, t: 0, r: 0, b: 0 } })).toEqual({ x: 0, y: 0, s: 1 });
  expect(m.cleanCrop({ l: 3000, r: 3000, t: 0, b: 0 })).toEqual({ l: 1900, t: 0, r: 0, b: 0 });
});

describe('background colour adjustments', () => {
  const IMG = 'https://res.cloudinary.com/dczgqqgdp/image/upload/v1/tournaments/assets/bg.webp';
  it('keeps hue / saturation / lightness away from their defaults, clamped', () => {
    const { cleanBackground } = load();
    expect(cleanBackground({ url: IMG, hue: -30, sat: 250, light: 90 })).toMatchObject({ hue: -30, sat: 200, light: 90 });
    const plain = cleanBackground({ url: IMG, hue: 0, sat: 100, light: 100 })!;
    expect(plain).not.toHaveProperty('hue');
    expect(plain).not.toHaveProperty('sat');
    expect(plain).not.toHaveProperty('light');
  });
  it('turns them into a CSS filter, none when unadjusted', () => {
    const { backgroundFilter } = load();
    expect(backgroundFilter({ hue: 20, sat: 50, light: 120 })).toBe('hue-rotate(20deg) saturate(50%) brightness(120%)');
    expect(backgroundFilter({ light: 80 })).toBe('brightness(80%)');
    expect(backgroundFilter({})).toBeUndefined();
    expect(backgroundFilter(null)).toBeUndefined();
  });
});
