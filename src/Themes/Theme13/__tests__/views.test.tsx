import React from 'react';
import { act, render } from '@testing-library/react';
import LiveStats from '../on-screen/LiveStats';
import LiveData from '../on-screen/LiveData';
import OverAllData from '../off-screen/OverAllData';
import MatchData from '../off-screen/MatchData';
import Lower from '../on-screen/Lower';
import Intro from '../on-screen/intro';
import MatchFragrs from '../off-screen/MatchFragrs';
import OverallFrags from '../off-screen/OverallFrags';
import { AlertCard } from '../on-screen/Alerts';
import { killsPerMatch } from '../kit';
import { rankingPageCount } from '../../shared/hooks/rankingPager';

// Theme13 (PMGC style): manual events (round.apiEnable off) hide what only the
// game API can know; the signature PMGC screens render their data.
const tournament = { _id: 't', tournamentName: 'BGMI CUP' };
const API_OFF = { _id: 'r', roundName: 'FINALS', apiEnable: false };
const API_ON = { _id: 'r', roundName: 'FINALS', apiEnable: true };

const player = (team: number, i: number, over: Record<string, any> = {}) => ({
  _id: `p${team}-${i}`,
  uId: `u${team}-${i}`,
  playerName: `PLAYER${team}${i}`,
  killNum: i === 0 ? 3 : 1,
  damage: 300,
  assists: 1,
  health: 100,
  healthMax: 100,
  liveState: 0,
  bHasDied: false,
  survivalTime: 900,
  ...over,
});

const team = (n: number, players = [0, 1, 2, 3].map((i) => player(n, i))) => ({
  _id: `team${n}`,
  teamId: `team${n}`,
  slot: n + 1,
  teamTag: `T${n}`,
  teamName: `TEAM NUMBER ${n}`,
  teamLogo: '/def_logo.png',
  placePoints: Math.max(0, 10 - n),
  wwcd: n === 0 ? 1 : 0,
  players,
});

// team 0 has one knocked player
const liveTeams = [team(0, [player(0, 0, { liveState: 4, health: 0 }), player(0, 1), player(0, 2), player(0, 3)]), team(1), team(2)];
const liveMatch = { _id: 'md1', teams: liveTeams } as any;

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

test('Live Stats, API off: no KNOCKED key, a knocked player shows as alive', () => {
  const { container } = render(<LiveStats tournament={tournament} round={API_OFF} match={{ _id: 'm1', map: 'Erangel' }} matchData={liveMatch} />);
  const legend = container.querySelector('[data-testid="t12-legend"]')!;
  expect(legend.textContent).toContain('ALIVE');
  expect(legend.textContent).toContain('ELIMINATED');
  expect(legend.textContent).not.toContain('KNOCKED');
  expect(container.querySelectorAll('[data-bar="knocked"]').length).toBe(0);
  expect(container.textContent).toContain('PTS');
  // the #1 card on top of the list, with the leader's 4 player photos
  expect(container.textContent).toContain('#1');
  expect(container.querySelectorAll('.t13-ls-photo img').length).toBe(4);
  ['FIN.', 'TOT. PTS.', 'STATUS'].forEach((t) => expect(container.textContent).toContain(t));
});

test('Live Stats, API on: KNOCKED key and a red knocked bar', () => {
  const { container } = render(<LiveStats tournament={tournament} round={API_ON} match={{ _id: 'm1', map: 'Erangel' }} matchData={liveMatch} />);
  expect(container.querySelector('[data-testid="t12-legend"]')!.textContent).toContain('KNOCKED');
  expect(container.querySelectorAll('[data-bar="knocked"]').length).toBe(1);
});

test('Live Data: the Live Stats look, this match only, no PTS column', () => {
  const { container } = render(<LiveData tournament={tournament} round={API_OFF} match={{ _id: 'm1', map: 'Erangel' }} matchData={liveMatch} />);
  expect(container.querySelector('[data-testid="t13-top-card"]')).not.toBeNull();
  expect(container.querySelector('[data-testid="t12-legend"]')).not.toBeNull();
  ['FIN.', 'STATUS'].forEach((t) => expect(container.textContent).toContain(t));
  expect(container.textContent).not.toContain('PTS');
});

