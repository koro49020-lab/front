import React from 'react';
import { render } from '@testing-library/react';
import Slots, { slotGrid } from '../off-screen/slots';

// Theme13 PLAYING TEAMS: only the match's teams (logo + tag), sorted by slot.
const tournament = { _id: 't', tournamentName: 'CUP' };
const teams = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ _id: `t${i}`, teamTag: `TAG${n - i}`, slot: n - i, teamLogo: '/def_logo.png' }));

test('8 a row at full size for 16 teams; more rows shrink to fit', () => {
  expect(slotGrid(16)).toEqual({ cols: 8, rows: 2, scale: 1 });
  expect(slotGrid(5)).toEqual({ cols: 5, rows: 1, scale: 1 });
  const g = slotGrid(32);
  expect(g.rows).toBe(4);
  expect(g.scale).toBeLessThan(1);
});

test('renders every team tag in slot order, with the title', () => {
  const { container, getByText } = render(<Slots tournament={tournament} matchData={{ _id: 'm', teams: teams(16) }} />);
  expect(getByText('PLAYING TEAMS')).toBeTruthy();
  const text = container.textContent || '';
  expect(text.indexOf('TAG1')).toBeLessThan(text.indexOf('TAG16'));
  expect(container.querySelectorAll('img').length).toBeGreaterThanOrEqual(16);
});

test('no teams → NO MATCH DATA', () => {
  const { getByText } = render(<Slots tournament={tournament} matchData={{ _id: 'm', teams: [] }} />);
  expect(getByText('NO MATCH DATA')).toBeTruthy();
});
