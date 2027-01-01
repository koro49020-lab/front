import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import Dom, { MilestoneCard, statLine, LABELS, CARD_MS } from '../on-screen/Dom';

const card = (type: any, value: number) => ({ key: 1, type, value, playerName: 'iqoorntxpain09', teamTag: 'IQ', teamLogo: '/l.png' });

describe('Theme13 Dom (dom.PNG)', () => {
  it('stat line for every achievement', () => {
    expect(statLine('streak5', 7)).toBe('7 FINISHES');
    expect(statLine('firstBlood', 1)).toBe('1 FINISH');
    expect(statLine('grenadeKill', 2)).toBe('2 GRENADE FINISHES');
    expect(statLine('vehicleKill', 1)).toBe('1 VEHICLE FINISH');
    expect(statLine('damage', 523.4)).toBe('523 DAMAGE');
    expect(statLine('airdrop', 2)).toBe('2 AIRDROPS');
    expect(statLine('distanceKill', 312)).toBe('312M FINISH');
    expect(Object.keys(LABELS)).toHaveLength(10);
  });

  it('renders stat, name, label, the black faded logo and AGENCYB', () => {
    const v = render(<MilestoneCard data={card('streak5', 7)} primary="#5A2CF0" />);
    expect(v.getByTestId('t13-dom-stat').textContent).toBe('7 FINISHES');
    expect(v.getByTestId('t13-dom-name').textContent).toBe('IQOORNTXPAIN09');
    expect(v.getByTestId('t13-dom-label').textContent).toBe('RAMPAGE');
    expect((v.getByTestId('t13-dom-bglogo') as HTMLElement).style.filter).toBe('brightness(0)');
    expect(v.container.innerHTML).toContain('AGENCYB');
  });

  describe('preview + 2-step motion', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('slab first, then the card, then everything closes', () => {
      const v = render(<Dom tournament={{}} round={{ apiEnable: true }} matchData={null} />);
      fireEvent.click(v.getByText('▶ PREVIEW MILESTONE'));
      act(() => { jest.advanceTimersByTime(500); });
      expect(v.queryByTestId('t13-dom-card')).toBeNull();
      act(() => { jest.advanceTimersByTime(700); });
      expect(v.getByTestId('t13-dom-stat').textContent).toBe('7 FINISHES');
      act(() => { jest.advanceTimersByTime(CARD_MS); });
      expect(v.queryByTestId('t13-dom-card')).toBeNull();
    });

    it('preview panel sits below the 1080 frame; one button per achievement; STOP clears', () => {
      const v = render(<Dom tournament={{}} round={{ apiEnable: true }} matchData={null} />);
      const panel = v.getByTestId('t13-dom-preview');
      expect(parseInt(panel.style.top, 10)).toBeGreaterThanOrEqual(1080);
      expect(parseInt(panel.style.left, 10) + parseInt(panel.style.width, 10)).toBeLessThanOrEqual(1920);
      fireEvent.click(v.getByRole('button', { name: 'LONG SHOT' }));
      act(() => { jest.advanceTimersByTime(1200); });
      expect(v.getByTestId('t13-dom-box').style.transform).toBe('scale(1.3)');
      expect(v.getByTestId('t13-dom-stat').textContent).toBe('312M FINISH');
      fireEvent.click(v.getByText('■ STOP'));
      expect(v.queryByTestId('t13-dom-box')).toBeNull();
    });

    it('PLAY ALL runs every achievement in turn', () => {
      const v = render(<Dom tournament={{}} round={{ apiEnable: true }} matchData={null} />);
      fireEvent.click(v.getByText('▶ PLAY ALL'));
      act(() => { jest.advanceTimersByTime(1200); });
      expect(v.getByTestId('t13-dom-label').textContent).toBe('RAMPAGE');
      act(() => { jest.advanceTimersByTime(CARD_MS + 300); });
      expect(v.getByTestId('t13-dom-label').textContent).toBe('FIRST BLOOD');
    });

    it('manual rounds preview only kill achievements', () => {
      const v = render(<Dom tournament={{}} round={{ apiEnable: false }} matchData={null} />);
      const seen: string[] = [];
      for (let i = 0; i < 4; i++) {
        fireEvent.click(v.getByText('▶ PREVIEW MILESTONE'));
        act(() => { jest.advanceTimersByTime(1200); });
        seen.push(v.getByTestId('t13-dom-label').textContent || '');
      }
      expect(seen).toEqual(['RAMPAGE', 'FIRST BLOOD', 'DOMINATION', 'UNSTOPPABLE']);
    });
  });
});
