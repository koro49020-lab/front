import React from 'react';
import { act, render } from '@testing-library/react';
import HighlightSchedule from '../off-screen/HighlightSchedule';
import { parseMatchTime } from '../off-screen/HighlightSchedule';
import MatchFragrs from '../off-screen/MatchFragrs';
import OverallFrags from '../off-screen/OverallFrags';
import OverAllData from '../off-screen/OverAllData';
import LiveStats from '../on-screen/LiveStats';
import { applyLogoFlagSetting } from '../../shared/hooks/logoFlagSwitch';
import { demoTeams } from '../kit';

// Smoke tests: the new / changed Theme10 views render with real-shaped data.
const tournament = { primaryColor: '#e3141b', secondaryColor: '#ff7a00' };
const teams = demoTeams(8).map((t, i) => ({ ...t, teamName: `${t.teamTag} VERY LONG FULL TEAM NAME ${i}`, players: t.players.map((p: any) => ({ ...p, rank: i + 1 })) }));
const md = (id: string) => ({ _id: `md${id}`, matchId: id, teams });
const matches = [
  { _id: '1', matchNo: 1, map: 'Erangel' },
  { _id: '2', matchNo: 2, map: 'Miramar', time: '7:30 PM' },
  { _id: '3', matchNo: 3, map: 'Sanhok' },
];

// Switch settings older than the last one are ignored, and fake timers move Date.now() between
// tests — so stamps must only ever go up.
let stampSeq = Date.now() + 1e9;
const nextStamp = () => ++stampSeq;

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

test('HighlightSchedule: top 8 table, MVP card for played, map cards for the rest, timer text box', () => {
  const { container } = render(<HighlightSchedule tournament={tournament} round={{ roundName: 'Grand Finals', day: 3 }} matches={matches} matchDatas={[md('1')]} />);
  act(() => { jest.advanceTimersByTime(3000); });
  const text = container.textContent || '';
  expect(text).toContain('MVP');
  expect(text).toContain('MIRAMAR');
  expect(text).toContain('GRAND FINALS');
  expect(text).toContain('MATCH 2 / 3');
  expect(text).toContain('STARTS IN');
  expect(text).toContain('#8');
  expect(text).toContain('TOTAL PTS');
});

test('HighlightSchedule: the controller changes the text box and runs the timer', () => {
  const { timerActions } = require('../scheduleTimer');
  const { container } = render(<HighlightSchedule tournament={tournament} matches={matches} matchDatas={[md('1')]} />);
  act(() => { timerActions.label('BREAK'); timerActions.start(77_000); });
  act(() => { jest.advanceTimersByTime(1000); });
  expect(container.textContent).toContain('BREAK');
  expect(container.textContent).toMatch(/01:1[67]/);
  act(() => { timerActions.label('HIGHLIGHTS'); timerActions.clear(); });
  expect(container.textContent).toContain('HIGHLIGHTS');
});

test('HighlightSchedule: the table pages 8 teams at a time every 25 s, to the last team', () => {
  const all = demoTeams(16);
  const { container } = render(<HighlightSchedule tournament={tournament} matches={matches} matchDatas={[{ _id: 'mdx', matchId: '1', teams: all }]} />);
  act(() => { jest.advanceTimersByTime(3000); });
  expect(container.textContent).toContain('#8');
  expect(container.textContent).not.toContain('#16');
  expect(container.textContent).toContain('1/2');
  act(() => { jest.advanceTimersByTime(25_000); });
  expect(container.textContent).toContain('#16');
  expect(container.textContent).toContain('2/2');
  act(() => { jest.advanceTimersByTime(25_000); });
  expect(container.textContent).toContain('1/2');
});

test('HighlightSchedule: PARTICIPATING TEAMS swaps the table for a one-by-one team showcase', () => {
  const { timerActions } = require('../scheduleTimer');
  const withPhotos = teams.map((t: any, i: number) => (i === 0 ? { ...t, players: t.players.map((pl: any) => ({ ...pl, picUrl: 'https://res.cloudinary.com/x/image/upload/p.png' })) } : t));
  const { container } = render(<HighlightSchedule tournament={tournament} matches={matches} matchDatas={[{ _id: 'mdp', matchId: '1', teams: withPhotos }]} />);
  act(() => { timerActions.showcaseSec(5); timerActions.showcase(true); });
  act(() => { jest.advanceTimersByTime(1000); });
  expect(container.textContent).toContain('PARTICIPATING TEAMS');
  expect(container.textContent).toContain('1 / 8');
  expect(container.textContent).not.toContain('TOTAL PTS');
  // team 1 has photos: 4 diamond photos
  expect(container.querySelectorAll('img[src*="p.png"]').length).toBeGreaterThanOrEqual(4); // + the MVP card
  act(() => { jest.advanceTimersByTime(5000); });
  expect(container.textContent).toContain('2 / 8');
  // team 2 has no photos: still 4 diamonds, default characters
  expect(container.querySelectorAll('img[src*="def_char"]').length).toBeGreaterThanOrEqual(4);
  act(() => { timerActions.showcase(false); });
  expect(container.textContent).toContain('TOTAL PTS');
});

