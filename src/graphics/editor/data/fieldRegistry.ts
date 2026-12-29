// The plain-language field registry behind the Connect card:
//   "Show [Team name ▾] for [each team (this row) ▾]"
//
// A FIELD is what to show (Team name, Kills…). A TARGET is whose it is (this row,
// team #3, the team in this event…). compose(target, field) gives the exact data
// path the renderer resolves; parse(path) is its exact inverse and returns null for
// any path compose cannot produce (that binding is shown as "Custom data" and never
// rewritten). The registry only NAMES paths: bindings, the schema and the resolver
// are unchanged.
//
// Leaf names are taken from the real data shapes (bindings/live.ts LiveTeam /
// LivePlayer, overlayClient/derived.ts views, bindings/local.ts, editor/scope.ts
// sample events) and verified against the simulation in
// __tests__/simplify/data/fieldRegistry.test.ts. Availability comes from
// docs/designer-upgrade/field-audit.json (local.* = desktop app only).
// Pure, editor-only (never imported by the /o/ runtime).

import type { ValueKind } from '../../bindings/compat.ts';
import type { LayoutDocument, LayoutElement } from '../../schema/layoutTypes.ts';
import { locate } from '../tree.ts';
import { eventTypeFor } from '../scope.ts';

/** The real shape of the object under a target's prefix (leaf names differ per list). */
export type RowShape =
  | 'derivedTeam' | 'rawTeam' | 'standing' | 'matchStanding' | 'liveTeam' | 'localTeam' | 'eventTeam'
  | 'rawPlayer' | 'livePlayer' | 'localPlayer' | 'fragger'
  | 'match' | 'tournament' | 'round' | 'zone';

export type Subject = 'team' | 'player' | 'event' | 'match' | 'tournament' | 'round' | 'zone';

export type FieldGroup = 'Name & logo' | 'Score' | 'Live state' | 'Player stats' | 'Event' | 'Match' | 'Tournament' | 'Zone';

export interface FieldDef {
  id: string;
  subject: Subject;
  label: string;
  group: FieldGroup;
  /** The kind the field holds (used to pick the property before any data arrives). */
  kind: ValueKind;
  /** Path relative to the target prefix, per shape. A field is offered only for shapes listed here. */
  leaf: Partial<Record<RowShape, string>>;
  /** Listed in Simple (otherwise Pro only). */
  simple: boolean;
  unit?: string;
  /** Words that also find it in search. */
  synonyms?: string[];
  /** field-audit.json id. */
  auditId?: string;
}

export interface TargetContext {
  /** Source of the innermost repeater around the layer (its `item`). */
  rowSource?: string;
  /** Source of the repeater around that one (its item is `parent`). */
  parentRowSource?: string;
  /** The event the layer (or an ancestor) plays on, if any. */
  eventType?: string | null;
}

export type TargetId =
  | 'row' | 'rowParent' | 'eventTeam' | 'eventPlayer' | 'rank' | 'overallRank' | 'topTeam' | 'lastElim'
  | 'killLeader' | 'fragger' | 'match' | 'tournament' | 'round' | 'observed' | 'observedTeam' | 'zone';

export interface TargetDef {
  id: TargetId;
  /** Takes a number (team #N, top fragger #N). */
  takesN?: boolean;
  desktopOnly?: boolean;
  label(ctx: TargetContext, n?: number): string;
  /** The shape under the prefix in this context; null = not available here. */
  shape(ctx: TargetContext): RowShape | null;
  /** Path prefix ('' = the leaf is a full path). n is 1-based. */
  prefix(n?: number): string;
}

// ── shapes of the repeater sources ────────────────────────────────────────────

const TEAM_SHAPES = new Set<RowShape>(['derivedTeam', 'rawTeam', 'standing', 'matchStanding', 'liveTeam', 'localTeam']);
const PLAYER_SHAPES = new Set<RowShape>(['rawPlayer', 'livePlayer', 'localPlayer', 'fragger']);

