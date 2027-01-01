import React from 'react';
import { render, screen, act, fireEvent } from '@testing-library/react';
import MatchFragrs from '../off-screen/MatchFragrs';

jest.useFakeTimers();

const player = (t: number, i: number, kills: number) => ({
  _id: `p${t}${i}`, uId: `u${t}${i}`, playerName: `T${t}P${i}`, killNum: kills, damage: kills * 150, knockouts: kills + 1,
  survivalTime: 1500 + i, health: 0, healthMax: 100, liveState: 5, bHasDied: true,
});
const team = (t: number, kills: number[]) => ({
  _id: `t${t}`, teamId: `t${t}`, slot: t + 1, teamTag: `TAG${t}`, teamLogo: '/def_logo.png', placePoints: 5 - t, rank: t + 1,
  players: kills.map((k, i) => player(t, i, k)),
});
const md = { _id: 'md', teams: [team(0, [9, 1, 0, 0]), team(1, [7, 6, 2, 0]), team(2, [7, 6, 0, 0])] };

test('title, match number, one hero + 4 cards, API-on stat rows', () => {
  render(<MatchFragrs tournament={{}} round={{ apiEnable: true }} match={{ matchNo: 1 }} matchData={md as any} />);
  act(() => { jest.advanceTimersByTime(3000); });
  expect(screen.getByText('TOP PLAYERS')).toBeTruthy();
  expect(screen.getByText('MATCH 1')).toBeTruthy();
  expect(screen.getAllByTestId('t13-frag-hero')).toHaveLength(1);
  expect(screen.getAllByTestId('t13-frag-card')).toHaveLength(4);
  ['FINISHES', 'SURV. TIME', 'DAMAGE', 'KNOCKS'].forEach((l) => expect(screen.getAllByText(l)).toHaveLength(5));
  expect(screen.getByTestId('t13-frag-hero').textContent).toContain('T0P0');
});

test('manual round: finishes and kill share only; transparent canvas; preview fills dummy players', () => {
  const { container } = render(<MatchFragrs tournament={{}} round={{ apiEnable: false }} match={{ matchNo: 2 }} matchData={{ teams: [] } as any} />);
  expect(screen.getByText('WAITING FOR MATCH DATA')).toBeTruthy();
  expect(screen.getByTestId('t13-frag-root').style.background).toBe('transparent');
  fireEvent.click(screen.getByText('▶ PREVIEW TOP PLAYERS'));
  act(() => { jest.advanceTimersByTime(3000); });
  expect(screen.getAllByText('FINISHES')).toHaveLength(5);
  expect(screen.getAllByText('KILL SHARE')).toHaveLength(5);
  expect(container.textContent).not.toMatch(/KNOCK|DAMAGE|SURV/);
  expect(container.textContent).toContain('WFXGOTENN');
});
