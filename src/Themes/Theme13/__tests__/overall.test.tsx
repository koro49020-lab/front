import React from 'react';
import { act, render } from '@testing-library/react';
import OverAllData, { leaderTotals, mmss } from '../off-screen/OverAllData';

jest.useFakeTimers();

const tournament = { primaryColor: '#5A2CF0', secondaryColor: '#D4B24C' };
const p = (id: string, k: number, dmg: number, kn: number, surv: number) => ({ _id: id, playerName: id, killNum: k, damage: dmg, knockouts: kn, survivalTime: surv });
const t = (id: string, tag: string, place: number, players: any[]) => ({ teamId: id, teamTag: tag, teamName: tag, placePoints: place, players });

// Match 1: B leads; match 2: A wins big and overtakes.
const m1 = { _id: 'm1', matchNo: 1, teams: [t('A', 'AAA', 1, [p('a1', 1, 100, 1, 600)]), t('B', 'BBB', 10, [p('b1', 5, 300, 2, 1200)]), t('C', 'CCC', 0, [p('c1', 0, 10, 0, 300)])] };
const m2 = { _id: 'm2', matchNo: 2, teams: [t('A', 'AAA', 10, [p('a1', 8, 900, 4, 1800)]), t('B', 'BBB', 0, [p('b1', 0, 50, 0, 200)]), t('C', 'CCC', 1, [p('c1', 0, 20, 0, 400)])] };

test('leader totals sum every played match; avg survival is per player per match', () => {
  const r = leaderTotals([m1, m2], 'A');
  expect(r.damage).toBe(1000);
  expect(r.knocks).toBe(5);
  expect(mmss(r.avgSurv)).toBe('20:00');
});

test('two columns, arrows from rank change, banner stats, round + match subtitle', () => {
  const { container, getByTestId } = render(
    <OverAllData tournament={tournament} round={{ apiEnable: true, roundName: 'Grand Finals' }} match={{ matchNo: 2 }} matchDatas={[m1, m2]} />,
  );
  act(() => { jest.advanceTimersByTime(3000); });
  const rows = container.querySelectorAll('[data-testid="t13-oa-row"]');
  expect(rows.length).toBe(3);
  expect(rows[0].textContent).toContain('AAA');
  const moves = Array.from(container.querySelectorAll('[data-testid="t13-oa-move"]')).map((e) => e.getAttribute('data-move'));
  expect(moves).toEqual(['up', 'down', 'same']);
  expect(container.textContent).toContain('GRAND FINALS - MATCH 2');
  expect(getByTestId('t13-oa-banner').textContent).toContain('1000');
  expect(getByTestId('t13-oa-banner').textContent).toContain('20:00');
  expect((getByTestId('t13-oa-root') as HTMLElement).style.background).toBe('transparent');
  expect((getByTestId('t13-oa-root') as HTMLElement).style.fontFamily).toContain('AGENCYB');
});

test('manual round: WWCD / FIN. PTS / TOT. PTS in the banner', () => {
  const { getByTestId } = render(<OverAllData tournament={tournament} round={{ apiEnable: false }} matchDatas={[m1, m2]} />);
  act(() => { jest.advanceTimersByTime(3000); });
  const txt = getByTestId('t13-oa-banner').textContent || '';
  expect(txt).toContain('WWCD');
  expect(txt).not.toContain('DAMAGE');
});

test('empty → preview shows the reference demo', () => {
  const { container, getByText } = render(<OverAllData tournament={tournament} matchDatas={[]} />);
  expect(container.textContent).toContain('NO OVERALL DATA');
  act(() => { getByText('▶ PREVIEW OVERALL STANDINGS').click(); });
  act(() => { jest.advanceTimersByTime(3000); });
  expect(container.querySelectorAll('[data-testid="t13-oa-row"]').length).toBe(16);
  expect(container.textContent).toContain('4297');
});

test('the #1 banner and the WWCD chicken stay gold, whatever the tournament colours', () => {
  const { container, getByTestId } = render(
    <OverAllData tournament={{ primaryColor: '#0a7a3c', secondaryColor: '#ff0066' }} round={{ apiEnable: true }} match={{ matchNo: 2 }} matchDatas={[m1, m2]} />,
  );
  act(() => { jest.advanceTimersByTime(3000); });
  const gold = getByTestId('t13-oa-gold').getAttribute('style') || '';
  expect(gold).not.toMatch(/0a7a3c|ff0066|10, 122, 60|255, 0, 102/i);
  expect(container.querySelectorAll('[data-gold-chicken="1"]').length).toBeGreaterThan(0);
  expect(container.querySelector('img[src="/chicken.png"]')).toBeNull();
});