/** What one item of a repeater source looks like. `parent` = the shape of the outer row (for item.players). */
export function shapeOfSource(source: string | undefined, parent?: RowShape | null): RowShape | null {
  switch (source) {
    case 'derived.teams': case 'derived.liveTeams': return 'derivedTeam';
    case 'matchData.teams': return 'rawTeam';
    case 'derived.overallStandings': case 'derived.rankedStandings': return 'standing';
    case 'derived.matchStandings': return 'matchStanding';
    case 'live.aliveTeams': case 'live.deadTeams': return 'liveTeam';
    case 'local.teams': case 'local.aliveTeams': return 'localTeam';
    case 'live.players': case 'live.alivePlayers': return 'livePlayer';
    case 'derived.fraggers': case 'derived.matchFraggers': return 'fragger';
    case 'local.players': case 'local.alivePlayers': case 'local.observedTeam.players': return 'localPlayer';
    case 'item.players':
      if (parent === 'liveTeam') return 'livePlayer';
      if (parent === 'localTeam') return 'localPlayer';
      if (parent === 'derivedTeam' || parent === 'rawTeam' || parent === 'matchStanding') return 'rawPlayer';
      return null;
    default: return null;
  }
}

const rowShapes = (ctx: TargetContext): { row: RowShape | null; parent: RowShape | null } => {
  const parent = shapeOfSource(ctx.parentRowSource, null);
  return { row: shapeOfSource(ctx.rowSource, parent), parent };
};

const isTeam = (s: RowShape | null) => !!s && TEAM_SHAPES.has(s);
const isPlayer = (s: RowShape | null) => !!s && PLAYER_SHAPES.has(s);
const PLAYER_EVENTS = new Set(['kill', 'milestone', 'recall', 'knock', 'revive', 'playerDeath']);
const TEAM_EVENTS = new Set(['kill', 'elimination', 'milestone', 'recall', 'knock', 'revive', 'playerDeath']);

// ── targets ───────────────────────────────────────────────────────────────────

const always = (s: RowShape) => () => s;

export const TARGETS: TargetDef[] = [
  {
    id: 'row',
    label: (ctx) => (isPlayer(rowShapes(ctx).row) ? 'each player (this row)' : 'each team (this row)'),
    shape: (ctx) => { const r = rowShapes(ctx).row; return isTeam(r) || isPlayer(r) ? r : null; },
    prefix: () => 'item',
  },
  {
    id: 'rowParent',
    label: () => "this player's team (outer row)",
    shape: (ctx) => { const r = rowShapes(ctx); return isPlayer(r.row) && isTeam(r.parent) ? r.parent : null; },
    prefix: () => 'parent',
  },
  {
    id: 'eventTeam',
    label: () => 'the team in this event',
    shape: (ctx) => (ctx.eventType && TEAM_EVENTS.has(ctx.eventType) ? 'eventTeam' : null),
    prefix: () => 'event.payload',
  },
  {
    id: 'eventPlayer',
    label: () => 'the player in this event',
    shape: (ctx) => (ctx.eventType && PLAYER_EVENTS.has(ctx.eventType) ? 'rawPlayer' : null),
    prefix: () => 'event.payload.player',
  },
  { id: 'rank', takesN: true, label: (_c, n) => `team #${n ?? 1} (live table)`, shape: always('derivedTeam'), prefix: (n = 1) => `derived.teams[${n - 1}]` },
  { id: 'overallRank', takesN: true, label: (_c, n) => `team #${n ?? 1} overall`, shape: always('standing'), prefix: (n = 1) => `derived.overallStandings[${n - 1}]` },
  { id: 'topTeam', label: () => 'the top team now', shape: always('liveTeam'), prefix: () => 'live.topTeam' },
  { id: 'lastElim', label: () => 'the last eliminated team', shape: always('liveTeam'), prefix: () => 'live.lastEliminated' },
  { id: 'killLeader', label: () => 'the kill leader', shape: always('livePlayer'), prefix: () => 'live.killLeader' },
  { id: 'fragger', takesN: true, label: (_c, n) => `top fragger #${n ?? 1}`, shape: always('fragger'), prefix: (n = 1) => `derived.fraggers[${n - 1}]` },
  { id: 'match', label: () => 'this match', shape: always('match'), prefix: () => '' },
  { id: 'tournament', label: () => 'this tournament', shape: always('tournament'), prefix: () => 'tournament' },
  { id: 'round', label: () => 'this round', shape: always('round'), prefix: () => 'round' },
  { id: 'observed', desktopOnly: true, label: () => 'the watched player (desktop app)', shape: always('localPlayer'), prefix: () => 'local.observed' },
  { id: 'observedTeam', desktopOnly: true, label: () => 'the watched team (desktop app)', shape: always('localTeam'), prefix: () => 'local.observedTeam' },
  { id: 'zone', desktopOnly: true, label: () => 'the zone (desktop app)', shape: always('zone'), prefix: () => '' },
];

