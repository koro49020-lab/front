// Match Schedule → Export (JSON / Excel). One GET /tournaments/:id/export
// on click; the file is built here in the browser. The xlsx writer is a
// lazy chunk, fetched from the static host only on the first Excel export.
import api from '../login/api.tsx';

export interface ExportPlayer { playerName: string; uId: string; [stat: string]: string | number }
export interface ExportTeam {
  slot: number; teamName: string; teamTag: string; rank: number;
  placePoints: number; kills: number; totalPoints: number; players: ExportPlayer[];
}
export interface ExportMatch { _id: string; matchNo: number; time: string; map: string; groups: string[]; hasData: boolean; teams: ExportTeam[] }
export interface ExportGroup { _id: string; groupName: string; slots: Array<{ slot: number; teamName: string; teamTag: string; players: Array<{ playerName: string; uId: string }> }> }
export interface ExportRound { _id: string; roundNo: number; roundName: string; day: string; apiEnable: boolean; groups: ExportGroup[]; matches: ExportMatch[] }
export interface TournamentExport {
  exportedAt: string;
  playerFields: string[];
  tournament: { _id: string; tournamentName: string; day: string; primaryColor: string; secondaryColor: string };
  counts: { rounds: number; groups: number; matches: number };
  groups: ExportGroup[];
  rounds: ExportRound[];
}

// Re-used for the second format in the same session (no second request).
const memo = new Map<string, TournamentExport>();

export async function fetchExport(tournamentId: string, fresh = false): Promise<TournamentExport> {
  if (!fresh && memo.has(tournamentId)) return memo.get(tournamentId)!;
  const res = await api.get(`/tournaments/${tournamentId}/export`);
  memo.set(tournamentId, res.data);
  return res.data;
}

const fileBase = (d: TournamentExport) =>
  (d.tournament.tournamentName || 'tournament').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') || 'tournament';

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function toJsonFile(d: TournamentExport) {
  download(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }), `${fileBase(d)}-export.json`);
}

// ── Sheet building (pure, unit-tested) ─────────────────────────────────────

/** Excel sheet names: ≤31 chars, none of []:*?/\ , not blank. */
export function safeSheetName(name: string): string {
  const s = (name || '').replace(/[[\]:*?/\\]/g, '-').replace(/^'+|'+$/g, '').trim().slice(0, 31);
  return s || 'Sheet';
}

/** Makes every name unique (case-insensitive, as Excel requires). */
export function uniqueSheetNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map(raw => {
    const base = safeSheetName(raw);
    let name = base; let n = 2;
    while (used.has(name.toLowerCase())) {
      const suffix = ` (${n++})`;
      name = base.slice(0, 31 - suffix.length) + suffix;
    }
    used.add(name.toLowerCase());
    return name;
  });
}

const B = (value: string) => ({ value, fontWeight: 'bold' as const });

const PLAYER_LABELS: Record<string, string> = {
  killNum: 'Kills', damage: 'Damage', knockouts: 'Knocks', assists: 'Assists', headShotNum: 'Headshots',
  rescueTimes: 'Revives', heal: 'Heal', inDamage: 'Damage taken', survivalTime: 'Survival (s)',
  maxKillDistance: 'Longest kill', killNumInVehicle: 'Vehicle kills', killNumByGrenade: 'Grenade kills',
  gotAirDropNum: 'Airdrops', useFragGrenadeNum: 'Frags', useSmokeGrenadeNum: 'Smokes',
  useBurnGrenadeNum: 'Molotovs', useFlashGrenadeNum: 'Stuns', driveDistance: 'Drive dist',
  marchDistance: 'Walk dist', outsideBlueCircleTime: 'Outside zone (s)', recallsUsed: 'Recalls',
  contribution: 'Contribution', rank: 'Player rank',
};

type Cell = string | number | null | { value: string; fontWeight: 'bold' };
export interface SheetSpec { sheet: string; data: Cell[][]; columns?: Array<{ width: number }> }

