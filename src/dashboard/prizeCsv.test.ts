import { parsePrizeCsv, placeOf } from './prizeCsv';

const USER_CSV = `category,prize_per_unit_rs,quantity,total_rs
1st Position,5400,1,5400
2nd Position,3000,1,3000
3rd Position,2000,1,2000
4th Position,1500,1,1500
5th Position,1000,1,1000
Per Chicken,200,8,1600
MVP,500,1,500
WWCD,500,1,500`;

test("the user's format: places, per chicken, MVP (most kills), WWCD, total, currency", () => {
  const r = parsePrizeCsv(USER_CSV);
  expect(r.rows).toBe(8);
  expect(r.skipped).toEqual([]);
  expect(r.pool).toEqual({
    total: 15500, currency: 'RS', places: [5400, 3000, 2000, 1500, 1000],
    wwcd: 500, mvp: 500, perChicken: 200, perChickenCount: 8, extras: [],
  });
});

test('tab separated (pasted from Excel), quoted amounts, ranges, extras', () => {
  const r = parsePrizeCsv('Winner\t"10,000"\nRunner up\t5000\n6th-8th Place\t300\t3\t900\nMost Kills\t700\nMost finishes\t250\nnotes\t', 'INR');
  expect(r.pool.currency).toBe('INR');
  expect(r.pool.places).toEqual([10000, 5000, 0, 0, 0, 300, 300, 300]);
  expect(r.pool.mvp).toBe(700);
  expect(r.pool.extras).toEqual([{ label: 'Most finishes', amount: 250 }]);
  expect(r.skipped).toHaveLength(1);
  expect(r.pool.total).toBe(16850);
});

test('place names', () => {
  expect(placeOf('1st Position')).toEqual([1, 1]);
  expect(placeOf('Rank 4')).toEqual([4, 4]);
  expect(placeOf('2nd Runner Up')).toEqual([3, 3]);
  expect(placeOf('11th-20th')).toEqual([11, 20]);
  expect(placeOf('Per Chicken')).toBeNull();
});
