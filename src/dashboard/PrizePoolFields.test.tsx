import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import PrizePoolFields, { cleanPrizePool, resizePlaces, type PrizePool } from './PrizePoolFields';

const Harness = ({ start = null as PrizePool | null }) => {
  const [v, setV] = useState<PrizePool | null>(start);
  return <PrizePoolFields value={v} onChange={setV} />;
};

test('paid places makes that many boxes; summary compares with the total', () => {
  render(<Harness />);
  fireEvent.change(screen.getByLabelText('Total prize pool'), { target: { value: '18,000' } });
  fireEvent.change(screen.getByLabelText('Number of paid places'), { target: { value: '16' } });
  expect(screen.getAllByLabelText(/place prize$/)).toHaveLength(16);
  expect(screen.getByLabelText('1ST place prize')).toBeTruthy();
  expect(screen.getByLabelText('2ND place prize')).toBeTruthy();
  expect(screen.getByLabelText('3RD place prize')).toBeTruthy();
  expect(screen.getByLabelText('11TH place prize')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('1ST place prize'), { target: { value: '4000' } });
  expect(screen.getByTestId('prize-summary').textContent).toContain('14,000 LEFT OF 18,000');
  fireEvent.click(screen.getByText('Split evenly'));
  expect(screen.getByTestId('prize-summary').textContent).toContain('MATCHES TOTAL 18,000');
  // WWCD + Event MVP count toward what is given; Split evenly leaves room for them
  fireEvent.change(screen.getByLabelText('WWCD prize'), { target: { value: '1000' } });
  fireEvent.change(screen.getByLabelText('MVP · MOST KILLS prize'), { target: { value: '600' } });
  expect(screen.getByTestId('prize-summary').textContent).toContain('1,600 OVER 18,000');
  fireEvent.click(screen.getByText('Split evenly'));
  expect(screen.getByTestId('prize-summary').textContent).toContain('MATCHES TOTAL 18,000');
});

test('resizing keeps typed amounts; clean drops empty pools', () => {
  expect(resizePlaces([5, 4, 3], 2)).toEqual([5, 4]);
  expect(resizePlaces([5], 3)).toEqual([5, 0, 0]);
  expect(resizePlaces([], 999)).toHaveLength(64);
  expect(cleanPrizePool(null)).toBeNull();
  expect(cleanPrizePool({ total: 0, places: [] })).toBeNull();
  expect(cleanPrizePool({ total: 100, currency: 'INR', places: [60, 40] })).toEqual({ total: 100, currency: 'INR', places: [60, 40], wwcd: 0, mvp: 0, perChicken: 0, perChickenCount: 0, extras: [] });
  expect(cleanPrizePool({ mvp: 50 })).toEqual({ total: 0, currency: 'USD', places: [], wwcd: 0, mvp: 50, perChicken: 0, perChickenCount: 0, extras: [] });
});

test('Paste CSV fills the form from the CSV', () => {
  render(<Harness />);
  fireEvent.click(screen.getByText('Paste CSV'));
  fireEvent.change(screen.getByLabelText('Prize pool CSV'), { target: { value: 'category,prize_per_unit_rs,quantity,total_rs\n1st Position,5400,1,5400\n2nd Position,3000,1,3000\nPer Chicken,200,8,1600\nMVP,500,1,500\nWWCD,500,1,500' } });
  fireEvent.click(screen.getByText('Apply CSV'));
  expect((screen.getByLabelText('Total prize pool') as HTMLInputElement).value).toBe('11000');
  expect((screen.getByLabelText('Currency') as HTMLInputElement).value).toBe('RS');
  expect((screen.getByLabelText('1ST place prize') as HTMLInputElement).value).toBe('5400');
  expect((screen.getByLabelText('Per chicken prize') as HTMLInputElement).value).toBe('200');
  expect((screen.getByLabelText('Number of chickens') as HTMLInputElement).value).toBe('8');
  expect((screen.getByLabelText('MVP · MOST KILLS prize') as HTMLInputElement).value).toBe('500');
  expect(screen.getByTestId('prize-csv-msg').textContent).toContain('Read 5 rows');
  expect(screen.getByTestId('prize-summary').textContent).toContain('MATCHES TOTAL 11,000');
});