const round2 = (v: unknown) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v ?? 0) as number;

export function buildSheets(d: TournamentExport): SheetSpec[] {
  const t = d.tournament;
  const details: Cell[][] = [
    [B('Tournament'), t.tournamentName],
    [B('Day'), t.day],
    [B('Primary colour'), t.primaryColor],
    [B('Secondary colour'), t.secondaryColor],
    [B('Rounds'), d.counts.rounds],
    [B('Groups'), d.counts.groups],
    [B('Matches'), d.counts.matches],
    [B('Exported at'), new Date(d.exportedAt).toLocaleString()],
    [null],
    [B('Note'), 'Results are what was saved. For a live match press SAVE DATA before exporting.'],
  ];

  const rounds: Cell[][] = [[B('#'), B('Round'), B('Day'), B('API'), B('Groups'), B('Matches')]];
  for (const r of d.rounds) {
    rounds.push([r.roundNo, r.roundName, r.day, r.apiEnable ? 'On' : 'Off', r.groups.map(g => g.groupName).join(', '), r.matches.length]);
  }

  const groups: Cell[][] = [[B('Group'), B('Slot'), B('Team'), B('Tag'), B('Players')]];
  for (const g of d.groups) {
    for (const s of g.slots) {
      groups.push([g.groupName, s.slot, s.teamName, s.teamTag, s.players.map(p => p.uId ? `${p.playerName} (${p.uId})` : p.playerName).join(', ')]);
    }
  }

  const fields = d.playerFields || [];
  const specs: Array<{ name: string; data: Cell[][]; columns?: Array<{ width: number }> }> = [
    { name: 'Details', data: details, columns: [{ width: 18 }, { width: 60 }] },
    { name: 'Rounds', data: rounds, columns: [{ width: 5 }, { width: 24 }, { width: 12 }, { width: 6 }, { width: 30 }, { width: 9 }] },
    { name: 'Groups', data: groups, columns: [{ width: 14 }, { width: 6 }, { width: 28 }, { width: 10 }, { width: 70 }] },
  ];

  for (const r of d.rounds) {
    for (const m of r.matches) {
      const rows: Cell[][] = [
        [B('Round'), r.roundName],
        [B('Match'), m.matchNo],
        [B('Time'), m.time],
        [B('Map'), m.map],
        [B('Groups'), m.groups.join(', ')],
        ...(m.hasData ? [] : [[B('Note'), 'No saved results for this match yet.']]),
        [null],
        [B('Slot'), B('Team'), B('Tag'), B('Rank'), B('Place pts'), B('Kills'), B('Total')],
        ...m.teams.map(tm => [tm.slot, tm.teamName, tm.teamTag, tm.rank || null, tm.placePoints, tm.kills, tm.totalPoints] as Cell[]),
        [null],
        [B('Slot'), B('Team'), B('Player'), B('UID'), ...fields.map(f => B(PLAYER_LABELS[f] || f))],
      ];
      for (const tm of m.teams) {
        for (const p of tm.players) {
          rows.push([tm.slot, tm.teamName, p.playerName, p.uId, ...fields.map(f => round2(p[f]))]);
        }
      }
      specs.push({
        name: `R${r.roundNo}-M${m.matchNo} ${r.roundName}`,
        data: rows,
        columns: [{ width: 8 }, { width: 26 }, { width: 20 }, { width: 14 }, ...fields.map(() => ({ width: 11 }))],
      });
    }
  }

  const names = uniqueSheetNames(specs.map(s => s.name));
  return specs.map((s, i) => ({ sheet: names[i], data: s.data, columns: s.columns }));
}

export async function toXlsxFile(d: TournamentExport) {
  const { default: writeXlsxFile } = await import(/* webpackChunkName: "xlsx-writer" */ 'write-excel-file/browser');
  await (writeXlsxFile as any)(buildSheets(d)).toFile(`${fileBase(d)}-export.xlsx`);
}
