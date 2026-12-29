// Pure logic of the two-screenshot result import (MatchDataScreenshotImport):
//   1. in-game team list  → line-up: slot + player names per team, each team
//      matched to a team of this match and each name to a known player (UID)
//      of the roster source the user picked;
//   2. final result screen → rank + name + kills, matched to that line-up
//      (names read off the same game font both times, so they match far more
//      reliably than against typed roster names);
//   3. preview rows → POST /matchdata/:id/import-csv.
// No DOM, no network: unit-tested in __tests__/resultWizard.test.ts.
import type { SlotBox } from './slotList';
import type { DirectoryTeam, OcrRow } from './types';
import { makeId, playerNameSimilarity } from './util';

/** Name similarity at which a read name counts as that player. */
export const NAME_MATCH = 0.6;
/** Below NAME_MATCH but at least this: shown as a guess to confirm. */
export const NAME_GUESS = 0.45;

export interface LineupPlayer {
  id: string;
  /** As OCR read it, plus other readings. */
  raw: string;
  alts: string[];
  /** Editable: starts as the matched roster name, else the read name. */
  name: string;
  /** Editable UID: starts as the matched roster player's UID. */
  uid: string;
  /** UID of the roster player it was matched to ('' = none). */
  matchedUid: string;
  similarity: number;
}

export interface LineupTeam {
  key: string;
  /** In-game slot number (editable); null = not read. */
  slot: number | null;
  /** The slot number wasn't read — it was inferred from the neighbours. */
  slotGuessed: boolean;
  /** Team of this match ('' = not matched). */
  teamId: string;
  /** 0..1 how well the names matched that team. */
  teamScore: number;
  /** How the team was picked: by the slot number, by the player names, or by hand. */
  teamBy: 'slot' | 'names' | 'hand' | '';
  /** Picked by slot, but the names fit this other team far better (shown as a warning). */
  namesSuggest?: string;
  players: LineupPlayer[];
}

export interface ResultRow {
  id: string;
  raw: string;
  alts: string[];
  kills: string;
  /** LineupPlayer.id it was matched to ('' = none). */
  playerId: string;
  similarity: number;
}

export interface ResultGroup {
  key: string;
  rank: string;
  /** LineupTeam.key ('' = not matched). */
  teamKey: string;
  rows: ResultRow[];
}

const best = (read: string, alts: string[], known: string) =>
  Math.max(playerNameSimilarity(read, known), ...alts.map((a) => playerNameSimilarity(a, known)));

/**
 * One-to-one pairing of read names with known names: greedy by highest
 * similarity. When exactly one read name and one known name are left and the
 * rest paired well, they are paired too (stylised / CJK names OCR badly).
 */
export function pairNames<R, K>(
  reads: R[],
  knowns: K[],
  sim: (r: R, k: K) => number,
): { pairs: Map<R, { known: K; sim: number }>; matched: number } {
  const all = reads.flatMap((r) => knowns.map((k) => ({ r, k, s: sim(r, k) }))).sort((a, b) => b.s - a.s);
  const pairs = new Map<R, { known: K; sim: number }>();
  const taken = new Set<K>();
  for (const { r, k, s } of all) {
    if (s < NAME_GUESS || pairs.has(r) || taken.has(k)) continue;
    pairs.set(r, { known: k, sim: s });
    taken.add(k);
  }
  const matched = Array.from(pairs.values()).filter((p) => p.sim >= NAME_MATCH).length;
  const leftR = reads.filter((r) => !pairs.has(r));
  const leftK = knowns.filter((k) => !taken.has(k));
  if (matched >= 2 && leftR.length === 1 && leftK.length === 1) {
    pairs.set(leftR[0], { known: leftK[0], sim: sim(leftR[0], leftK[0]) });
  }
  return { pairs, matched };
}

/** Fills slot numbers not read from the neighbours in reading order (prev + 1 / next − 1), marked as guesses. */
export function guessSlots(ordered: SlotBox[]): (SlotBox & { slotGuessed?: boolean })[] {
  const out = ordered.map((b) => ({ ...b, slotGuessed: false }));
  for (let i = 0; i < out.length; i++) {
    if (out[i].slot !== null) continue;
    const prev = out[i - 1];
    const next = out.slice(i + 1).findIndex((b) => b.slot !== null);
    if (prev && prev.slot !== null) out[i] = { ...out[i], slot: prev.slot + 1, slotGuessed: true };
    else if (next >= 0 && out[i + 1 + next].slot! - (next + 1) >= 1) out[i] = { ...out[i], slot: out[i + 1 + next].slot! - (next + 1), slotGuessed: true };
  }
  return out;
}

