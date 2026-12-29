import {
  buildLineup, matchResults, groupResultRows, buildPreview, importRows, guessSlots, pairNames, NAME_MATCH, teamForSlot,
} from '../screenshotScan/resultWizard';
import { playerNameSimilarity, ocrFold } from '../screenshotScan/util';
import type { DirectoryTeam, OcrRow } from '../screenshotScan/types';
import type { SlotBox } from '../screenshotScan/slotList';

// Names as typed in the roster vs as OCR read them off the real screenshots
// (IMG_3929-3934): look-alike glyphs, dropped symbols/CJK, accents.
const directory: DirectoryTeam[] = [
  { teamId: 'ae', teamName: 'AE Esports', teamTag: 'AE', slot: 20, players: [
    { playerName: 'DEMIGODfromAE', uId: '5100000001', source: 'match', matchNo: 1 },
    { playerName: 'OREOfromAE', uId: '5100000002', source: 'match', matchNo: 1 },
    { playerName: 'DrogofromAE', uId: '5100000003', source: 'match', matchNo: 1 },
    { playerName: 'BAUCHÄfromAE', uId: '5100000004', source: 'match', matchNo: 1 },
  ] },
  { teamId: 'dots', teamName: 'DOTS', teamTag: 'DOTS', slot: 23, players: [
    { playerName: 'DOTS・CALL911', uId: '5200000001', source: 'roster' },
    { playerName: 'LegacySISHIR', uId: '5200000002', source: 'roster' },
    { playerName: 'CLUTCH25', uId: '5200000003', source: 'roster' },
    { playerName: 'LH | JHILIK', uId: '5200000004', source: 'roster' },
  ] },
  { teamId: 'sp', teamName: 'SP Esports', teamTag: 'SP', slot: 25, players: [
    { playerName: 'SPeMaFIAPUNK77', uId: '5300000001', source: 'roster' },
    { playerName: 'SPeZENOS', uId: '5300000002', source: 'roster' },
    { playerName: 'SPe123', uId: '5300000003', source: 'roster' },
  ] },
];

const box = (slot: number | null, players: string[], y = 0, column = 0): SlotBox => ({ slot, players, column, y });

test('OCR look-alikes, accents and dropped symbols still match', () => {
  expect(ocrFold('CLUTCHZ5')).toBe(ocrFold('CLUTCH25'));
  expect(playerNameSimilarity('Demaotivate', 'Demotivate')).toBeGreaterThan(NAME_MATCH);
  expect(playerNameSimilarity('OREDfromAE', 'OREOfromAE')).toBeGreaterThan(0.9);
  expect(playerNameSimilarity('BAUCHAfromAE', 'BAUCHÄfromAE')).toBe(1);
  expect(playerNameSimilarity('DAIxHIMSON ‘A.', 'DAIxHIMSON火')).toBeGreaterThan(NAME_MATCH);
});

test('line-up: boxes find their team by names, names get the roster UID; a stranger stays unmatched', () => {
  const lineup = buildLineup([
    box(20, ['DEMIGODfromAE', 'OREDfromAE', 'DrogofromAE', 'BAUCHAfromAE']),
    box(23, ['DOTS - CALL3N', 'LegacySISHIR', 'CLUTCHZ5', 'LH | JHILIK«']),
    box(25, ['SPeMaFIAPUNK77', 'SPeZENOS /0', 'SPel23', 'SPeGURUNGv2']),
  ], directory);
  expect(lineup.map((t) => t.teamId)).toEqual(['ae', 'dots', 'sp']);
  expect(lineup[0].players.map((p) => p.uid)).toEqual(['5100000001', '5100000002', '5100000003', '5100000004']);
  expect(lineup[0].players[1].name).toBe('OREOfromAE');
  expect(lineup[1].players.every((p) => p.matchedUid)).toBe(true);
  // SPeGURUNGv2 isn't in that roster: no UID, left for the user to type.
  const gurung = lineup[2].players[3];
  expect(gurung.matchedUid).toBe('');
  expect(gurung.uid).toBe('');
  expect(gurung.name).toBe('SPeGURUNGv2');
});