test('Live Data sorts by this match (placement, then kills), not by the total', () => {
  const mk = (id: string, tag: string, place: number, kills: number) => ({
    _id: id, teamId: id, teamTag: tag, teamName: tag, slot: 1, placePoints: place,
    players: [{ _id: id + 'p', uId: id + 'p', playerName: tag, killNum: kills, liveState: 0, bHasDied: false, health: 100, healthMax: 100 }],
  });
  const md = { _id: 'mdX', teams: [mk('a', 'AAA', 0, 1), mk('b', 'BBB', 10, 0), mk('c', 'CCC', 0, 5)] } as any;
  // AAA leads the event by far; Live Stats (total) puts it first, Live Data (this match) does not
  const overall = { teams: [{ teamId: 'a', teamTag: 'AAA', placePoints: 90, players: [{ killNum: 40 }] }, { teamId: 'b', teamTag: 'BBB', placePoints: 0, players: [] }, { teamId: 'c', teamTag: 'CCC', placePoints: 0, players: [] }] } as any;
  const tags = (c: HTMLElement) => Array.from(c.querySelectorAll('[data-testid="t13-top-card"]')).map((el) => el.textContent || '');
  const d = render(<LiveData tournament={tournament} round={API_OFF} match={{ _id: 'm1', map: 'Erangel' }} matchData={md} overallData={overall} />);
  expect(tags(d.container)[0]).toContain('BBB');
  d.unmount();
  const st = render(<LiveStats tournament={tournament} round={API_OFF} match={{ _id: 'm1', map: 'Erangel' }} matchData={md} overallData={overall} />);
  expect(tags(st.container)[0]).toContain('AAA');
});

test('Overall standings: 16 teams a page in two columns of 8, #1 banner', () => {
  expect(rankingPageCount('Theme13', 'OverAllData', 16)).toBe(1);
  expect(rankingPageCount('Theme13', 'OverAllData', 25)).toBe(2);
  const many = Array.from({ length: 25 }, (_, n) => team(n));
  const { container } = render(<OverAllData tournament={tournament} round={API_ON} matchDatas={[{ _id: 'md1', matchNo: 1, teams: many }]} />);
  act(() => { jest.advanceTimersByTime(3000); });
  expect(container.querySelectorAll('[data-testid="t13-oa-row"]').length).toBe(16);
  ['OVERALL STANDINGS', 'MATCH 1', 'POS. PTS.', 'FIN. PTS.', 'TOT. PTS.', 'DAMAGE', 'KNOCKS', 'AVG. SURV.'].forEach((t) => expect(container.textContent).toContain(t));
});

test('Points standings: 16 a page in two columns of 8, #1 banner with damage/heals/knocks/headshots', () => {
  expect(rankingPageCount('Theme13', 'MatchData', 16)).toBe(1);
  expect(rankingPageCount('Theme13', 'MatchData', 20)).toBe(2);
  const many = Array.from({ length: 16 }, (_, n) => team(n));
  const { container } = render(<MatchData tournament={tournament} round={API_ON} match={{ _id: 'm1', matchNo: 1 }} matchData={{ _id: 'md1', teams: many }} matches={[{}, {}, {}]} />);
  act(() => { jest.advanceTimersByTime(3000); });
  expect(container.querySelectorAll('[data-testid="t13-md-row"]').length).toBe(16);
  ['MATCH STANDINGS', 'GAME 1', 'POS. PTS.', 'FIN. PTS.', 'TOT. PTS.', 'DAMAGE', 'HEALS', 'KNOCKS', 'HEADSHOTS'].forEach((t) => expect(container.textContent).toContain(t));
  expect((container.querySelector('[data-testid="t13-md-root"]') as HTMLElement).style.background).toBe('transparent');
});

test('Match standings: the #1 banner and the WWCD chicken stay gold, whatever the tournament colours', () => {
  const many = Array.from({ length: 4 }, (_, n) => team(n));
  const { container } = render(<MatchData tournament={{ primaryColor: '#0a7a3c', secondaryColor: '#ff0066' }} round={API_ON} match={{ _id: 'm1', matchNo: 2 }} matchData={{ _id: 'md1', teams: many }} />);
  act(() => { jest.advanceTimersByTime(3000); });
  expect(container.textContent).toContain('GAME 2');
  expect(container.textContent).not.toContain('MATCH 2');
  const gold = (container.querySelector('[data-testid="t13-md-gold"]') as HTMLElement).getAttribute('style') || '';
  expect(gold).not.toMatch(/0a7a3c|ff0066|10, 122, 60|255, 0, 102/i);
});

test('Points standings on a manual round: the banner shows points, not API stats', () => {
  const many = Array.from({ length: 4 }, (_, n) => team(n));
  const { container } = render(<MatchData tournament={tournament} round={{ _id: 'r', apiEnable: false }} match={{ _id: 'm1', matchNo: 2 }} matchData={{ _id: 'md1', teams: many }} />);
  act(() => { jest.advanceTimersByTime(3000); });
  const stats = Array.from(container.querySelectorAll('[data-testid="t13-md-stat"]')).map((e) => e.textContent || '');
  expect(stats.map((s) => s.replace(/\d+/g, ''))).toEqual(['POS. PTS', 'FIN. PTS', 'TOT. PTS']);
});

