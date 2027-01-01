import React from 'react';
import { act, render, within } from '@testing-library/react';
import HighlightSchedule, { participatingTeams } from '../off-screen/HighlightSchedule';
import { timerActions } from '../scheduleTimer';

// Theme13 HIGHLIGHT SCHEDULE: transparent break screen, SCHEDULE column ⇄
// PARTICIPATING TEAMS, text + countdown set from the controller.
const tournament = { primaryColor: '#5A2CF0' };
const maps = ['Rondo', 'Erangel', 'Erangel', 'Erangel', 'Miramar', 'Miramar', 'Sanhok'];
const matches = maps.map((map, i) => ({ _id: `m${i}`, matchNo: i + 1, map }));
const team = (i: number) => ({ _id: `t${i}`, teamId: `t${i}`, teamTag: `TAG${i}`, teamName: `TEAM ${i}`, slot: i, teamLogo: '/def_logo.png', players: [] });
const matchDatas = [{ matchId: 'm0', teams: Array.from({ length: 14 }, (_, i) => team(14 - i)) }];

afterEach(() => {
  act(() => { timerActions.column('schedule'); timerActions.clear(); timerActions.label('SHOW STARTS IN'); });
});

test('canvas is transparent and shows the schedule column (max 6 cards)', () => {
  const { container } = render(<HighlightSchedule tournament={tournament} matches={matches} matchDatas={[]} />);
  const { getByText, queryByText } = within(container);
  const root = container.firstElementChild as HTMLElement;
  expect(root.style.background).toBe('transparent');
  expect(getByText('SCHEDULE')).toBeTruthy();
  expect(getByText('MATCH 1')).toBeTruthy();
  expect(getByText('MATCH 6')).toBeTruthy();
  expect(queryByText('MATCH 7')).toBeNull();
  expect(getByText('SHOW STARTS IN')).toBeTruthy();
});

test('text and countdown follow the controller', () => {
  const { container } = render(<HighlightSchedule tournament={tournament} matches={matches} matchDatas={[]} />);
  const { getByText, queryByText } = within(container);
  act(() => { timerActions.label('SHOW ENDS IN'); timerActions.start(5 * 60_000); });
  expect(getByText('SHOW ENDS IN')).toBeTruthy();
  expect(getByText(/0[45]:\d\d/)).toBeTruthy();
});

test('PARTICIPATING TEAMS swaps the column for the teams in slot order, 6 a page', () => {
  const { container } = render(<HighlightSchedule tournament={tournament} matches={matches} matchDatas={matchDatas} />);
  const { getByText, queryByText } = within(container);
  act(() => { timerActions.column('teams'); });
  expect(getByText('PARTICIPATING TEAMS')).toBeTruthy();
  expect(getByText('TAG1')).toBeTruthy();
  expect(getByText('TAG6')).toBeTruthy();
  expect(queryByText('TAG7')).toBeNull();
  expect(getByText('1 / 3')).toBeTruthy();
  expect(queryByText('MATCH 1')).toBeNull();
});

test('participatingTeams: each team once, slot order', () => {
  const list = participatingTeams([{ teams: [team(3), team(1)] }, { teams: [team(2), team(1)] }]);
  expect(list.map((t) => t.teamTag)).toEqual(['TAG1', 'TAG2', 'TAG3']);
});

test('with no manual timer the countdown loops 5:00; START overrides it', () => {
  const { autoLoopLeft, shownLeft, getScheduleTimer } = require('../scheduleTimer');
  expect(autoLoopLeft(30_000)).toBe(270_000);
  expect(autoLoopLeft(300_000)).toBe(300_000);
  const { container } = render(<HighlightSchedule tournament={tournament} matches={matches} matchDatas={[]} />);
  expect(within(container).getByText(/^0[0-5]:\d\d$/)).toBeTruthy();
  act(() => { timerActions.start(42 * 60_000); });
  expect(shownLeft(getScheduleTimer())).toBeGreaterThan(41 * 60_000);
  expect(within(container).getByText(/^4[12]:\d\d$/)).toBeTruthy();
});
