// Auto-result link (overlayInfo.ts): tells the local relay how far its
// rotation got since the result started, so the desktop Show Flow switches to
// the next match only once every overlay AND page has been shown.
const T0 = 1_700_000_000_000;
const MOCK_RESULT_AT = T0 + 60_000;
const mockSent: { resultStartAt: number; total: number; intervalSec: number; done: boolean }[] = [];
let mockShowSubs: (() => void)[] = [];
jest.mock('../showState.ts', () => ({
  getShowState: () => ({ showState: { inGame: false, epoch: 1, resultStartAt: MOCK_RESULT_AT, blackInfo: true, rev: 1 }, infoCtl: null }),
  subscribeShowState: (cb: () => void) => { mockShowSubs.push(cb); return () => {}; },
  sendInfoLoop: (l: any) => mockSent.push(l),
}));
jest.mock('../../Themes/shared/hooks/rankingPager.ts', () => ({
  holdRankingPageLocal: () => {},
  onRankingPages: () => () => {},
}));

function load() {
  let mod: typeof import('../overlayInfo.ts');
  jest.isolateModules(() => { mod = require('../overlayInfo.ts'); });
  return mod!;
}
const ROT = { stamp: T0, intervalSec: 30, shuffle: false, items: [
  { view: 'OverAllData', theme: null, page: null },
  { view: 'Mvp', theme: null, page: null },
] };

beforeEach(() => { localStorage.clear(); mockSent.length = 0; mockShowSubs = []; jest.useFakeTimers(); jest.setSystemTime(T0); });
afterEach(() => jest.useRealTimers());

test('reports not done during the loop, done only after the last page of the last overlay', () => {
  const m = load();
  m.enableInfoPageLearning();
  m.applyOverlayInfo({ view: 'OverAllData', theme: 'Theme2', stamp: T0, rotation: ROT });
  const PAGES = { 'Theme2|OverAllData': 3 }; // 3 pages + Mvp = 4 steps
  const tick = () => m.resetInfoPagesForTest(PAGES); // recomputes at the set time
  jest.setSystemTime(MOCK_RESULT_AT);
  tick();
  expect(mockSent[mockSent.length - 1]).toEqual({ resultStartAt: MOCK_RESULT_AT, total: 4, intervalSec: 30, done: false });
  jest.setSystemTime(MOCK_RESULT_AT + 3 * 30_000 + 5_000); // on Mvp, the 4th step
  tick();
  expect(mockSent[mockSent.length - 1].done).toBe(false);
  jest.setSystemTime(MOCK_RESULT_AT + 4 * 30_000 + 1_000); // the loop is over
  tick();
  expect(mockSent[mockSent.length - 1]).toEqual({ resultStartAt: MOCK_RESULT_AT, total: 4, intervalSec: 30, done: true });
  const n = mockSent.length;
  tick();
  expect(mockSent.length).toBe(n); // nothing new: nothing mockSent
});

test('a page that is not the Auto-result link never reports', () => {
  const m = load();
  m.applyOverlayInfo({ view: 'OverAllData', theme: 'Theme2', stamp: T0, rotation: ROT });
  jest.setSystemTime(MOCK_RESULT_AT + 10 * 30_000);
  m.getOverlayInfoSnapshot();
  expect(mockSent).toEqual([]);
});