test('Lower bug: round name and MATCH n/N; Intro: the map name', () => {
  const lower = render(<Lower tournament={tournament as any} round={{ _id: 'r', roundName: 'Grand Finals', day: 'Day 1' } as any} match={{ _id: 'm', matchNo: 2 }} totalMatches={18} />);
  expect(lower.container.textContent).toContain('GRAND FINALS - M2');
  expect(lower.container.textContent).toContain('MATCH 2/18');
  lower.unmount();
  const withMap = render(<Lower tournament={tournament as any} round={{ _id: 'r', roundName: 'Grand Finals' } as any} match={{ _id: 'm', matchNo: 1, map: 'Rondo' }} totalMatches={18} />);
  expect(withMap.container.textContent).toContain('GRAND FINALS - M1');
  expect(withMap.container.textContent).toContain('RONDO');
  withMap.unmount();
  const intro = render(<Intro tournament={tournament} round={API_ON} match={{ _id: 'm', matchNo: 2, map: 'Rondo' }} />);
  intro.container.querySelectorAll('button').forEach((b) => b.remove());
  expect(intro.container.textContent).toContain('RONDO');
});

test('K/D = kills ÷ matches the player played', () => {
  expect(killsPerMatch(9, 3)).toBe('3.00');
  expect(killsPerMatch(7, 0)).toBe('0.00');
});

// 3 matches: player u0-0 gets 3 kills each (9 kills / 3 matches = 3.00)
const mds = [1, 2, 3].map((no) => ({ _id: `md${no}`, matchNo: no, teams: [team(0), team(1), team(2)] }));

test('Overall fraggers, API off: FINISHES + K/D + MATCHES only', () => {
  const { container } = render(<OverallFrags tournament={tournament} round={API_OFF} overallData={{ teams: [] } as any} matchDatas={mds as any} />);
  // step the clock: the count-ups start after the cards reveal
  for (let t = 0; t < 4000; t += 250) act(() => { jest.advanceTimersByTime(250); });
  const text = container.textContent || '';
  expect(text).toContain('FINISHES');
  expect(text).toContain('MATCHES');
  expect(text).toContain('K/D');
  expect(text).toContain('3.00');
  expect(text).not.toMatch(/DAMAGE|KNOCK|SURV/);
});

test('Overall fraggers, API on: damage + survival come back', () => {
  const { container } = render(<OverallFrags tournament={tournament} round={API_ON} overallData={{ teams: [] } as any} matchDatas={mds as any} />);
  act(() => { jest.advanceTimersByTime(30000); });
  expect(container.textContent).toContain('DAMAGE');
  expect(container.textContent).toContain('AVG. SURV.');
  expect(container.textContent).toContain('K/D');
});

test('Top 5 fraggers: finishes only without the API, all stats with it', () => {
  const off = render(<MatchFragrs tournament={tournament} round={API_OFF} matchData={liveMatch} />);
  act(() => { jest.advanceTimersByTime(30000); });
  expect(off.container.textContent).toContain('FINISHES');
  expect(off.container.textContent).not.toContain('DAMAGE');
  off.unmount();
  const on = render(<MatchFragrs tournament={tournament} round={API_ON} matchData={liveMatch} />);
  act(() => { jest.advanceTimersByTime(30000); });
  expect(on.container.textContent).toContain('DAMAGE');
  expect(on.container.textContent).toContain('KNOCKS');
  expect(on.container.textContent).toContain('SURV. TIME');
});

test('Alert card: #rank, team name, ELIMINATED', () => {
  const { getByTestId, container } = render(<AlertCard card={{ key: 1, credit: null, team: { teamName: 'Godlike Esports', teamLogo: '/def_logo.png', totalKills: 4, teamRank: 16 } }} phase="stats" s1 s2 s3 contentOn leaving={false} />);
  expect(getByTestId('t12-alert-rank').textContent).toBe('#16');
  expect(getByTestId('t12-alert-name').textContent).toBe('GODLIKE ESPORTS');
  expect(container.textContent).toContain('ELIMINATED');
});

// ── Manual event: every Theme13 overlay shows hand-entered data only ──
import Upper from '../on-screen/Upper';
import LiveFrags from '../on-screen/LiveFrags';
import Achieve from '../on-screen/Achieve';
import Recall from '../on-screen/Recall';
import AirdropInfo from '../on-screen/airdrop';
import Mvp from '../off-screen/mvp';
import EventMvp from '../off-screen/EventMvp';
import MatchSummary from '../off-screen/MatchSummary';
import WwcdStats from '../off-screen/WwcdStats';
import WwcdSummary from '../off-screen/WwcdSummary';

