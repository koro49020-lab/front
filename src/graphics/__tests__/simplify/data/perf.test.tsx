// ULTRON W1 perf checks (P1, P2).
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { createEmptyLayout } from '../../../schema/layoutSchema.js';
import { DesignerProvider, createDesignerStore, type DesignerActions, type DesignerSnapshot } from '../../../editor/shell/DesignerContext.tsx';
import { AllFields } from '../../../editor/data/ProPanels.tsx';
import { listConnections } from '../../../editor/DataPanel.tsx';

test('P1: All fields never reads a lazy derived view while its category is closed', () => {
  const reads: Record<string, number> = {};
  const derived: any = {};
  for (const k of ['teams', 'fraggers', 'overallStandings', 'rankedStandings']) {
    Object.defineProperty(derived, k, { enumerable: true, get: () => { reads[k] = (reads[k] || 0) + 1; return [{ teamName: 'A' }]; } });
  }
  const scope: any = { tournament: { tournamentName: 'Cup' }, derived, status: {} };
  const snap = { doc: createEmptyLayout(), selection: [], scope, engineState: null, lastEvents: {}, feed: {}, mode: 'sim', readOnly: false } as unknown as DesignerSnapshot;
  render(<DesignerProvider store={createDesignerStore(snap)} actions={{} as DesignerActions}><AllFields /></DesignerProvider>);
  expect(reads).toEqual({});
  fireEvent.click(screen.getByText('Tournament'));
  expect(screen.getByText('tournamentName')).toBeInTheDocument();
  expect(reads).toEqual({});
  fireEvent.click(screen.getByText('Teams, players, leaderboard'));
  expect(reads.fraggers).toBeGreaterThan(0); // opened: now it is walked
});

test('P2: listing connections resolves each list once, not once per bound layer', () => {
  let sourceReads = 0;
  const repeater = { get source() { sourceReads++; return 'derived.teams'; }, limit: 4, direction: 'column' };
  const d: any = createEmptyLayout();
  d.elements = [{ id: 'L', type: 'repeater', x: 0, y: 0, w: 1, h: 1, repeater,
    children: Array.from({ length: 30 }, (_, i) => ({ id: `t${i}`, type: 'text', x: 0, y: 0, w: 1, h: 1, bind: { text: { path: 'item.teamName' } } })) }];
  const c = listConnections(d, { derived: { teams: [{ teamName: 'A' }] } } as any, {}, null);
  expect(c).toHaveLength(30);
  expect(c.every((x) => x.status === 'ok' && x.detail === '= A')).toBe(true);
  expect(sourceReads).toBe(1); // W0: 30 (one filter+sort per bound layer)
});