/** Score of a box against a team: how well its names pair with the team's known players (0..1). */
export function teamFit(box: { players: string[]; altNames?: string[][] }, team: DirectoryTeam): number {
  if (!team.players.length || !box.players.length) return 0;
  const idx = box.players.map((_, i) => i);
  const { pairs } = pairNames(idx, team.players, (i, p) => best(box.players[i], box.altNames?.[i] || [], p.playerName));
  let sum = 0;
  pairs.forEach((p) => { sum += p.sim >= NAME_GUESS ? p.sim : 0; });
  return sum / box.players.length;
}

/**
 * The match's team at a slot number. Slot numbers can repeat inside one
 * match (round-robin groups reuse them), so when several teams sit at that
 * slot the names decide; teams in `taken` are tried last.
 */
export function teamForSlot(slot: number | null, box: { players: string[]; altNames?: string[][] }, directory: DirectoryTeam[], taken: Set<string> = new Set()): DirectoryTeam | undefined {
  if (slot === null) return undefined;
  const at = directory.filter((t) => t.slot === slot);
  if (at.length <= 1) return at[0];
  return at
    .map((t) => ({ t, s: teamFit(box, t) - (taken.has(t.teamId) ? 1 : 0) }))
    .sort((a, b) => b.s - a.s)[0].t;
}

/** Names fit another team this much better than the slot's team → warn. */
const SUGGEST_MARGIN = 0.3;

/** Minimum fit for a box to be given a team by itself. */
export const TEAM_FIT = 0.35;

/** Builds the line-up from merged slot boxes: each box → best team (one box per team), each name → known player. */
/**
 * Builds the line-up from merged slot boxes. Each box's team comes from its
 * slot number (the match's team at that slot; read numbers before guessed
 * ones); a box without a usable slot gets the team its names fit best. One
 * box per team. Then each name → known player of that team.
 */
export function buildLineup(boxes: (SlotBox & { slotGuessed?: boolean })[], directory: DirectoryTeam[]): LineupTeam[] {
  const teamOf = new Map<number, { t: DirectoryTeam; s: number; by: 'slot' | 'names' }>();
  const used = new Set<string>();

  // 1. By slot number.
  const bySlot = boxes
    .map((b, bi) => ({ b, bi }))
    .filter(({ b }) => b.slot !== null)
    .sort((x, y) => Number(!!x.b.slotGuessed) - Number(!!y.b.slotGuessed));
  for (const { b, bi } of bySlot) {
    const t = teamForSlot(b.slot, b, directory, used);
    if (!t || used.has(t.teamId)) continue;
    teamOf.set(bi, { t, s: teamFit(b, t), by: 'slot' });
    used.add(t.teamId);
  }

  // 2. The rest by names.
  const fits = boxes
    .flatMap((b, bi) => (teamOf.has(bi) ? [] : directory.filter((t) => !used.has(t.teamId)).map((t) => ({ bi, t, s: teamFit(b, t) }))))
    .sort((a, b) => b.s - a.s);
  for (const f of fits) {
    if (f.s < TEAM_FIT || teamOf.has(f.bi) || used.has(f.t.teamId)) continue;
    teamOf.set(f.bi, { t: f.t, s: f.s, by: 'names' });
    used.add(f.t.teamId);
  }

  return boxes.map((b, bi) => {
    const fit = teamOf.get(bi);
    let namesSuggest: string | undefined;
    if (fit?.by === 'slot') {
      const other = directory
        .filter((t) => t.teamId !== fit.t.teamId)
        .map((t) => ({ t, s: teamFit(b, t) }))
        .sort((x, y) => y.s - x.s)[0];
      if (other && other.s >= TEAM_FIT && other.s > fit.s + SUGGEST_MARGIN) namesSuggest = other.t.teamId;
    }
    const team: LineupTeam = {
      key: makeId(),
      slot: b.slot,
      slotGuessed: !!b.slotGuessed,
      teamId: fit?.t.teamId || '',
      teamScore: fit ? Math.min(1, fit.s) : 0,
      teamBy: fit?.by || '',
      namesSuggest,
      players: b.players.map((raw, i) => ({ id: makeId(), raw, alts: b.altNames?.[i] || [], name: raw, uid: '', matchedUid: '', similarity: 0 })),
    };
    return fit ? matchLineupPlayers(team, fit.t) : team;
  });
}

