import React from 'react';
import { render, screen, act, fireEvent } from '@testing-library/react';
import FinishDamage, { reportRows, barH } from '../off-screen/FinishDamage';
import { VIEW_GROUPS, VIEW_OPTIONS } from '../../../dashboard/overlayViews';
import { viewNeedsMatchData, viewNeedsLiveTier } from '../../../overlayClient/viewTiers';

jest.useFakeTimers();

const team = (tag: string, kills: number[], dmg: number[], placePoints = 0) => ({
  _id: tag, teamId: tag, teamTag: tag, teamLogo: '/def_logo.png', placePoints,
  players: kills.map((k, i) => ({ _id: `${tag}${i}`, playerName: `${tag}${i}`, killNum: k, damage: dmg[i] ?? 0 })),
});
const md = { _id: 'md', teams: [team('LOW', [1, 0], [100, 50]), team('TOP', [5, 4], [900, 700], 10), team('MID', [3, 2], [400, 300], 4)] };

test('rows follow this match standings with finishes and damage summed', () => {
  expect(reportRows(md)).toEqual([
    expect.objectContaining({ tag: 'TOP', finishes: 9, damage: 1600 }),
    expect.objectContaining({ tag: 'MID', finishes: 5, damage: 700 }),
    expect.objectContaining({ tag: 'LOW', finishes: 1, damage: 150 }),
  ]);
  expect(barH(0, 10)).toBe(4);
  expect(barH(10, 10)).toBe(540);
});

test('title, match number, a finishes + damage bar per team, legend', () => {
  render(<FinishDamage tournament={{}} match={{ matchNo: 3 }} matchData={md} />);
  act(() => { jest.advanceTimersByTime(1000); });
  expect(screen.getByText('FINISH & DAMAGE')).toBeTruthy();
  expect(screen.getByText('REPORT')).toBeTruthy();
  expect(screen.getByText('MATCH 3')).toBeTruthy();
  expect(screen.getAllByTestId('fd-col')).toHaveLength(3);
  expect(screen.getAllByTestId('fd-fin').map((b) => b.dataset.value)).toEqual(['9', '5', '1']);
  expect(screen.getAllByTestId('fd-dmg').map((b) => b.dataset.value)).toEqual(['1600', '700', '150']);
  expect(screen.getByTestId('fd-legend').textContent).toBe('DAMAGEFINISHES');
  expect(screen.getByText('1600')).toBeTruthy();
});

test('no damage (manual round) shows only finishes; no data shows a hint and the preview fills demo teams', () => {
  const manual = { teams: [team('A', [2], [0]), team('B', [1], [0])] };
  const { unmount } = render(<FinishDamage tournament={{}} matchData={manual} />);
  expect(screen.queryAllByTestId('fd-dmg')).toHaveLength(0);
  expect(screen.getByTestId('fd-legend').textContent).toBe('FINISHES');
  unmount();
  render(<FinishDamage tournament={{}} matchData={null} />);
  expect(screen.getByText('NO MATCH DATA')).toBeTruthy();
  fireEvent.click(screen.getByText('▶ PREVIEW FINISH & DAMAGE'));
  expect(screen.getAllByTestId('fd-col')).toHaveLength(16);
});

test('tile is Theme13 only and not a Designer slot', () => {
  const view = VIEW_GROUPS.flatMap((g) => g.views).find((v) => v.key === 'FinishDamage');
  expect(view?.themes).toEqual(['Theme13']);
  expect(VIEW_OPTIONS.some((v) => v.key === 'FinishDamage')).toBe(false);
});

test('transparent canvas: no stage background and no tournament logo', () => {
  const { container } = render(<FinishDamage tournament={{ torLogo: 'https://x/logo.png' }} match={{ matchNo: 1 }} matchData={md} />);
  expect(screen.getByTestId('fd-root').style.background).toBe('transparent');
  expect(container.querySelector('img[src*="x/logo.png"]')).toBeNull();
});

test('the overlay asks for the selected match data for this view', () => {
  expect(viewNeedsMatchData('FinishDamage')).toBe(true);
  expect(viewNeedsLiveTier('FinishDamage')).toBe(true);
});
