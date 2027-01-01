import React from 'react';
import { act, render } from '@testing-library/react';
import LiveStats from '../on-screen/LiveStats';

// the observer camera is on team t2 (normally read from the local relay)
jest.mock('../../shared/hooks/observedPlayer', () => ({ useObservedTeamId: () => 't2' }));

// Theme13 Live Stats: bullet while firing, orange glow on the observed team,
// ELIMINATED / RECALLED on the #1 card like on the rows.
const player = (t: number, i: number, over: Record<string, any> = {}) => ({
  _id: `p${t}${i}`, uId: `u${t}${i}`, playerName: `P${t}${i}`, killNum: t === 0 ? 2 : 0,
  health: 100, healthMax: 100, liveState: 0, bHasDied: false, ...over,
});
const team = (t: number, over: Record<string, any> = {}) => ({
  _id: `t${t}`, teamId: `t${t}`, slot: t + 1, teamTag: `TAG${t}`, teamName: `TEAM ${t}`, teamLogo: '/def_logo.png', placePoints: 0,
  players: [0, 1, 2, 3].map((i) => player(t, i)), ...over,
});
const API_ON = { apiEnable: true };
const API_OFF = { apiEnable: false };
const match = { _id: 'm1', map: 'Erangel' };

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

test('a firing team gets the bullet in place of its rank (API on only)', () => {
  const teams = [team(0), team(1, { players: [0, 1, 2, 3].map((i) => player(1, i, i === 0 ? { isFiring: true } : {})) }), team(2)];
  const on = render(<LiveStats tournament={{}} round={API_ON} match={match} matchData={{ _id: 'md', teams } as any} />);
  expect(on.container.querySelectorAll('[data-firing="1"]').length).toBe(1);
  on.unmount();
  const off = render(<LiveStats tournament={{}} round={API_OFF} match={match} matchData={{ _id: 'md', teams } as any} />);
  expect(off.container.querySelectorAll('[data-firing="1"]').length).toBe(0);
});

test('the observed team glows orange', () => {
  const { container } = render(<LiveStats tournament={{}} round={API_ON} match={match} matchData={{ _id: 'md', teams: [team(0), team(1), team(2)] } as any} />);
  const glows = container.querySelectorAll('[data-observed="1"]');
  expect(glows.length).toBe(1);
  expect(glows[0].getAttribute('style')).toMatch(/#FF8A1F|255, ?138, ?31/i);
});

test('the #1 card shows ELIMINATED when the leading team is wiped', () => {
  const alive = [team(0), team(1), team(2)];
  const { container, rerender } = render(<LiveStats tournament={{}} round={API_ON} match={match} matchData={{ _id: 'md', teams: alive } as any} />);
  const card = () => container.querySelector('[data-testid="t13-top-card"]')!;
  expect(card().textContent).not.toContain('ELIMINATED');
  const wiped = [team(0, { players: [0, 1, 2, 3].map((i) => player(0, i, { bHasDied: true, liveState: 5, health: 0 })) }), team(1), team(2)];
  rerender(<LiveStats tournament={{}} round={API_ON} match={match} matchData={{ _id: 'md', teams: wiped } as any} />);
  act(() => { jest.advanceTimersByTime(50); });
  expect(card().textContent).toContain('ELIMINATED');
});

test('the outside-zone wash stays in the dark cells and never reaches FIN', () => {
  const teams = [team(0), team(1, { hasOutsideBlueCircle: true }), team(2)];
  // panel 360 − FIN 44 − TOT 62 − STATUS 52 (− RECALL 48 on Rondo)
  const erangel = render(<LiveStats tournament={{}} round={API_ON} match={match} matchData={{ _id: 'md', teams } as any} />);
  const zones = erangel.container.querySelectorAll('[data-zone="1"]');
  expect(zones.length).toBe(1);
  expect((zones[0] as HTMLElement).style.width).toBe('202px');
  erangel.unmount();
});