test('a box that fits no team is left unassigned, and one team never takes two boxes', () => {
  const lineup = buildLineup([
    box(20, ['DEMIGODfromAE', 'OREOfromAE']),
    box(21, ['DEMIGODfromAE', 'DrogofromAE']),
    box(14, ['OPS5CKILLERbby', 'OPSAMOTU']),
  ], directory);
  expect(lineup.filter((t) => t.teamId === 'ae')).toHaveLength(1);
  expect(lineup[2].teamId).toBe('');
});

test('unread slots are guessed from the neighbours and flagged', () => {
  const out = guessSlots([box(23, ['a']), box(24, ['b']), box(null, ['c'])]);
  expect(out.map((b) => b.slot)).toEqual([23, 24, 25]);
  expect(out.map((b) => b.slotGuessed)).toEqual([false, false, true]);
  expect(guessSlots([box(null, ['a']), box(5, ['b'])])[0].slot).toBe(4);
});

const row = (groupKey: string, rank: number, rawName: string, kills: number): OcrRow => ({ id: `${groupKey}-${rawName}`, groupKey, rank, rawName, kills, similarity: 0 });

test('results: blocks match the line-up, kills land on the right players, overlapping shots merge', () => {
  const lineup = buildLineup([
    box(20, ['DEMIGODfromAE', 'OREDfromAE', 'DrogofromAE', 'BAUCHAfromAE']),
    box(23, ['DOTS - CALL3N', 'LegacySISHIR', 'CLUTCHZ5', 'LH | JHILIK«']),
  ], directory);
  const rows = [
    row('s1-a', 10, 'DrogofromAE', 1), row('s1-a', 10, 'BAUCHAframAE', 2), row('s1-a', 10, 'DEMIGODfromAE', 0),
    // Second screenshot repeats rank 10 with the 4th player visible.
    row('s2-a', 10, 'DEMIGODframAE', 0), row('s2-a', 10, 'OREDfromAE', 0),
    row('s2-b', 4, 'CLUTCH25', 3), row('s2-b', 4, 'LegacySISHlR', 1), row('s2-b', 4, 'DOTS - CALL911', 0), row('s2-b', 4, 'LH JHILIK', 2),
  ];
  const groups = matchResults(groupResultRows(rows), lineup);
  expect(groups.map((g) => g.rank)).toEqual(['4', '10']);
  expect(groups[1].rows).toHaveLength(4);
  expect(groups.every((g) => g.teamKey)).toBe(true);
  expect(groups.every((g) => g.rows.every((r) => r.playerId))).toBe(true);

  const { teams, unplaced } = buildPreview(lineup, groups, new Set(['ae', 'dots']));
  expect(unplaced).toHaveLength(0);
  expect(teams.map((t) => [t.teamId, t.rank, t.kills, t.placePts, t.total])).toEqual([
    ['dots', 4, 6, 4, 10],
    ['ae', 10, 3, 0, 3],
  ]);
  const ae = teams[1].players;
  expect(ae.find((p) => p.name === 'BAUCHÄfromAE')!.kills).toBe(2);
  expect(teams.every((t) => t.problems.length === 0)).toBe(true);

  const payload = importRows(teams, new Map([['ae', { teamName: 'AE Esports', teamTag: 'AE' }], ['dots', { teamName: 'DOTS', teamTag: 'DOTS' }]]));
  expect(payload).toHaveLength(8);
  expect(payload.find((p) => p.playerUid === '5200000003')).toEqual({ teamName: 'DOTS', teamTag: 'DOTS', playerName: 'CLUTCH25', playerUid: '5200000003', kills: '3', rank: '4' });
});