/** (Re)pairs a line-up team's read names with a directory team's known players: fills name + UID. */
export function matchLineupPlayers(team: LineupTeam, dir: DirectoryTeam | undefined): LineupTeam {
  if (!dir) {
    return { ...team, teamId: '', players: team.players.map((p) => ({ ...p, name: p.raw, uid: '', matchedUid: '', similarity: 0 })) };
  }
  const { pairs } = pairNames(team.players, dir.players, (p, k) => best(p.raw, p.alts, k.playerName));
  return {
    ...team,
    teamId: dir.teamId,
    players: team.players.map((p) => {
      const m = pairs.get(p);
      return m
        ? { ...p, name: m.known.playerName, uid: m.known.uId, matchedUid: m.known.uId, similarity: m.sim }
        : { ...p, name: p.raw, uid: '', matchedUid: '', similarity: 0 };
    }),
  };
}

/** Every name a line-up player goes by: what was read (both readings) and what it was matched/edited to. */
const lineupNames = (p: LineupPlayer) => [p.raw, ...p.alts, p.name].filter(Boolean);

function resultSim(row: { raw: string; alts: string[] }, p: LineupPlayer): number {
  return Math.max(...lineupNames(p).map((n) => best(row.raw, row.alts, n)));
}

/** Result screenshots' rows → one group per team (same rank on two screenshots = same team: rows unioned). */
export function groupResultRows(rows: OcrRow[]): ResultGroup[] {
  const byRank = new Map<string, ResultGroup>();
  const order: ResultGroup[] = [];
  const byKey = new Map<string, OcrRow[]>();
  rows.forEach((r) => byKey.set(r.groupKey, [...(byKey.get(r.groupKey) || []), r]));
  byKey.forEach((groupRows, key) => {
    const rank = groupRows[0].rank != null ? String(groupRows[0].rank) : '';
    let g = rank ? byRank.get(rank) : undefined;
    if (!g) {
      g = { key, rank, teamKey: '', rows: [] };
      order.push(g);
      if (rank) byRank.set(rank, g);
    }
    for (const r of groupRows) {
      const alts = r.altNames || [];
      // Overlapping screenshots repeat rows: same name in the same rank → once.
      if (g.rows.some((o) => best(o.raw, o.alts, r.rawName) >= 0.85)) continue;
      g.rows.push({ id: r.id, raw: r.rawName, alts, kills: String(r.kills), playerId: '', similarity: 0 });
    }
  });
  return order.sort((a, b) => (Number(a.rank) || 999) - (Number(b.rank) || 999));
}

/** Matches result groups to line-up teams (one group per team), then each row to a line-up player. */
export function matchResults(groups: ResultGroup[], lineup: LineupTeam[]): ResultGroup[] {
  const fits = groups.flatMap((g, gi) => lineup.map((t) => {
    const { pairs } = pairNames(g.rows, t.players, resultSim);
    let sum = 0;
    pairs.forEach((p) => { sum += p.sim; });
    return { gi, t, s: g.rows.length ? sum / g.rows.length : 0 };
  })).sort((a, b) => b.s - a.s);
  const teamOf = new Map<number, LineupTeam>();
  const used = new Set<string>();
  for (const f of fits) {
    if (f.s < TEAM_FIT || teamOf.has(f.gi) || used.has(f.t.key)) continue;
    teamOf.set(f.gi, f.t);
    used.add(f.t.key);
  }
  return groups.map((g, gi) => pairGroupWithTeam(g, teamOf.get(gi)));
}

/** (Re)pairs one result group's rows with a line-up team's players. */
export function pairGroupWithTeam(g: ResultGroup, team: LineupTeam | undefined): ResultGroup {
  if (!team) return { ...g, teamKey: '', rows: g.rows.map((r) => ({ ...r, playerId: '', similarity: 0 })) };
  const { pairs } = pairNames(g.rows, team.players, resultSim);
  return {
    ...g,
    teamKey: team.key,
    rows: g.rows.map((r) => {
      const m = pairs.get(r);
      return { ...r, playerId: m?.known.id || '', similarity: m?.sim || 0 };
    }),
  };
}

// ── Preview ────────────────────────────────────────────────────────────────

/** Same table as the server's utils/placePoints.js rankToPlacePoints (the import scores it there). */
export function placePoints(rank: number): number {
  return [0, 10, 6, 5, 4, 3, 2, 1, 1][rank] || 0;
}