const API_ONLY = /DAMAGE|ASSIST|KNOCK|HEADSHOT|SURV|SMOKE|MOLLY|STUN|GRENADE|AIRDROP|LONGEST|DMG|WWCD CHANCE/;
// a finished match: team 0 won (placePoints 10), some players dead
const finished = {
  _id: 'mdF',
  teams: [team(0), team(1, [0, 1, 2, 3].map((i) => player(1, i, { bHasDied: true, liveState: 5 }))), team(2)].map((t, i) => ({ ...t, placePoints: i === 0 ? 10 : 6 - i })),
} as any;
const finishedMds = [1, 2, 3].map((no) => ({ ...finished, _id: `mdF${no}`, matchNo: no }));
const props = (round: any) => ({ tournament, round, match: { _id: 'm1', matchNo: 1, map: 'Erangel' }, matchData: finished, matchDatas: finishedMds, overallData: { teams: [] } });

const manualViews: [string, React.FC<any>][] = [
  ['Upper', Upper], ['LiveFrags', LiveFrags], ['Achieve', Achieve], ['Mvp', Mvp], ['EventMvp', EventMvp],
  ['MatchSummary', MatchSummary], ['WwcdStats', WwcdStats], ['WwcdSummary', WwcdSummary],
  ['MatchFragrs', MatchFragrs], ['OverallFrags', OverallFrags], ['LiveStats', LiveStats], ['LiveData', LiveData],
];

test.each(manualViews)('%s, API off: no API-only stat is shown', (_name, View) => {
  const { container, unmount } = render(<View {...props(API_OFF)} />);
  act(() => { jest.advanceTimersByTime(30000); });
  // preview buttons sit outside the canvas; ignore them
  container.querySelectorAll('button').forEach((b) => b.remove());
  expect(container.textContent || '').not.toMatch(API_ONLY);
  unmount();
});

test('Airdrop shows nothing in a manual event; Recall is not affected by manual mode', () => {
  expect(() => render(<Recall {...props(API_OFF)} />)).not.toThrow();
  const air = render(<AirdropInfo {...props(API_OFF)} />);
  expect(air.container.querySelector('button')).toBeNull();
});

test('manual MVP: kills, team kills, kill share, place points', () => {
  const { container } = render(<Mvp {...props(API_OFF)} />);
  act(() => { jest.advanceTimersByTime(30000); });
  const text = container.textContent || '';
  ['KILLS', 'TEAM KILLS', 'KILL SHARE', 'PLACE PTS'].forEach((s) => expect(text).toContain(s));
});

test('manual Event MVP petals: K/D, matches, best game, team kills', () => {
  const { container } = render(<EventMvp {...props(API_OFF)} />);
  act(() => { jest.advanceTimersByTime(30000); });
  const text = container.textContent || '';
  ['K/D', 'MATCHES', 'BEST GAME', 'TEAM KILLS', 'TEAM PTS'].forEach((s) => expect(text).toContain(s));
});

test('manual Match Summary: elims, placement, total, top team / fragger / WWCD kills', () => {
  const { container } = render(<MatchSummary {...props(API_OFF)} />);
  act(() => { jest.advanceTimersByTime(30000); });
  const text = container.textContent || '';
  ['ELIMINATIONS', 'PLACEMENT PTS', 'TOTAL POINTS', 'TOP TEAM KILLS', 'TOP FRAGGER KILLS', 'WWCD TEAM KILLS'].forEach((s) => expect(text).toContain(s));
});

test('manual Upper strip: KILLS · ALIVE · PTS instead of throwables', () => {
  const { container } = render(<Upper {...props(API_OFF)} matchData={liveMatch} />);
  act(() => { jest.advanceTimersByTime(25000); });
  expect(container.textContent).toContain('ALIVE');
  expect(container.textContent).not.toMatch(/SMOKE|WWCD/);
});

test('API on keeps the full stats (MVP damage, Match Summary assists)', () => {
  const mvp = render(<Mvp {...props(API_ON)} />);
  act(() => { jest.advanceTimersByTime(30000); });
  expect(mvp.container.textContent).toContain('DAMAGE');
  mvp.unmount();
  const sum = render(<MatchSummary {...props(API_ON)} />);
  act(() => { jest.advanceTimersByTime(30000); });
  expect(sum.container.textContent).toContain('ASSISTS');
});

test('the tournament primary colour is the accent; type is AGENCYB; alive bars are a deep accent shade (BGIS style)', () => {
  const { container } = render(
    <LiveStats tournament={{ primaryColor: '#0a7a3c', secondaryColor: '#ffcc00' }} round={API_OFF} match={{ _id: 'm1', map: 'Erangel' }} matchData={liveMatch} />
  );
  const html = container.innerHTML;
  expect(html.includes('rgb(10, 122, 60)') || /#0a7a3c/i.test(html)).toBe(true);
  // mix('#0a7a3c', black, 0.35) = #074f27
  expect(container.querySelector('[data-bar="alive"] > div')!.getAttribute('style')).toContain('rgb(7, 79, 39)');
  expect(html).toMatch(/AGENCYB/);
  expect(html).not.toMatch(/Barlow|Saira/);
});
