import { parseInGameSlotList, mergeSlotBoxes, orderAndInferSlots, SlotBox, SlotWord } from '../screenshotScan/slotList';
import shot1 from './fixtures_slotList/slotList_IMG_3930.json';
import shot2 from './fixtures_slotList/slotList_IMG_3931.json';

// Recorded Tesseract output of two real in-game team-list screenshots
// (2778 px wide, 3×3 grid of boxes; the second is scrolled down one row).
const W = 2778;
const firsts = (boxes: SlotBox[]) => boxes.map((b) => b.players[0]);

test('finds every box with all its player lines, in reading order', () => {
  const a = orderAndInferSlots(parseInGameSlotList(shot1 as SlotWord[], W));
  expect(a).toHaveLength(9);
  expect(a.map((b) => b.players.length)).toEqual([4, 4, 4, 2, 4, 4, 4, 4, 4]);
  expect(firsts(a)[0]).toMatch(/KILLER/);
  expect(firsts(a)[8]).toBe('SKY | ANISH7');
  const b = orderAndInferSlots(parseInGameSlotList(shot2 as SlotWord[], W));
  expect(b).toHaveLength(7);
  // The big slot digits never leak into a name.
  for (const box of [...a, ...b]) for (const p of box.players) expect(p).not.toMatch(/^[|£]|^\d{1,2}\s/);
});

test('the "/0 Eliminations" tail is not part of a name', () => {
  const a = parseInGameSlotList(shot1 as SlotWord[], W);
  for (const box of a) for (const p of box.players) expect(p).not.toMatch(/elimin|\/\s*0$/i);
});

test('reading-order rule drops impossible numbers and fills forced gaps', () => {
  const box = (slot: number | null, column: number, y: number): SlotBox => ({ slot, column, y, players: [`p${column}${y}`] });
  const out = orderAndInferSlots([
    box(14, 0, 0), box(null, 1, 0), box(16, 2, 0),
    box(77, 0, 100), box(null, 1, 100), box(19, 2, 100),
  ]);
  expect(out.map((b) => b.slot)).toEqual([14, 15, 16, 17, 18, 19]);
});

test('merging screenshots: one box per team, number carried by player names', () => {
  const a = parseInGameSlotList(shot1 as SlotWord[], W);
  const b = parseInGameSlotList(shot2 as SlotWord[], W);
  // Pretend the first shot read the SKY box's number and the second did not.
  const sky1 = a.find((x) => x.players[0] === 'SKY | ANISH7')!;
  sky1.slot = 24;
  b.find((x) => x.players[0] === 'SKY | ANISH7')!.slot = null;
  const merged = mergeSlotBoxes([a, b]);
  expect(merged).toHaveLength(10); // 9 + the one new team the scroll revealed
  expect(merged.filter((x) => x.players[0] === 'SKY | ANISH7')).toHaveLength(1);
  expect(merged.find((x) => x.players[0] === 'SKY | ANISH7')!.slot).toBe(24);
});

test('no "Eliminations" words → no boxes', () => {
  expect(parseInGameSlotList([{ text: 'hello', x0: 0, y0: 0, x1: 10, y1: 10 }], 100)).toEqual([]);
});
