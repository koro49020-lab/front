import React from 'react';
import { render, screen } from '@testing-library/react';
import PrizePool, { cardGrid, awardLines } from '../off-screen/PrizePool';
import { VIEW_GROUPS, VIEW_OPTIONS } from '../../../dashboard/overlayViews';

const pool = { total: 15500, currency: 'RS', places: [5400, 3000, 2000, 1500, 1000], perChicken: 200, perChickenCount: 8, mvp: 500, wwcd: 500 };

test('total on white in the primary colour; white position cards; awards on the slab', () => {
  const { container } = render(<PrizePool tournament={{ _id: 't', tournamentName: 'CUP', primaryColor: '#12B5A6', prizePool: pool }} />);
  expect(screen.getByText('TOTAL PRIZE POOL')).toBeTruthy();
  expect(screen.getByText('POSITION WISE PRIZEPOOL DISTRIBUTION')).toBeTruthy();
  const t = screen.getByTestId('pp-total');
  expect(t.style.color).toBe('rgb(18, 181, 166)');
  expect(t.textContent).toBe('RS15,500');
  ['1ST POSITION.', '2ND POSITION.', '3RD POSITION.', '4TH POSITION.', '5TH POSITION.'].forEach((l) => expect(screen.getByText(l)).toBeTruthy());
  const bodies = screen.getAllByTestId('pp-place-body');
  expect(bodies).toHaveLength(5);
  bodies.forEach((b) => expect(b.style.background).toBe('rgb(255, 255, 255)'));
  expect(screen.getAllByTestId('pp-award').map((a) => a.textContent)).toEqual(['WWCDRS500', 'MVP · MOST KILLSRS500', 'PER CHICKENRS200× 8']);
  expect(container.textContent).toContain('5,400');
});

test('Indian grouping for RS; no awards → no award rows', () => {
  render(<PrizePool tournament={{ _id: 't', tournamentName: 'CUP', prizePool: { total: 1200000, currency: 'NPR', places: [700000, 300000, 200000] } }} />);
  expect(screen.getByTestId('pp-total').textContent).toBe('NPR12,00,000');
  expect(screen.queryAllByTestId('pp-award')).toHaveLength(0);
});

test('no prize pool → hint; total falls back to the sum', () => {
  render(<PrizePool tournament={{ _id: 't', tournamentName: 'CUP' }} />);
  expect(screen.getByText(/NO PRIZE POOL/)).toBeTruthy();
  render(<PrizePool tournament={{ _id: 't', tournamentName: 'CUP', prizePool: { places: [60, 40], wwcd: 10 } }} />);
  expect(screen.getAllByTestId('pp-total')[0].textContent).toBe('USD110');
});

test('card grid, award lines, tile is Theme13 only and not a Designer slot', () => {
  expect(cardGrid(3)).toEqual({ cols: 3, rows: 1, cardH: 200 });
  expect(cardGrid(8).cols).toBe(4);
  const g = cardGrid(64);
  expect(g.rows).toBe(7); // 64 places → 10 a row
  expect(g.cardH).toBeLessThan(200);
  expect(awardLines({ extras: [{ label: 'Most finishes', amount: 300 }] })).toEqual([{ label: 'MOST FINISHES', amount: 300 }]);
  const view = VIEW_GROUPS.flatMap((x) => x.views).find((v) => v.key === 'PrizePool');
  expect(view?.themes).toEqual(['Theme13']);
  expect(VIEW_OPTIONS.some((v) => v.key === 'PrizePool')).toBe(false);
});
