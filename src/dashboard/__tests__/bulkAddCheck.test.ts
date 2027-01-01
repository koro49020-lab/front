import { checkBulkAdd, needsReview, type CheckRow } from '../bulkAddCheck';

const team = (id: string, name: string, tag: string) => ({ _id: id, teamFullName: name, teamTag: tag });
const row = (p: Partial<CheckRow> & { teamName: string; teamTag: string }): CheckRow => ({
  slot: null, rowNum: 1, matches: [], marked: null, ...p,
});
const kinds = (rows: CheckRow[], extra: Partial<Parameters<typeof checkBulkAdd>[0]> = {}) =>
  checkBulkAdd({ rows, mode: 'add', ...extra }).map(i => i.kind);

describe('checkBulkAdd', () => {
  it('passes a clean paste (case and spacing do not count as different)', () => {
    const a = team('a', 'Team Soul', 'SOUL');
    const b = team('b', 'GodLike Esports', 'GOD');
    const issues = checkBulkAdd({
      mode: 'add',
      rows: [
        row({ teamName: 'team soul', teamTag: 'soul', slot: 1, rowNum: 1, matches: [a], marked: 'a', score: 1 }),
        row({ teamName: 'GodLike  Esports', teamTag: 'GOD', slot: 2, rowNum: 2, matches: [b], marked: 'b', score: 0.97 }),
      ],
    });
    expect(issues).toEqual([]);
    expect(needsReview(issues)).toBe(false);
  });

  it('flags a different name or tag, and a weak match as an error', () => {
    const a = team('a', 'Team Soul Official', 'SOUL');
    const b = team('b', 'Orangutan', 'OG');
    const c = team('c', 'Blind Esports', 'BLD');
    const issues = checkBulkAdd({
      mode: 'add',
      rows: [
        row({ teamName: 'Team Soul', teamTag: 'SOUL', slot: 1, rowNum: 1, matches: [a], marked: 'a', score: 0.9 }),
        row({ teamName: 'Orangutan', teamTag: 'ORG', slot: 2, rowNum: 2, matches: [b], marked: 'b', score: 0.8 }),
        row({ teamName: 'Revenant', teamTag: 'RNTX', slot: 3, rowNum: 3, matches: [c], marked: 'c', score: 0.3 }),
      ],
    });
    expect(issues.map(i => i.kind)).toEqual(['weak', 'name', 'tag']);
    expect(issues[0].level).toBe('error');
    expect(issues[1].text).toContain('Team Soul Official');
  });

  it('ignores a made-up tag', () => {
    const a = team('a', 'Team Soul', 'SOUL');
    expect(kinds([row({ teamName: 'Team Soul', teamTag: 'TS', tagGuessed: true, matches: [a], marked: 'a', score: 1 })])).toEqual([]);
  });

  it('reports the same team twice, clashing slots and rows left out', () => {
    const a = team('a', 'Alpha', 'ALP');
    const b = team('b', 'Bravo', 'BRV');
    const k = kinds([
      row({ teamName: 'Alpha', teamTag: 'ALP', slot: 1, rowNum: 1, matches: [a], marked: 'a', score: 1 }),
      row({ teamName: 'Alpha Esports', teamTag: 'ALP', slot: 2, rowNum: 2, matches: [a], marked: 'a', score: 0.9 }),
      row({ teamName: 'Bravo', teamTag: 'BRV', slot: 2, rowNum: 3, matches: [b], marked: 'b', score: 1 }),
      row({ teamName: 'Charlie', teamTag: 'CHR', slot: 4, rowNum: 4, matches: [team('c', 'Charlie', 'CHR')], marked: null }),
      row({ teamName: 'Delta', teamTag: 'DLT', slot: 5, rowNum: 5 }),
    ]);
    expect(k).toEqual(expect.arrayContaining(['same-team', 'name', 'dup-slot', 'dup-tag', 'not-ticked', 'not-found', 'slot-gap']));
    expect(k[0]).toBe('same-team');
  });

  it('create mode: unmatched rows are info, not problems', () => {
    const issues = checkBulkAdd({ mode: 'create', rows: [row({ teamName: 'Delta', teamTag: 'DLT', slot: 1 })] });
    expect(issues.map(i => i.kind)).toEqual(['will-create']);
    expect(needsReview(issues)).toBe(false);
  });

  it('update from CSV: a team already in the group keeps its slot; a new one on a taken slot moves', () => {
    const a = team('a', 'Alpha', 'ALP');
    const b = team('b', 'Bravo', 'BRV');
    const issues = checkBulkAdd({
      mode: 'add',
      addOnly: true,
      groupSlots: new Map([['a', 3]]),
      rows: [
        row({ teamName: 'Alpha', teamTag: 'ALP', slot: 1, rowNum: 1, matches: [a], marked: 'a', score: 1 }),
        row({ teamName: 'Bravo', teamTag: 'BRV', slot: 3, rowNum: 2, matches: [b], marked: 'b', score: 1 }),
      ],
    });
    expect(issues.map(i => i.kind)).toEqual(['slot-taken', 'keeps-slot', 'slot-gap']);
  });

  it('passes on the rows the CSV reader skipped', () => {
    expect(kinds([], { parserWarnings: ['Row 4: missing team name or tag, skipped'] })).toEqual(['skipped']);
  });
});
