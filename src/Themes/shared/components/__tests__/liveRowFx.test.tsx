import React from 'react';
import { render, screen, act } from '@testing-library/react';
import { renderHook } from '@testing-library/react';
import {
  useEliminationFlash,
  RecallLeftContext,
  RecallColumn,
  eliminatedFontSize,
  EliminatedWipe,
  stableRows,
} from '../liveRowFx';
import RecalledOverlay, { recalledFontSize } from '../RecalledOverlay';

describe('useEliminationFlash', () => {
  it('fires once on the alive → all-dead edge, and not on mount', () => {
    const { result, rerender } = renderHook(({ dead }) => useEliminationFlash(dead), {
      initialProps: { dead: true },
    });
    // mounted already dead (reload mid-match) → no flash
    expect(result.current.show).toBe(false);

    rerender({ dead: false });
    expect(result.current.show).toBe(false);
    rerender({ dead: true });
    expect(result.current.show).toBe(true);
    const key = result.current.key;

    // more ticks while still dead → same flash, no re-fire
    rerender({ dead: true });
    expect(result.current.key).toBe(key);

    act(() => result.current.onDone());
    expect(result.current.show).toBe(false);
  });

  it('a recall back to alive clears a running flash', () => {
    const { result, rerender } = renderHook(({ dead }) => useEliminationFlash(dead), {
      initialProps: { dead: false },
    });
    rerender({ dead: true });
    expect(result.current.show).toBe(true);
    rerender({ dead: false });
    expect(result.current.show).toBe(false);
  });
});

describe('RecallColumn', () => {
  const players = [
    { _id: 'a', uId: 1 },
    { _id: 'b', uId: 2 },
  ];

  it('renders nothing off Rondo', () => {
    const { container } = render(
      <RecallLeftContext.Provider value={{ on: false, used: {} }}>
        <RecallColumn players={players} height={30} />
      </RecallLeftContext.Provider>
    );
    expect(container.querySelectorAll('svg').length).toBe(0);
  });

  it('one bolt per player; a used recall turns the bolt into the spent state', () => {
    const { container } = render(
      <RecallLeftContext.Provider value={{ on: true, used: { '2': 1 } }}>
        <RecallColumn players={players} height={30} />
      </RecallLeftContext.Provider>
    );
    expect(container.querySelectorAll('svg').length).toBe(2);
    expect(container.querySelectorAll('.lrx-spent').length).toBe(1);
  });
});

describe('big ELIMINATED / RECALLED text', () => {
  it('ELIMINATED scales with the row height', () => {
    expect(eliminatedFontSize(50)).toBe(30);
    expect(eliminatedFontSize(20)).toBe(18);
    render(<EliminatedWipe rowHeight={50} background="#000" onDone={() => {}} />);
    expect(screen.getByText('ELIMINATED').style.fontSize).toBe('30px');
  });

  it('RECALLED scales with the row height unless a size is given', () => {
    expect(recalledFontSize(50)).toBe(28);
    expect(recalledFontSize(50, 40)).toBe(40);
    expect(recalledFontSize(undefined)).toBe(32);
    render(<RecalledOverlay playerName="ace" rowHeight={60} onDone={() => {}} />);
    expect(screen.getByText('RECALLED - ACE').style.fontSize).toBe('33px');
  });
});

describe('stableRows', () => {
  it('keeps DOM order by team id while carrying the live rank index', () => {
    const rows = stableRows([{ _id: 'c' }, { _id: 'a' }, { _id: 'b' }]);
    expect(rows.map((r) => r.team._id)).toEqual(['a', 'b', 'c']);
    expect(rows.map((r) => r.index)).toEqual([1, 2, 0]);
  });
});
