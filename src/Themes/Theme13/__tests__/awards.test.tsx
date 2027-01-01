import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import Champions from '../off-screen/Champions';
import FirstRunnerUp from '../off-screen/1stRunnerUp';
import SecondRunnerUp from '../off-screen/2ndRunnerUp';
import EventMvp from '../off-screen/EventMvp';

const pl = (id: string, name: string, k: number, pic: string | undefined = 'https://x.test/' + id + '.png') => ({ _id: id, uId: id, playerName: name, killNum: k, damage: k * 100, knockouts: k, assists: 1, picUrl: pic });
const team = (id: string, tag: string, name: string, place: number, kills: number[]) => ({
  _id: id, teamId: id, teamTag: tag, teamName: name, teamLogo: `/${tag}.png`, slot: 1, placePoints: place,
  players: kills.map((k, i) => pl(`${id}p${i}`, `${tag}${i}`, k)),
});
const md = { _id: 'm1', teams: [team('a', 'SOUL', 'IQOOSOUL', 20, [5, 4, 3, 2]), team('b', 'GE', 'GODLIKE', 10, [3, 2, 1, 1]), team('c', 'TX', 'TEAM X', 6, [1, 1, 1, 0])] };
const overall = { teams: md.teams };
const props = { tournament: { tournamentName: 'BGIS 2026' }, round: { apiEnable: true, roundName: 'FINALS' }, overallData: overall, matchDatas: [md] };

describe('Theme13 award screens (champ.PNG)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each([
    [Champions, 'CHAMPIONS', 'IQOOSOUL'],
    [FirstRunnerUp, '1ST RUNNER UP', 'GODLIKE'],
    [SecondRunnerUp, '2ND RUNNER UP', 'TEAM X'],
  ])('%p: gold title, team name in the band, roster, tapes', (View: any, title, name) => {
    const v = render(<View {...props} />);
    act(() => { jest.advanceTimersByTime(4000); });
    const t = v.getByTestId('t13-aw-title');
    expect(t.textContent).toBe(title);
    expect(t.style.color).toBe('transparent'); // gold gradient text
    expect(v.getByTestId('t13-aw-name').textContent).toBe(name);
    expect(v.getAllByTestId('t13-aw-player')).toHaveLength(4);
    expect(v.getAllByTestId('t13-aw-tape').length).toBeGreaterThanOrEqual(2);
    expect(v.container.textContent).toContain('BGIS 2026');
    expect(v.container.innerHTML).toContain('AGENCYB');
  });

  it('only players who played AND have a photo, at most 4', () => {
    const a = team('a', 'SOUL', 'IQOOSOUL', 20, [5, 4, 3, 2]);
    a.players.push(pl('ap4', 'NOPIC', 9, ''), pl('ap5', 'DEFPIC', 9, '/def_char_2.avif'), pl('ap6', 'FIFTH', 0));
    const md2 = { _id: 'm2', teams: [{ ...a, players: a.players.slice(0, 4) }] };
    const bench = pl('bench', 'BENCH', 0); // on the roster, never in a match
    const ov = { teams: [{ ...a, players: [...a.players, bench] }] };
    const v = render(<Champions {...props} overallData={ov} matchDatas={[{ _id: 'm1', teams: [a] }, md2]} />);
    act(() => { jest.advanceTimersByTime(4000); });
    const srcs = v.getAllByTestId('t13-aw-player').map((el) => el.querySelector('img')!.getAttribute('src') || '');
    expect(srcs).toHaveLength(4);
    srcs.forEach((u) => expect(u).not.toMatch(/def_char|bench|ap4|ap5|ap6/));
  });

  it('live shape: no per-match list (server sends none) → photos from the overall roster', () => {
    const a = team('a', 'SOUL', 'IQOOSOUL', 20, [5, 4, 3, 2]);
    a.players.push(pl('ap4', 'NOPIC', 9, '/def_char_3.avif'), pl('ap5', 'FIFTH', 0));
    const v = render(<Champions {...props} overallData={{ teams: [a] }} matchDatas={[]} />);
    act(() => { jest.advanceTimersByTime(4000); });
    const srcs = v.getAllByTestId('t13-aw-player').map((el) => el.querySelector('img')!.getAttribute('src') || '');
    expect(srcs).toHaveLength(4);
    srcs.forEach((u) => expect(u).not.toMatch(/def_char|ap4|ap5/));
  });

  it('played players without a photo get their default character; photo players come first', () => {
    const a = team('a', 'SOUL', 'IQOOSOUL', 20, [5, 4]);
    a.players = [...a.players.map((p: any) => ({ ...p, picUrl: '' })), pl('ph1', 'PHOTO', 0)];
    const v = render(<Champions {...props} overallData={{ teams: [a] }} matchDatas={[{ _id: 'm1', teams: [a] }]} />);
    act(() => { jest.advanceTimersByTime(4000); });
    const srcs = v.getAllByTestId('t13-aw-player').map((el) => el.querySelector('img')!.getAttribute('src') || '');
    expect(srcs).toHaveLength(3);
    expect(srcs.filter((u) => /def_char/.test(u))).toHaveLength(2);
    expect(srcs.some((u) => /ph1/.test(u))).toBe(true);
    expect(v.getByTestId('t13-aw-name').textContent).toBe('IQOOSOUL');
  });

  it('Event MVP: one big player, EVENT MVP, name + API stats', () => {
    const v = render(<EventMvp {...props} />);
    act(() => { jest.advanceTimersByTime(4000); });
    expect(v.getByTestId('t13-aw-title').textContent).toBe('EVENT MVP');
    expect(v.getAllByTestId('t13-aw-player')).toHaveLength(1);
    expect(v.getByTestId('t13-aw-name').textContent).toBe('SOUL SOUL0');
    ['FINISHES', 'KNOCKS', 'DAMAGE', 'ASSISTS', 'MATCHES'].forEach((s) => expect(v.getByTestId('t13-aw-stats').textContent).toContain(s));
  });

  it('PREVIEW plays demo data when there is none', () => {
    const v = render(<Champions tournament={{}} round={null} overallData={null} matchDatas={[]} />);
    expect(v.container.textContent).toContain('NO OVERALL DATA');
    fireEvent.click(v.getByText('▶ PREVIEW CHAMPIONS'));
    act(() => { jest.advanceTimersByTime(4000); });
    expect(v.getByTestId('t13-aw-name').textContent).toBe('DUMMY ESPORTS');
    expect(v.getAllByTestId('t13-aw-player')).toHaveLength(4);
  });
});
