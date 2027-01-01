import React from 'react';
import { act, render } from '@testing-library/react';
import Upper from '../on-screen/Upper';

jest.mock('../../shared/hooks/observedPlayer', () => ({ useObservedTeamId: () => '' }));

const player = (t: number, i: number, over: Record<string, any> = {}) => ({
  _id: `p${t}${i}`, uId: `u${t}${i}`, playerName: `P${t}${i}`, killNum: 0,
  health: 100, healthMax: 100, liveState: 0, bHasDied: false, picUrl: '', ...over,
});
const team = (t: number, over: Record<string, any> = {}) => ({
  _id: `t${t}`, teamId: `t${t}`, slot: t + 1, teamTag: `TAG${t}`, teamLogo: '/def_logo.png', placePoints: 10 - t,
  players: [0, 1, 2, 3].map((i) => player(t, i)), ...over,
});

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

test('top 5 alive teams, each with all 4 player photos; a dead player is greyed', () => {
  const teams = Array.from({ length: 8 }, (_, t) => team(t));
  teams[1] = team(1, { players: [0, 1, 2, 3].map((i) => player(1, i, i === 0 ? { bHasDied: true, liveState: 5, health: 0 } : {})) });
  const { container } = render(<Upper tournament={{}} round={{ apiEnable: true }} matchData={{ _id: 'md', teams } as any} />);
  act(() => { jest.advanceTimersByTime(100); });
  const bands = container.querySelectorAll('[data-testid="t13-upper-photos"]');
  expect(bands).toHaveLength(5);
  bands.forEach((b) => expect(b.querySelectorAll('img')).toHaveLength(4));
  expect(container.querySelectorAll('[data-photo="dead"]')).toHaveLength(1);
  expect(container.textContent).toContain('TAG0');
  expect(container.textContent).not.toContain('TAG5');
});

test('a team with fewer than 4 players still gets 4 photo spots', () => {
  const teams = [team(0, { players: [player(0, 0)] })];
  const { container } = render(<Upper tournament={{}} round={{ apiEnable: true }} matchData={{ _id: 'md', teams } as any} />);
  expect(container.querySelectorAll('[data-testid="t13-upper-photos"] img')).toHaveLength(4);
});