export const PLAYER_ID_FORMAT = /^\d{5,20}$/;

export interface PreviewPlayer { id: string; name: string; uid: string; kills: number; problem: string; }
export interface PreviewTeam {
  key: string;
  rank: number | null;
  slot: number | null;
  teamId: string;
  players: PreviewPlayer[];
  kills: number;
  placePts: number;
  total: number;
  problems: string[];
}

/**
 * Final standings: every line-up team with its result (rank, each player's
 * kills). Lists what still needs fixing; nothing is dropped silently.
 */
export function buildPreview(lineup: LineupTeam[], groups: ResultGroup[], teamIds: Set<string>): { teams: PreviewTeam[]; unplaced: ResultGroup[] } {
  const groupOf = new Map(groups.filter((g) => g.teamKey).map((g) => [g.teamKey, g]));
  const ranks = new Map<string, number>();
  groups.forEach((g) => { if (g.rank) ranks.set(g.rank, (ranks.get(g.rank) || 0) + 1); });
  const uids = new Map<string, number>();
  lineup.forEach((t) => t.players.forEach((p) => { const u = p.uid.trim(); if (u) uids.set(u, (uids.get(u) || 0) + 1); }));

  const teamCount = new Map<string, number>();
  lineup.forEach((t) => { if (t.teamId) teamCount.set(t.teamId, (teamCount.get(t.teamId) || 0) + 1); });

  const teams = lineup.map((t) => {
    const g = groupOf.get(t.key);
    const rank = g && /^\d+$/.test(g.rank) ? Number(g.rank) : null;
    const problems: string[] = [];
    if (!t.teamId || !teamIds.has(t.teamId)) problems.push('pick the team');
    else if ((teamCount.get(t.teamId) || 0) > 1) problems.push('same team on two slots');
    if (!g) problems.push('no result — not imported; add the result screenshot that shows this team');
    else if (rank === null) problems.push('needs a rank');
    else if ((ranks.get(g.rank) || 0) > 1) problems.push(`rank ${rank} is used twice`);
    const players = t.players.map((p) => {
      const row = g?.rows.find((r) => r.playerId === p.id);
      const kills = row && /^\d+$/.test(row.kills.trim()) ? Number(row.kills.trim()) : 0;
      const uid = p.uid.trim();
      let problem = '';
      if (!PLAYER_ID_FORMAT.test(uid)) problem = 'needs a UID';
      else if ((uids.get(uid) || 0) > 1) problem = 'UID used twice';
      else if (!p.name.trim()) problem = 'needs a name';
      else if (g && !row) problem = 'not on the result screenshot (0 kills)';
      else if (row && !/^\d+$/.test(row.kills.trim())) problem = 'kills must be a number';
      return { id: p.id, name: p.name.trim(), uid, kills, problem };
    });
    if (g) {
      const extra = g.rows.filter((r) => !r.playerId).length;
      if (extra) problems.push(`${extra} result row${extra === 1 ? '' : 's'} not matched to a player`);
    }
    const kills = players.reduce((s, p) => s + p.kills, 0);
    const placePts = rank ? placePoints(rank) : 0;
    return { key: t.key, rank, slot: t.slot, teamId: t.teamId, players, kills, placePts, total: kills + placePts, problems };
  }).sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || b.total - a.total);

  return { teams, unplaced: groups.filter((g) => !g.teamKey) };
}

/**
 * Rows for POST /matchdata/:id/import-csv: players that are ready (team, valid
 * unique UID, name) of teams that HAVE a result — a team with no result row
 * is held back, so its players' current kills aren't overwritten with 0.
 */
export function importRows(
  preview: PreviewTeam[],
  teamById: Map<string, { teamName: string; teamTag: string }>,
): { teamName: string; teamTag: string; playerName: string; playerUid: string; kills: string; rank: string }[] {
  return preview.flatMap((t) => {
    const team = teamById.get(t.teamId);
    if (!team || t.rank === null || t.problems.includes('same team on two slots')) return [];
    return t.players
      .filter((p) => !p.problem || p.problem.startsWith('not on the result'))
      .map((p) => ({
        teamName: team.teamName,
        teamTag: team.teamTag,
        playerName: p.name,
        playerUid: p.uid,
        kills: String(p.kills),
        rank: t.rank ? String(t.rank) : '',
      }));
  });
}
