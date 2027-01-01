import React from 'react';
import { render, screen, act, fireEvent } from '@testing-library/react';
import MatchSummary from '../off-screen/MatchSummary';
import OverallFrags from '../off-screen/OverallFrags';
import MatchData from '../off-screen/MatchData';
import OverAllData from '../off-screen/OverAllData';

jest.useFakeTimers();
// step the fake clock so React runs effects between timers (count-ups start after their reveal)
const play = (ms: number) => { for (let t = 0; t < ms; t += 250) act(() => { jest.advanceTimersByTime(250); }); };

const player = (t: number, i: number, k: number) => ({
  _id: `p${t}${i}`, uId: `u${t}${i}`, playerName: `T${t}P${i}`, killNum: k, damage: k * 100, knockouts: k, assists: 1,
  headShotNum: 1, killNumInVehicle: 0, killNumByGrenade: 0, survivalTime: 1200, health: 0, healthMax: 100, liveState: 5, bHasDied: true,
});
const team = (t: number) => ({
  _id: `t${t}`, teamId: `t${t}`, slot: t + 1, teamTag: `TAG${t}`, teamName: `TEAM ${t}`, teamLogo: '/def_logo.png', placePoints: Math.max(0, 10 - t), rank: t + 1,
  players: [0, 1, 2, 3].map((i) => player(t, i, (t + i) % 4)),
});
const md = (no: number, n = 4) => ({ _id: `md${no}`, matchNo: no, teams: Array.from({ length: n }, (_, t) => team(t)) });

test('Match Summary: 6 white + accent tiles that play 3 steps, API-on totals', () => {
  render(<MatchSummary tournament={{ primaryColor: '#5A2CF0' }} round={{ apiEnable: true }} match={{ matchNo: 3 }} matchData={md(3)} />);
  const tiles = () => screen.getAllByTestId('t13-ms-tile');
  expect(tiles()).toHaveLength(6);
  expect(tiles().map((t) => t.dataset.step)).toEqual(['0', '0', '0', '0', '0', '0']);
  act(() => { jest.advanceTimersByTime(400); });
  expect(tiles()[0].dataset.step).toBe('1');
  play(3000);
  expect(tiles().map((t) => t.dataset.step)).toEqual(['3', '3', '3', '3', '3', '3']);
  expect(screen.getByText('MATCH SUMMARY')).toBeTruthy();
  expect(screen.getByText('MATCH 3')).toBeTruthy();
  ['ELIMINATIONS', 'ASSISTS', 'KNOCKOUTS', 'VEHICLE KILLS', 'GRENADE KILLS', 'HEADSHOTS'].forEach((l) => expect(screen.getByText(l)).toBeTruthy());
  expect(screen.getAllByTestId('t13-ms-per').length).toBe(3);
  expect(screen.getByTestId('t13-ms-root').style.background).toBe('transparent');
});

test('Match Summary preview with no data plays dummy totals', () => {
  render(<MatchSummary tournament={{}} round={{ apiEnable: true }} matchData={null} />);
  expect(screen.getByText('WAITING FOR MATCH DATA')).toBeTruthy();
  fireEvent.click(screen.getByText('▶ PREVIEW MATCH SUMMARY'));
  play(4000);
  expect(screen.getAllByTestId('t13-ms-tile')).toHaveLength(6);
  expect(screen.getByText('128')).toBeTruthy();
});

test('Overall fraggers: Top Players cards with all-games totals', () => {
  render(<OverallFrags tournament={{}} round={{ apiEnable: true, roundName: 'Grand Finals' }} matchDatas={[md(1), md(2), md(3)]} />);
  play(4000);
  expect(screen.getByText('OVERALL TOP PLAYERS')).toBeTruthy();
  expect(screen.getByText('GRAND FINALS · ALL 3 GAMES')).toBeTruthy();
  expect(screen.getAllByTestId('t13-frag-hero')).toHaveLength(1);
  expect(screen.getAllByTestId('t13-frag-card')).toHaveLength(4);
  ['FINISHES', 'K/D', 'DAMAGE', 'KNOCKS', 'AVG. SURV.'].forEach((l) => expect(screen.getAllByText(l)).toHaveLength(5));
  expect(screen.getByTestId('t13-ofrag-root').style.background).toBe('transparent');
});

test('no PAGE n/N label on Match Standings or Overall Standings, even with 2 pages', () => {
  const a = render(<MatchData tournament={{}} round={{ apiEnable: true }} match={{ matchNo: 1 }} matchData={md(1, 20)} />);
  act(() => { jest.advanceTimersByTime(3000); });
  expect(a.container.textContent).not.toMatch(/PAGE \d/);
  a.unmount();
  const b = render(<OverAllData tournament={{}} round={{ apiEnable: true }} match={{ matchNo: 2 }} matchDatas={[md(1, 20), md(2, 20)]} />);
  act(() => { jest.advanceTimersByTime(3000); });
  expect(b.container.textContent).not.toMatch(/PAGE \d/);
});