test('HighlightSchedule: the controller HIGHLIGHT = STATS shows the WWCD team instead of the MVP', () => {
  const { timerActions } = require('../scheduleTimer');
  act(() => { timerActions.highlight('stats'); });
  const { container } = render(<HighlightSchedule tournament={tournament} matches={matches} matchDatas={[md('1')]} />);
  act(() => { jest.advanceTimersByTime(3000); });
  expect(container.textContent).not.toContain('MVP');
  act(() => { timerActions.highlight('mvp'); });
  expect(container.textContent).toContain('MVP');
});

test('HighlightSchedule: switching MVP / STATS replays only the played match cards', () => {
  const { timerActions } = require('../scheduleTimer');
  act(() => { timerActions.showcase(false); timerActions.highlight('mvp'); });
  const { container, getByText } = render(<HighlightSchedule tournament={tournament} round={{ roundName: 'Grand Finals' }} matches={matches} matchDatas={[md('1')]} />);
  act(() => { jest.advanceTimersByTime(3000); });
  const row = () => getByText('#8').parentElement as HTMLElement;
  expect(row().style.opacity).toBe('1');
  act(() => { timerActions.highlight('stats'); });
  act(() => { jest.advanceTimersByTime(50); });
  // the table and the header did not close / replay
  expect(row().style.opacity).toBe('1');
  expect(container.textContent).toContain('GRAND FINALS');
  act(() => { jest.advanceTimersByTime(3000); });
  expect(container.textContent).not.toContain('MVP');
  act(() => { timerActions.highlight('mvp'); });
});

test('parseMatchTime reads 24h and am/pm times', () => {
  const now = new Date(2026, 11, 6, 18, 0, 0);
  expect(new Date(parseMatchTime('19:30', now)!).getHours()).toBe(19);
  expect(new Date(parseMatchTime('7:30 PM', now)!).getMinutes()).toBe(30);
  expect(parseMatchTime('soon', now)).toBeNull();
});

test('MatchFragrs: five fraggers', () => {
  const { container } = render(<MatchFragrs tournament={tournament} matchData={md('1')} />);
  act(() => { jest.advanceTimersByTime(4000); });
  expect(container.textContent).toContain('#5');
  expect(container.textContent).toContain('FRAGGERS');
});

test('OverallFrags: top 20 fraggers on one page', () => {
  // drawn straight away: no preview click, no timers
  const { container } = render(<OverallFrags tournament={tournament} matchDatas={[md('1'), md('2')]} matches={matches} />);
  const text = container.textContent || '';
  expect(text).toContain('TOP 20');
  expect(text).toContain('AVG DMG');
  expect(text).not.toContain('PREVIEW');
  // 20 rows → 20 photos + 20 logos
  expect(container.querySelectorAll('img').length).toBeGreaterThanOrEqual(40);
});

test('OverallFrags: shows demo rows when there is no match data yet', () => {
  const { container } = render(<OverallFrags tournament={tournament} matchDatas={[]} />);
  expect(container.querySelectorAll('img').length).toBeGreaterThanOrEqual(40);
});

