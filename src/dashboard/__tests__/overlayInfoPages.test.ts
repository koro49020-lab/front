// Info rotation (overlayInfo.ts): Match / Overall standings stay on screen
// until every page has been shown, one interval per page.
jest.mock('../showState.ts', () => ({
  getShowState: () => ({ showState: null, infoCtl: null }),
  subscribeShowState: () => () => {},
}));
const holds: [string, number | null][] = [];
const pageFns: ((view: string, pages: number) => void)[] = [];
jest.mock('../../Themes/shared/hooks/rankingPager.ts', () => ({
  holdRankingPageLocal: (view: string, page: number | null) => holds.push([view, page]),
  onRankingPages: (fn: (view: string, pages: number) => void) => { pageFns.push(fn); return () => {}; },
}));

const T0 = 1_700_000_000_000;
function load() {
  let mod: typeof import('../overlayInfo.ts');
  jest.isolateModules(() => { mod = require('../overlayInfo.ts'); });
  return mod!;
}
const at = (m: ReturnType<typeof load>, sec: number) => {
  jest.setSystemTime(T0 + sec * 1000);
  const now = m.getRotationNow()!;
  const item = now.rotation.items[now.order[(() => { const pos = now.slot % now.total; let k = 0; while (k < now.starts.length - 1 && pos >= now.starts[k + 1]) k++; return k; })()]];
  return `${item.view}${now.page !== null ? `#${now.page + 1}` : ''}`;
};
const ROT = { stamp: T0, intervalSec: 30, shuffle: false, items: [
  { view: 'OverAllData', theme: null, page: null },
  { view: 'MatchData', theme: null, page: null },
  { view: 'Mvp', theme: null, page: null },
] };

beforeEach(() => { localStorage.clear(); holds.length = 0; pageFns.length = 0; jest.useFakeTimers(); jest.setSystemTime(T0); });
afterEach(() => jest.useRealTimers());

test('each standings page gets the interval; the next overlay only after the last page', () => {
  const m = load();
  m.applyOverlayInfo({ view: 'OverAllData', theme: 'Theme2', stamp: T0, rotation: ROT });
  m.resetInfoPagesForTest({ 'Theme2|OverAllData': 3, 'Theme2|MatchData': 2 });
  const seq = [0, 30, 60, 90, 120, 150, 180].map((s) => at(m, s));
  expect(seq).toEqual(['OverAllData#1', 'OverAllData#2', 'OverAllData#3', 'MatchData#1', 'MatchData#2', 'Mvp', 'OverAllData#1']);
  expect(m.getRotationNow()!.total).toBe(6);
});

test('a fixed page stays one step; page counts are per theme', () => {
  const m = load();
  m.applyOverlayInfo({ view: 'OverAllData', theme: 'Theme2', stamp: T0, rotation: { ...ROT, items: [
    { view: 'OverAllData', theme: null, page: 1 }, { view: 'MatchData', theme: 'Theme4', page: null },
  ] } });
  m.resetInfoPagesForTest({ 'Theme2|MatchData': 5, 'Theme4|MatchData': 2 });
  expect([0, 30, 60, 90].map((s) => at(m, s))).toEqual(['OverAllData#2', 'MatchData#1', 'MatchData#2', 'OverAllData#2']);
});

test('the Info link learns the page count from the shown ranking, and holds each page', () => {
  const m = load();
  m.enableInfoPageLearning();
  m.applyOverlayInfo({ view: 'OverAllData', theme: 'Theme2', stamp: T0, rotation: ROT });
  m.getOverlayInfoSnapshot(); // OverAllData on screen, pages not known yet
  pageFns.forEach((fn) => fn('MatchData', 9)); // not the shown view: ignored
  pageFns.forEach((fn) => fn('OverAllData', 4));
  expect(JSON.parse(localStorage.getItem('overlayInfo:pages:v1')!)).toEqual({ 'Theme2|OverAllData': 4 });
  expect(at(m, 100)).toBe('OverAllData#4');
  expect(at(m, 120)).toBe('MatchData#1');
  // A reload remembers it before the ranking mounts.
  const again = load();
  again.applyOverlayInfo({ view: 'OverAllData', theme: 'Theme2', stamp: T0, rotation: ROT });
  expect(again.getRotationNow()!.total).toBe(6);
});