test('preview flags what blocks the import: missing UID, missing result, duplicate rank', () => {
  const lineup = buildLineup([box(25, ['SPeMaFIAPUNK77', 'SPeGURUNGv2']), box(20, ['DEMIGODfromAE'])], directory);
  const groups = matchResults(groupResultRows([row('a', 7, 'SPeMaFIAPUNKT?', 2), row('a', 7, 'SPeGURUNGv2', 2)]), lineup);
  const { teams } = buildPreview(lineup, groups, new Set(['sp', 'ae']));
  const sp = teams.find((t) => t.teamId === 'sp')!;
  expect(sp.players.find((p) => p.name === 'SPeGURUNGv2')!.problem).toBe('needs a UID');
  expect(teams.find((t) => t.teamId === 'ae')!.problems[0]).toMatch(/no result/);
  const payload = importRows(teams, new Map([['sp', { teamName: 'SP', teamTag: 'SP' }], ['ae', { teamName: 'AE', teamTag: 'AE' }]]));
  // The player without a UID is held back, and so is the team with no result.
  expect(payload.map((p) => p.playerName)).toEqual(['SPeMaFIAPUNK77']);
});

test('pairNames pairs the one leftover when the rest matched well', () => {
  const { pairs } = pairNames(['DAIxSuperPekka', 'DAIxWRAITHg3', '???'], ['DAIxSuperPekka', 'DAIxWRAITHg3', 'DAIxHIMSON火'], playerNameSimilarity);
  expect(pairs.get('???')?.known).toBe('DAIxHIMSON火');
});

test('the slot number sets the team, even when the names read badly', () => {
  // Names unreadable, but slot 23 is DOTS in this match.
  const lineup = buildLineup([box(23, ['????', '####'])], directory);
  expect(lineup[0].teamId).toBe('dots');
  expect(lineup[0].teamBy).toBe('slot');
});

test('no team at that slot → names decide; names of another team → warning', () => {
  const lineup = buildLineup([
    box(99, ['DEMIGODfromAE', 'OREOfromAE', 'DrogofromAE']),
    box(23, ['SPeMaFIAPUNK77', 'SPeZENOS', 'SPe123']),
  ], directory);
  expect(lineup[0]).toMatchObject({ teamId: 'ae', teamBy: 'names' });
  // Slot 23 wins (DOTS), but the names are clearly SP's: flagged.
  expect(lineup[1]).toMatchObject({ teamId: 'dots', teamBy: 'slot', namesSuggest: 'sp' });
});

test('two teams at one slot (round-robin groups reuse numbers): names pick between them', () => {
  const rr: DirectoryTeam[] = [
    { teamId: 'a3', teamName: 'Group A #3', teamTag: 'A3', slot: 3, players: [{ playerName: 'GOAT・KALDEN', uId: '6100000001', source: 'roster' }, { playerName: 'GOAT・SOHAN', uId: '6100000002', source: 'roster' }] },
    { teamId: 'b3', teamName: 'Group B #3', teamTag: 'B3', slot: 3, players: [{ playerName: 'NNE・CarryBoy', uId: '6200000001', source: 'roster' }, { playerName: 'NNE・RUSHGOD', uId: '6200000002', source: 'roster' }] },
  ];
  const lineup = buildLineup([box(3, ['NNE - CarryBoy', 'NNE - RUSHGOD']), box(3, ['GOAT - KALDEN', 'GOAT - SOHAN'])], rr);
  expect(lineup.map((t) => t.teamId)).toEqual(['b3', 'a3']);
  expect(teamForSlot(3, { players: ['GOAT KALDEN'] }, rr)!.teamId).toBe('a3');
  expect(teamForSlot(4, { players: ['x'] }, rr)).toBeUndefined();
});

test('the same team on two slots is flagged and held back', () => {
  const lineup = buildLineup([box(20, ['DEMIGODfromAE']), box(null, ['OREOfromAE'])], directory);
  lineup[1] = { ...lineup[1], teamId: 'ae' };
  const groups = matchResults(groupResultRows([row('a', 1, 'DEMIGODfromAE', 3), row('b', 2, 'OREOfromAE', 1)]), lineup);
  const { teams } = buildPreview(lineup, groups, new Set(['ae']));
  expect(teams.every((t) => t.problems.includes('same team on two slots'))).toBe(true);
  expect(importRows(teams, new Map([['ae', { teamName: 'AE', teamTag: 'AE' }]]))).toHaveLength(0);
});
