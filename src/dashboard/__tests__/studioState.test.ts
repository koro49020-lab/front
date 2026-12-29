// The 3D Studio link's rotation: the same sum as desktop-app/src/studio3d/state.ts
// currentItem and src-tauri/src/studio_show.rs current_index (same cases).
import { currentStudioItem, type StudioState } from '../studioState.ts';

const items = [
  { id: 'a', view: 'OverAllData', theme: 'Theme1', holdSec: 2 },
  { id: 'b', view: 'MatchData', theme: 'Theme2', holdSec: 3 },
];
const base: StudioState = { rev: 1, items, playing: true, index: 0, anchor: 1000 };

test('no state, no item', () => {
  expect(currentStudioItem(null, 0).item).toBeNull();
  expect(currentStudioItem({ ...base, items: [] }, 0).item).toBeNull();
});

test('playing walks the hold times and wraps', () => {
  expect(currentStudioItem(base, 1000).item?.id).toBe('a');
  expect(currentStudioItem(base, 2999).item?.id).toBe('a');
  const b = currentStudioItem(base, 3000);
  expect(b.item?.id).toBe('b');
  expect(b.startedAt).toBe(3000);
  expect(b.endsAt).toBe(6000);
  expect(currentStudioItem(base, 6000).item?.id).toBe('a');
});

test('paused stands on its index', () => {
  const s = currentStudioItem({ ...base, playing: false, index: 1, anchor: 0 }, 99_999);
  expect(s.item?.id).toBe('b');
  expect(s.endsAt).toBe(Infinity);
});

test('a missing hold time is 12 s', () => {
  const s: StudioState = { ...base, items: [{ id: 'x', view: 'mvp', theme: 'Theme1' }, items[1]] };
  expect(currentStudioItem(s, 1000 + 11_999).item?.id).toBe('x');
  expect(currentStudioItem(s, 1000 + 12_000).item?.id).toBe('b');
});
