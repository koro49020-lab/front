import React from 'react';
import { act, render } from '@testing-library/react';
import Alerts, { AlertCard } from '../on-screen/Alerts';

const team = (id: string, kills: number[]) => ({
  _id: id, teamId: id, teamTag: id.toUpperCase(), teamName: `${id.toUpperCase()} ESPORTS`, teamLogo: '/l.png', placePoints: 0,
  players: kills.map((k, i) => ({ _id: `${id}${i}`, playerName: `${id}${i}`, killNum: k, liveState: 0, bHasDied: false, health: 100, healthMax: 100 })),
});
const md = { _id: 'm1', teams: [team('aaa', [2, 1]), team('bbb', [1, 0])] };
const victim = {
  _id: 'bbb', teamId: 'bbb', teamTag: 'BBB', teamName: 'BBB ESPORTS', teamRank: 13, totalKills: 3, placePoints: 1, players: [],
};

describe('Theme2 Alerts', () => {
  it('step 1 shows who killed who', () => {
    const view = render(
      <AlertCard
        card={{ key: 1, team: victim, credit: { kind: 'team', teamTag: 'AAA', playerName: 'viper' } }}
        phase="killer" swapped={false} swapOut={false} leaving={false} holdMs={4000} primary="#e10600" secondary="#111318"
      />,
    );
    const text = view.container.textContent || '';
    expect(text).toContain('ELIMINATED');
    expect(text).toContain('AAA');
    expect(text).toContain('BBB');
    expect(text).toContain('VIPER');
    expect(text).not.toContain('TOTAL PTS');
  });

  it('step 2 shows the team points', () => {
    const view = render(
      <AlertCard card={{ key: 1, team: victim, credit: null }} phase="points" swapped leaving={false} swapOut={false} holdMs={4000} primary="#e10600" secondary="#111318" />,
    );
    const text = view.container.textContent || '';
    expect(text).toContain('BBB ESPORTS');
    expect(text).toContain('#13');
    expect(text).toContain('TOTAL PTS');
    expect(text).toContain('4'); // 3 elims + 1 place
  });

  describe('queue', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('a new wipe alerts (points only off an overlay route); mid-game open does not replay', async () => {
      const t = { primaryColor: '#e10600' };
      const view = render(<Alerts tournament={t} matchData={md as any} deadTeamList={[{ teamId: 'aaa', totalKills: 3 }]} />);
      await act(async () => { jest.advanceTimersByTime(3000); });
      expect(view.container.textContent).not.toContain('AAA ESPORTS');

      view.rerender(<Alerts tournament={t} matchData={md as any} deadTeamList={[{ teamId: 'aaa' }, { teamId: 'bbb', teamName: 'BBB ESPORTS', totalKills: 1, rank: 12 }]} />);
      await act(async () => { await Promise.resolve(); jest.advanceTimersByTime(500); });
      expect(view.container.textContent).toContain('BBB ESPORTS');
      expect(view.container.textContent).toContain('TOTAL PTS');
    });
  });
});
