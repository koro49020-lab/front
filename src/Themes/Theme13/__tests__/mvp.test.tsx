import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import Mvp from '../off-screen/mvp';

const p = (over: any = {}) => ({ _id: 'x', playerName: 'p', killNum: 0, bHasDied: true, liveState: 5, health: 0, healthMax: 100, survivalTime: 900, damage: 100, knockouts: 0, ...over });
const md = {
  _id: 'md1',
  teams: [
    { _id: 't1', teamId: 't1', teamTag: 'WF', teamLogo: '/wf.png', placePoints: 10, players: [p({ _id: 'a', playerName: 'wfxgotenn', killNum: 9, knockouts: 10, damage: 1571, survivalTime: 1622 }), p({ _id: 'b', killNum: 1 })] },
    { _id: 't2', teamId: 't2', teamTag: 'GE', teamLogo: '/ge.png', placePoints: 2, players: [p({ _id: 'c', killNum: 2 })] },
  ],
};

describe('Theme13 MVP (mvp1.PNG)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('API on: tag, name, finishes in gold, knocks, damage, surv. time', () => {
    const v = render(<Mvp tournament={{}} round={{ apiEnable: true }} match={{ matchNo: 1 }} matchData={md} />);
    act(() => { jest.advanceTimersByTime(5000); });
    const text = v.container.textContent || '';
    expect(text).toContain('MVP OF THE MATCH');
    expect(text).toContain('MATCH 1');
    expect(v.getByTestId('t13-mvp-tag').textContent).toBe('WF');
    expect(v.getByTestId('t13-mvp-name').textContent).toBe('WFXGOTENN');
    ['FINISHES', 'KNOCKS', 'DAMAGE', 'SURV. TIME'].forEach((s) => expect(text).toContain(s));
    expect(v.getByTestId('t13-mvp-main').style.color).toBe('transparent'); // gold gradient text
    expect(v.container.innerHTML).toContain('AGENCYB');
  });

  it('manual round: KILLS, TEAM KILLS, KILL SHARE, PLACE PTS and no API words', () => {
    const v = render(<Mvp tournament={{}} round={{ apiEnable: false }} match={{ matchNo: 1 }} matchData={md} />);
    act(() => { jest.advanceTimersByTime(5000); });
    v.container.querySelectorAll('button').forEach((b) => b.remove());
    const text = v.container.textContent || '';
    ['KILLS', 'TEAM KILLS', 'KILL SHARE', 'PLACE PTS'].forEach((s) => expect(text).toContain(s));
    expect(text).not.toMatch(/KNOCK|DAMAGE|SURV/);
  });

  it('PREVIEW shows demo data with no match data', () => {
    const v = render(<Mvp tournament={{}} round={{ apiEnable: true }} matchData={null} />);
    expect(v.container.textContent).toContain('NO MATCH DATA');
    fireEvent.click(v.getByText('▶ PREVIEW MVP'));
    act(() => { jest.advanceTimersByTime(3000); });
    expect(v.getByTestId('t13-mvp-name').textContent).toBe('WFXGOTENN');
  });
});

test('MVP has no background of its own: the DisplayHud default background shows behind it', () => {
  const { getByTestId } = render(<Mvp tournament={{}} round={{ apiEnable: true }} match={{ matchNo: 1 }} matchData={null as any} />);
  const stage = getByTestId('t13-stage') as HTMLElement;
  expect(stage.getAttribute('data-bare')).toBe('1');
  expect(stage.style.background).toBe('transparent');
});
