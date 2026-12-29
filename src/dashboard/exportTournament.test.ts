import { safeSheetName, uniqueSheetNames, buildSheets, TournamentExport } from './exportTournament';

jest.mock('../login/api.tsx', () => ({ __esModule: true, default: { get: jest.fn() } }));

test('safeSheetName strips forbidden characters and caps at 31', () => {
  expect(safeSheetName('A/B:C*D?[E]\\F')).toBe('A-B-C-D--E--F');
  expect(safeSheetName('x'.repeat(40))).toHaveLength(31);
  expect(safeSheetName('   ')).toBe('Sheet');
});

test('uniqueSheetNames de-duplicates case-insensitively within 31 chars', () => {
  const long = 'y'.repeat(31);
  const out = uniqueSheetNames(['Groups', 'groups', long, long]);
  expect(out[0]).toBe('Groups');
  expect(out[1]).toBe('groups (2)');
  expect(out[3]).toHaveLength(31);
  expect(new Set(out.map(s => s.toLowerCase())).size).toBe(4);
});

test('buildSheets makes Details, Rounds, Groups and one sheet per match', () => {
  const d: TournamentExport = {
    exportedAt: '2026-12-29T10:00:00.000Z',
    playerFields: ['killNum', 'damage'],
    tournament: { _id: 't', tournamentName: 'Cup', day: '', primaryColor: '', secondaryColor: '' },
    counts: { rounds: 1, groups: 1, matches: 2 },
    groups: [{ _id: 'g', groupName: 'A', slots: [{ slot: 1, teamName: 'Alpha', teamTag: 'AL', players: [] }] }],
    rounds: [{
      _id: 'r', roundNo: 1, roundName: 'Final', day: '', apiEnable: true, groups: [],
      matches: [
        { _id: 'm1', matchNo: 1, time: '09:00', map: 'Erangel', groups: ['A'], hasData: true, teams: [
          { slot: 1, teamName: 'Alpha', teamTag: 'AL', rank: 1, placePoints: 10, kills: 4, totalPoints: 14,
            players: [{ playerName: 'a1', uId: 'u1', killNum: 4, damage: 512.345 }] },
        ] },
        { _id: 'm2', matchNo: 2, time: '10:00', map: 'Miramar', groups: ['A'], hasData: false, teams: [] },
      ],
    }],
  };
  const sheets = buildSheets(d);
  expect(sheets.map(s => s.sheet)).toEqual(['Details', 'Rounds', 'Groups', 'R1-M1 Final', 'R1-M2 Final']);
  const m1 = sheets[3].data;
  expect(m1).toContainEqual([1, 'Alpha', 'AL', 1, 10, 4, 14]);
  expect(m1).toContainEqual([1, 'Alpha', 'a1', 'u1', 4, 512.35]);
});
