import React from 'react';
import { render, screen, act, fireEvent } from '@testing-library/react';
import WwcdStats from '../off-screen/WwcdStats';

jest.useFakeTimers();

const preview = (round: any) => {
  const r = render(<WwcdStats tournament={{}} round={round} match={{ matchNo: 1 }} matchData={{ teams: [] }} />);
  expect(screen.getByText('WAITING FOR THE WINNER')).toBeTruthy();
  fireEvent.click(screen.getByText('▶ PREVIEW WWCD STATS'));
  act(() => { jest.advanceTimersByTime(3000); });
  return r;
};

test('API on: 4 player cards with finishes, knocks and the extra stats, title, match, team name', () => {
  const { container } = preview({ apiEnable: true });
  expect(screen.getByText('WWCD TEAM STATS')).toBeTruthy();
  expect(screen.getByText('MATCH 1')).toBeTruthy();
  expect(screen.getAllByTestId('t13-wwcd-card')).toHaveLength(4);
  ['FINISHES', 'KNOCKS', 'DAMAGE', 'ASSISTS', 'HEADSHOTS', 'SURVIVED'].forEach((l) => expect(screen.getAllByText(l)).toHaveLength(4));
  expect(screen.getByTestId('t13-wwcd-team').textContent).toBe('WYLD FANGS');
  expect(container.querySelectorAll('[data-slab="1"]')).toHaveLength(4);
});

test('manual round: finishes and kill share only', () => {
  const { container } = preview({ apiEnable: false });
  expect(screen.getAllByText('FINISHES')).toHaveLength(4);
  expect(screen.getAllByText('KILL SHARE')).toHaveLength(4);
  expect(container.textContent).not.toMatch(/KNOCK|DAMAGE|ASSIST|HEADSHOT|SURV/);
});

test('no background of its own: transparent canvas, so the default background shows behind it', () => {
  render(<WwcdStats tournament={{ torLogo: '/tor.png' }} round={{ apiEnable: true }} match={{ matchNo: 1 }} matchData={{ teams: [] }} />);
  const root = screen.getByTestId('t13-wwcd-root');
  expect(root.style.background).toBe('transparent');
  // the Stage heat layers (animated t12-heat-*) are gone
  expect(root.innerHTML).not.toMatch(/t12-heat/);
  expect(root.querySelector('img')).toBeTruthy(); // tournament logo stays
});