export const targetById = (id: string): TargetDef | undefined => TARGETS.find((t) => t.id === id);

// ── fields ────────────────────────────────────────────────────────────────────

type L = Partial<Record<RowShape, string>>;
const f = (id: string, subject: Subject, label: string, group: FieldGroup, kind: ValueKind, leaf: L, simple: boolean, extra: Partial<FieldDef> = {}): FieldDef =>
  ({ id, subject, label, group, kind, leaf, simple, ...extra });

const allTeams = (k: string): L => ({ derivedTeam: k, rawTeam: k, standing: k, matchStanding: k, liveTeam: k, localTeam: k });

export const FIELDS: FieldDef[] = [
  // team
  f('team.name', 'team', 'Team name', 'Name & logo', 'text', { ...allTeams('teamName'), eventTeam: 'teamName', livePlayer: 'teamName', localPlayer: 'teamName', fragger: 'teamName' }, true, { synonyms: ['full name'], auditId: 'player.teamName' }),
  f('team.tag', 'team', 'Team short name', 'Name & logo', 'text', { ...allTeams('teamTag'), eventTeam: 'teamTag', livePlayer: 'teamTag', localPlayer: 'teamTag', fragger: 'teamTag' }, true, { synonyms: ['tag', 'abbreviation'] }),
  f('team.logo', 'team', 'Team logo', 'Name & logo', 'image', { ...allTeams('teamLogo'), eventTeam: 'teamLogo', livePlayer: 'teamLogo', localPlayer: 'teamLogo', fragger: 'teamLogo' }, true, { synonyms: ['picture', 'image'] }),
  f('team.flag', 'team', 'Team flag', 'Name & logo', 'image', { standing: 'teamFlag', liveTeam: 'teamFlag', localTeam: 'teamFlag', livePlayer: 'teamFlag', localPlayer: 'teamFlag', fragger: 'teamFlag' }, true, { synonyms: ['country'] }),
  f('team.kills', 'team', 'Team kills', 'Score', 'number', { derivedTeam: 'totalKills', standing: 'totalKills', matchStanding: 'totalKills', liveTeam: 'kills', localTeam: 'kills', eventTeam: 'totalKills' }, true, { synonyms: ['frags', 'finishes'] }),
  f('team.points', 'team', 'Team points', 'Score', 'number', { derivedTeam: 'totalPoints', standing: 'totalScore', matchStanding: 'total', liveTeam: 'points' }, true, { synonyms: ['score', 'total'] }),
  f('team.rank', 'team', 'Rank', 'Score', 'number', { derivedTeam: 'rank', rawTeam: 'rank', standing: 'rank', matchStanding: 'rank', liveTeam: 'rank', eventTeam: 'rank' }, true, { synonyms: ['position', 'place'] }),
  f('team.placePoints', 'team', 'Placement points', 'Score', 'number', { derivedTeam: 'placePoints', rawTeam: 'placePoints', standing: 'totalPlacePoints', matchStanding: 'placePoints' }, false),
  f('team.wwcd', 'team', 'Chicken dinners', 'Score', 'number', { derivedTeam: 'wwcd', rawTeam: 'wwcd', standing: 'wwcd', matchStanding: 'wwcd' }, false, { synonyms: ['booyah', 'wins'] }),
  f('team.rankChange', 'team', 'Rank change', 'Score', 'number', { standing: 'rankChange' }, false),
  f('team.alive', 'team', 'Players alive', 'Live state', 'number', { derivedTeam: 'aliveCount', liveTeam: 'aliveCount', localTeam: 'alive' }, true),
  f('team.eliminated', 'team', 'Eliminated?', 'Live state', 'boolean', { derivedTeam: 'isAllDead', liveTeam: 'isEliminated', localTeam: 'eliminated' }, true, { synonyms: ['dead', 'out', 'wiped'] }),
  f('team.fighting', 'team', 'In a fight?', 'Live state', 'boolean', { derivedTeam: 'hasFiring', liveTeam: 'hasFiring' }, true, { synonyms: ['firing', 'shooting'] }),
  f('team.outsideZone', 'team', 'Outside the zone?', 'Live state', 'boolean', { derivedTeam: 'hasOutsideBlueCircle', liveTeam: 'hasOutsideBlueCircle' }, false, { synonyms: ['blue', 'circle'] }),
  f('team.health', 'team', 'Team health %', 'Live state', 'number', { liveTeam: 'health' }, false, { unit: '%' }),
  f('team.wwcdChance', 'team', 'Win chance %', 'Live state', 'number', { liveTeam: 'wwcdChance' }, false, { unit: '%' }),
  f('team.slot', 'team', 'Slot number', 'Name & logo', 'number', { derivedTeam: 'slot', rawTeam: 'slot', matchStanding: 'slot', localTeam: 'slot' }, false),
  f('team.color', 'team', 'Team colour', 'Name & logo', 'color', { derivedTeam: 'color', localTeam: 'color', localPlayer: 'color' }, false),
  // player
  f('player.name', 'player', 'Player name', 'Name & logo', 'text', { rawPlayer: 'playerName', livePlayer: 'playerName', localPlayer: 'playerName', fragger: 'playerName' }, true, { synonyms: ['ign', 'nick'], auditId: 'player.playerName' }),
  f('player.photo', 'player', 'Player photo', 'Name & logo', 'image', { rawPlayer: 'picUrl', livePlayer: 'picUrl', localPlayer: 'picUrl', fragger: 'picUrl' }, true, { synonyms: ['picture', 'avatar', 'portrait'], auditId: 'player.picUrl' }),
  f('player.kills', 'player', 'Kills', 'Player stats', 'number', { rawPlayer: 'killNum', livePlayer: 'killNum', localPlayer: 'killNum', fragger: 'totalKills' }, true, { synonyms: ['frags', 'finishes'], auditId: 'player.killNum' }),
  f('player.damage', 'player', 'Damage', 'Player stats', 'number', { rawPlayer: 'damage', livePlayer: 'damage', fragger: 'totalDamage' }, true, { unit: 'hp', auditId: 'player.damage' }),
  f('player.health', 'player', 'Health', 'Live state', 'number', { rawPlayer: 'health', livePlayer: 'health', localPlayer: 'health' }, true, { unit: 'hp', synonyms: ['hp'], auditId: 'player.health' }),
  f('player.healthPct', 'player', 'Health %', 'Live state', 'number', { livePlayer: 'healthPct', localPlayer: 'healthPct' }, true, { unit: '%', synonyms: ['hp'] }),
  f('player.healthMax', 'player', 'Full health', 'Live state', 'number', { rawPlayer: 'healthMax', livePlayer: 'healthMax', localPlayer: 'healthMax' }, false, { unit: 'hp', auditId: 'player.healthMax' }),
  f('player.state', 'player', 'Alive / knocked / dead', 'Live state', 'text', { livePlayer: 'state', localPlayer: 'state' }, true, { synonyms: ['status'] }),
  f('player.liveState', 'player', 'Life state code (0-5)', 'Live state', 'number', { rawPlayer: 'liveState' }, false, { auditId: 'player.liveState' }),
  f('player.knocked', 'player', 'Knocked?', 'Live state', 'boolean', { livePlayer: 'knocked', localPlayer: 'knocked' }, true, { synonyms: ['down'] }),
  f('player.dead', 'player', 'Dead?', 'Live state', 'boolean', { rawPlayer: 'bHasDied', livePlayer: 'dead', localPlayer: 'dead' }, true, { synonyms: ['eliminated'], auditId: 'player.bHasDied' }),
  f('player.firing', 'player', 'Shooting?', 'Live state', 'boolean', { rawPlayer: 'isFiring', livePlayer: 'isFiring' }, true, { synonyms: ['firing', 'fight'], auditId: 'player.isFiring' }),
  f('player.outsideZone', 'player', 'Outside the zone?', 'Live state', 'boolean', { rawPlayer: 'isOutsideBlueCircle', livePlayer: 'isOutsideBlueCircle' }, false, { auditId: 'player.isOutsideBlueCircle' }),
  f('player.observed', 'player', 'Being watched?', 'Live state', 'boolean', { localPlayer: 'observed' }, false, { synonyms: ['spectated', 'observer'] }),
  f('player.knockouts', 'player', 'Knock-outs', 'Player stats', 'number', { rawPlayer: 'knockouts', livePlayer: 'knockouts', fragger: 'totalKnockouts' }, false, { auditId: 'player.knockouts' }),
  f('player.assists', 'player', 'Assists', 'Player stats', 'number', { rawPlayer: 'assists', livePlayer: 'assists', fragger: 'totalAssists' }, false, { auditId: 'player.assists' }),
  f('player.headshots', 'player', 'Headshots', 'Player stats', 'number', { rawPlayer: 'headShotNum', fragger: 'totalHeadshots' }, false, { auditId: 'player.headShotNum' }),
  f('player.survival', 'player', 'Survival time', 'Player stats', 'number', { rawPlayer: 'survivalTime', livePlayer: 'survivalTime', fragger: 'totalSurvivalTime' }, false, { unit: 's', auditId: 'player.survivalTime' }),
  f('player.heal', 'player', 'Healing', 'Player stats', 'number', { rawPlayer: 'heal' }, false, { unit: 'hp', auditId: 'player.heal' }),
  f('player.longestKill', 'player', 'Longest kill', 'Player stats', 'number', { rawPlayer: 'maxKillDistance', fragger: 'longestKillDistance' }, false, { unit: 'm', auditId: 'player.maxKillDistance' }),
  f('player.fraggerScore', 'player', 'Fragger score', 'Player stats', 'number', { fragger: 'fraggerScore' }, false),
  f('player.avgKills', 'player', 'Kills per match', 'Player stats', 'number', { fragger: 'avgKills' }, false),
  // event
  f('event.killNum', 'event', "Killer's kills", 'Event', 'number', { eventTeam: 'killNum' }, true),
  f('event.label', 'event', 'Milestone text (RAMPAGE…)', 'Event', 'text', { eventTeam: 'label' }, true, { synonyms: ['domination', 'streak'] }),
  f('event.playerName', 'event', 'Player name (recall / milestone)', 'Event', 'text', { eventTeam: 'playerName' }, false),
  // match (full paths: the target prefix is '')
  f('match.number', 'match', 'Match number', 'Match', 'number', { match: 'match.matchNo' }, true),
  f('match.current', 'match', 'Match being played now', 'Match', 'number', { match: 'live.currentMatchNo' }, false),
  f('match.map', 'match', 'Map', 'Match', 'text', { match: 'live.mapName' }, true),
  f('match.name', 'match', 'Match name', 'Match', 'text', { match: 'match.matchName' }, false),
  f('match.teamsAlive', 'match', 'Teams alive', 'Match', 'number', { match: 'live.aliveTeamsCount' }, true),
  f('match.playersAlive', 'match', 'Players alive', 'Match', 'number', { match: 'live.alivePlayersCount' }, true),
  f('match.totalKills', 'match', 'Total kills', 'Match', 'number', { match: 'live.totalKills' }, true),
  f('match.teamsTotal', 'match', 'Teams in the match', 'Match', 'number', { match: 'live.teamsTotal' }, false),
  f('match.recallMap', 'match', 'Recall map?', 'Match', 'boolean', { match: 'live.isRecallMap' }, false),
  f('match.smash', 'match', 'Smash Point value', 'Match', 'text', { match: 'match.smashPoint.value' }, true),
  f('match.smashOn', 'match', 'Smash Point on?', 'Match', 'boolean', { match: 'match.smashPoint.enabled' }, false),
  // tournament / round
  f('tournament.name', 'tournament', 'Tournament name', 'Tournament', 'text', { tournament: 'tournamentName' }, true),
  f('tournament.logo', 'tournament', 'Tournament logo', 'Tournament', 'image', { tournament: 'torLogo' }, true),
  f('tournament.primary', 'tournament', 'Main colour', 'Tournament', 'color', { tournament: 'primaryColor' }, false),
  f('tournament.secondary', 'tournament', 'Second colour', 'Tournament', 'color', { tournament: 'secondaryColor' }, false),
  f('tournament.day', 'tournament', 'Day label', 'Tournament', 'text', { tournament: 'day' }, false),
  f('round.name', 'round', 'Round name', 'Tournament', 'text', { round: 'roundName' }, true),
  f('round.day', 'round', 'Round day', 'Tournament', 'text', { round: 'day' }, false),
  // zone (desktop app)
  f('zone.timeLeft', 'zone', 'Zone time left', 'Zone', 'number', { zone: 'local.zone.timeLeft' }, true, { unit: 's', auditId: 'zone.counter' }),
  f('zone.status', 'zone', 'What the zone is doing', 'Zone', 'text', { zone: 'local.zone.statusLabel' }, true, { auditId: 'zone.status' }),
  f('zone.index', 'zone', 'Zone number', 'Zone', 'number', { zone: 'local.zone.index' }, false, { auditId: 'zone.index' }),
  f('zone.playersAlive', 'zone', 'Players alive (game feed)', 'Zone', 'number', { zone: 'local.counts.alivePlayers' }, false),
  f('zone.teamsAlive', 'zone', 'Teams alive (game feed)', 'Zone', 'number', { zone: 'local.counts.aliveTeams' }, false),
];

