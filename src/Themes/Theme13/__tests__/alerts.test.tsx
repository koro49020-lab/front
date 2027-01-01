import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import Alerts, { AlertCard } from '../on-screen/Alerts';

const victim = { teamName: 'Godlike Esports', teamTag: 'GODL', teamLogo: '/l.png', totalKills: 6, teamRank: 7, placePoints: 3 };
const base = { s1: true, s2: true, s3: true, contentOn: true, leaving: false };

describe('Theme13 Alerts (eli.PNG, two phases)', () => {
  it('phase 1 shows who eliminated who', () => {
    const v = render(<AlertCard card={{ key: 1, team: victim, credit: { kind: 'team', teamTag: 'XTR', playerName: 'viper' } as any }} phase="killer" {...base} />);
    const text = v.container.textContent || '';
    expect(text).toContain('ELIMINATED');
    expect(text).toContain('XTR');
    expect(text).toContain('GODL');
    expect(text).toContain('BY VIPER');
    expect(text).not.toContain('FINISHES');
    expect(v.queryByTestId('t12-alert-rank')).toBeNull();
  });

  it('zone death says ZONE', () => {
    const v = render(<AlertCard card={{ key: 1, team: victim, credit: { kind: 'zone' } as any }} phase="killer" {...base} />);
    expect(v.container.textContent).toContain('ZONE');
  });

  it('phase 2 shows finishes, placement and points', () => {
    const v = render(<AlertCard card={{ key: 1, team: victim, credit: null }} phase="stats" {...base} />);
    expect(v.getByTestId('t12-alert-rank').textContent).toBe('#7');
    expect(v.getByTestId('t13-alert-finishes').textContent).toBe('6 FINISHES');
    expect(v.getByTestId('t12-alert-name').textContent).toBe('GODLIKE ESPORTS');
    expect(v.getByTestId('t13-alert-total').textContent).toBe('9');
    expect(v.container.innerHTML).toContain('AGENCYB');
  });

  describe('dummy-data preview panel', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('plays both phases with the edited dummy data', async () => {
      const v = render(<Alerts tournament={{}} matchData={null} />);
      fireEvent.change(v.getByTestId('t13-demo-kills'), { target: { value: '11' } });
      fireEvent.click(v.getByText('▶ BY TEAM'));
      await act(async () => { await Promise.resolve(); jest.advanceTimersByTime(1500); });
      expect(v.container.textContent).toContain('XTREME');
      expect(v.container.textContent).toContain('BY VIPER');
      await act(async () => { jest.advanceTimersByTime(3500); });
      expect(v.getByTestId('t13-alert-finishes').textContent).toBe('11 FINISHES');
      expect(v.getByTestId('t13-alert-total').textContent).toBe('14');
    });

    it('STATS ONLY skips phase 1', async () => {
      const v = render(<Alerts tournament={{}} matchData={null} />);
      fireEvent.click(v.getByText('▶ STATS ONLY'));
      await act(async () => { await Promise.resolve(); jest.advanceTimersByTime(1500); });
      expect(v.getByTestId('t13-alert-finishes').textContent).toBe('6 FINISHES');
      expect(v.container.textContent).not.toContain('BY VIPER');
    });
  });

  describe('queue', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('a new wipe alerts; the first list seen (mid-game open) does not replay', async () => {
      const md: any = { _id: 'm1', teams: [] };
      const t = { primaryColor: '#5A2CF0' };
      const v = render(<Alerts tournament={t} matchData={md} deadTeamList={[{ teamId: 'aaa', teamName: 'AAA ESPORTS', totalKills: 3 } as any]} />);
      await act(async () => { jest.advanceTimersByTime(3000); });
      expect(v.container.textContent).not.toContain('AAA ESPORTS');

      v.rerender(<Alerts tournament={t} matchData={md} deadTeamList={[{ teamId: 'aaa' }, { teamId: 'bbb', teamName: 'BBB ESPORTS', totalKills: 2, rank: 12 }] as any} />);
      await act(async () => { await Promise.resolve(); jest.advanceTimersByTime(1500); });
      expect(v.container.textContent).toContain('BBB ESPORTS');
      expect(v.container.textContent).toContain('2 FINISHES');
      await act(async () => { jest.advanceTimersByTime(8000); });
      expect(v.container.textContent).not.toContain('BBB ESPORTS');
    });
  });
});
