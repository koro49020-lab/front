import React from 'react';
import { act, render } from '@testing-library/react';
import MatchSummary, { longestElimPlayer } from '../off-screen/MatchSummary';
import { demoTeams } from '../kit';

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

const tournament = { primaryColor: '#e3141b', secondaryColor: '#ff7a00' };

test('longestElimPlayer picks the max maxKillDistance with its team logo', () => {
  const teams = demoTeams(4);
  teams[2].players[1].maxKillDistance = 30110;
  teams[0].players[0].maxKillDistance = 1200;
  const p = longestElimPlayer({ teams });
  expect(p.playerName).toBe(teams[2].players[1].playerName);
  expect(p.teamTag).toBe(teams[2].teamTag);
  expect(longestElimPlayer({ teams: demoTeams(2) })).toBeNull();
});

test('MatchSummary shows the six totals and the longest-elimination card', () => {
  const teams = demoTeams(6);
  teams[1].players[3].maxKillDistance = 21240;
  const { container } = render(
    <MatchSummary tournament={tournament} round={{ roundName: 'Finals', day: 2 }} match={{ matchNo: 3 }} matches={[{}, {}, {}, {}]} matchData={{ teams }} />
  );
  act(() => { jest.advanceTimersByTime(4000); });
  const text = container.textContent || '';
  for (const l of ['ELIMINATIONS', 'ASSISTS', 'KNOCKOUTS', 'VEHICLE KILLS', 'GRENADE KILLS', 'HEADSHOTS', 'LONGEST ELIMINATION', 'MATCH 3 / 4']) {
    expect(text).toContain(l);
  }
  expect(text).toContain('212.4 M');
  expect(text).toContain(String(teams[1].players[3].playerName).toUpperCase());
});

test('MatchSummary leaves the card out when nobody has a distance', () => {
  const { container } = render(<MatchSummary tournament={tournament} matchData={{ teams: demoTeams(4) }} />);
  act(() => { jest.advanceTimersByTime(4000); });
  expect(container.textContent).toContain('ELIMINATIONS');
  expect(container.textContent).not.toContain('LONGEST ELIMINATION');
});