export const fieldById = (id: string): FieldDef | undefined => FIELDS.find((x) => x.id === id);

// ── context, compose, parse ───────────────────────────────────────────────────

/** Where a layer sits: its repeater rows and the event it plays on (mirrors scopeForElement). */
export function contextFor(doc: LayoutDocument, id: string | null | undefined): TargetContext {
  if (!id) return {};
  const loc = locate(doc.elements, id);
  if (!loc) return {};
  const lists = loc.ancestors.filter((a: LayoutElement) => a.type === 'repeater' && a.repeater).map((a) => a.repeater!.source);
  return {
    rowSource: lists[lists.length - 1],
    parentRowSource: lists[lists.length - 2],
    eventType: eventTypeFor(doc, id),
  };
}

/** Targets offered in Pro only (Simple keeps the list short). */
const PRO_TARGETS = new Set<TargetId>(['overallRank', 'observedTeam']);

/** The targets offered in this context, most specific first. */
export function targetsFor(ctx: TargetContext, mode: 'simple' | 'pro' = 'pro'): TargetDef[] {
  return TARGETS.filter((t) => t.shape(ctx) && (mode === 'pro' || !PRO_TARGETS.has(t.id)));
}

/** The fields a target offers in this context. */
export function fieldsFor(target: TargetDef, ctx: TargetContext, mode: 'simple' | 'pro' = 'pro'): FieldDef[] {
  const shape = target.shape(ctx);
  if (!shape) return [];
  return FIELDS.filter((x) => x.leaf[shape] && (mode === 'pro' || x.simple));
}