test('OverallFrags: TOP 5 CARDS switch shows #1–#5 as cards and #6–#20 as a list, and back', () => {
  const { container, getByText } = render(<OverallFrags tournament={tournament} matchDatas={[md('1'), md('2')]} matches={matches} />);
  act(() => { getByText('TOP 5 CARDS + LIST').click(); });
  act(() => { jest.advanceTimersByTime(4000); });
  const text = container.textContent || '';
  expect(text).toContain('#1');
  expect(text).toContain('#5');
  expect(text).not.toContain('#6');
  expect(text).toContain('ELIMS');
  // three list columns for ranks 6…20
  expect((text.match(/#PLAYER/g) || []).length).toBe(3);
  expect(window.localStorage.getItem('theme10.overallFragsLayout')).toBe('cards');
  act(() => { getByText('LIST').click(); });
  expect(container.textContent).not.toContain('#1');
  expect(window.localStorage.getItem('theme10.overallFragsLayout')).toBe('list');
});

test('OverallFrags: TOP 5 CARDS ONLY shows just the five cards, no list', () => {
  const { container, getByText } = render(<OverallFrags tournament={tournament} matchDatas={[md('1'), md('2')]} matches={matches} />);
  act(() => { getByText('TOP 5 CARDS ONLY').click(); });
  act(() => { jest.advanceTimersByTime(4000); });
  const text = container.textContent || '';
  expect(text).toContain('TOP 5');
  expect(text).not.toContain('TOP 20FRAGGERS'); // title (the controller caption says TOP 20 LAYOUT)
  expect(text).toContain('#1');
  expect(text).toContain('#5');
  expect(text).not.toContain('#PLAYER');
  expect(window.localStorage.getItem('theme10.overallFragsLayout')).toBe('top5');
  act(() => { getByText('LIST').click(); });
});

test('OverAllData: full team names', () => {
  const { container } = render(<OverAllData tournament={tournament} matches={matches as any} matchDatas={[md('1')]} />);
  act(() => { jest.advanceTimersByTime(3000); });
  expect(container.textContent).toContain('VERY LONG FULL TEAM NAME');
});

test('LiveStats: #1 STATS shows the leader averages', () => {
  act(() => { applyLogoFlagSetting({ on: true, seconds: 5, topStats: true, stamp: nextStamp() }); });
  const { container } = render(<LiveStats tournament={tournament} matchData={md('1') as any} matchDatas={[md('1')]} />);
  act(() => { jest.advanceTimersByTime(2000); });
  expect(container.textContent).toContain('TEAM STATS');
  expect(container.textContent).toContain('AVG.SURV.TIME');
  act(() => { applyLogoFlagSetting({ on: true, seconds: 5, topStats: false, stamp: nextStamp() }); });
});

test('overallSum: range labels', () => {
  const { rangeLabel } = require('../overallSum');
  expect(rangeLabel([3, 1, 2, 12, 4, 5, 6, 7, 8, 9, 10, 11])).toBe('M1-12');
  expect(rangeLabel([1, 2, 3, 5, 7, 8])).toBe('M1-3,5,7-8');
  expect(rangeLabel([])).toBe('');
});

test('OverAllData: no WWCD, summed matches in one column, the rest a column each', () => {
  const { setSummed } = require('../overallSum');
  act(() => { setSummed('r1', ['1', '2']); });
  const { container } = render(<OverAllData tournament={tournament} round={{ _id: 'r1', roundName: 'Finals' }} matches={matches as any} matchDatas={[md('1'), md('2')]} />);
  act(() => { jest.advanceTimersByTime(3000); });
  const text = container.textContent || '';
  expect(text).not.toContain('WWCD');
  expect(text).toContain('M1-2');
  expect(text).toContain('M3');
  expect(text).not.toMatch(/M1(?!-)/);
  // the sum equals TOTAL PTS when every played match is summed
  const heads = Array.from(container.querySelectorAll('span')).map((s) => s.textContent);
  expect(heads).toContain('M1-2');
  act(() => { setSummed('r1', []); });
});

test('timer: with no manual timer it loops 5:00 forever; START overrides, RESET goes back', () => {
  const { autoLoopLeft, shownLeft, timerActions, getScheduleTimer } = require('../scheduleTimer');
  expect(autoLoopLeft(0)).toBe(300_000);
  expect(autoLoopLeft(60_000)).toBe(240_000);
  expect(autoLoopLeft(299_999)).toBe(1);
  expect(autoLoopLeft(300_000)).toBe(300_000);
  act(() => { timerActions.clear(); });
  expect(shownLeft(getScheduleTimer(), 120_000)).toBe(180_000);
  act(() => { timerActions.start(77_000); });
  expect(shownLeft(getScheduleTimer())).toBeLessThanOrEqual(77_000);
  act(() => { timerActions.clear(); });
  const { container } = render(<HighlightSchedule tournament={tournament} matches={matches} matchDatas={[md('1')]} />);
  expect(container.textContent).toMatch(/0[0-5]:\d\d/);
});