export function compose(target: TargetDef, field: FieldDef, ctx: TargetContext, n?: number): string | null {
  const shape = target.shape(ctx);
  const leaf = shape ? field.leaf[shape] : undefined;
  if (!leaf) return null;
  if (target.takesN && (n == null || !Number.isInteger(n) || n < 1 || n > 9999)) return null;
  const prefix = target.prefix(target.takesN ? n : undefined);
  return prefix ? `${prefix}.${leaf}` : leaf;
}

export interface Parsed { target: TargetDef; field: FieldDef; n?: number }

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The (target, field, n) that composes exactly to `path` here, or null ("Custom data"). */
export function parse(path: string, ctx: TargetContext): Parsed | null {
  if (!path) return null;
  for (const target of TARGETS) {
    const shape = target.shape(ctx);
    if (!shape) continue;
    let rest: string | null = null;
    let n: number | undefined;
    if (target.takesN) {
      // 'derived.teams[0]' → /^derived\.teams\[(\d{1,4})\]\.(.+)$/
      const re = new RegExp(`^${escapeRe(target.prefix(1)).replace('\\[0\\]', '\\[(\\d{1,4})\\]')}\\.(.+)$`);
      const m = re.exec(path);
      if (!m) continue;
      n = Number(m[1]) + 1;
      rest = m[2];
    } else {
      const prefix = target.prefix();
      if (!prefix) rest = path;
      else if (path.startsWith(`${prefix}.`)) rest = path.slice(prefix.length + 1);
      else continue;
    }
    const field = FIELDS.find((x) => x.leaf[shape] === rest);
    if (!field) continue;
    // Exact inverse: only what compose would write back.
    if (compose(target, field, ctx, n) === path) return { target, field, n };
  }
  return null;
}

/** Fields whose label, group or synonyms contain every word of the query. */
export function searchRegistry(fields: FieldDef[], query: string): FieldDef[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return fields;
  return fields.filter((x) => {
    const hay = `${x.label} ${x.group} ${(x.synonyms || []).join(' ')} ${Object.values(x.leaf).join(' ')}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
