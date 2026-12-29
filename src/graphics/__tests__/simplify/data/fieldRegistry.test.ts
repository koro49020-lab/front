// ULTRON W1: the plain-language field registry.
//  - parse is the exact inverse of compose, and no two (target, field, n) share a path;
//  - every registry path really exists in the data (simulation, sample events, desktop sample);
//  - every auditId exists in docs/designer-upgrade/field-audit.json.
import { createSimulation, SIM_ROUND_ID, SIM_TOURNAMENT_ID } from '../../../editor/simulation.ts';
import { createOverlayEngine } from '../../../../overlayClient/engine.ts';
import { buildScope, itemScope, resolvePathDetailed, resolveRepeaterItems, type BindingScope } from '../../../bindings/index.ts';
import { sampleEvent } from '../../../editor/scope.ts';
import { compose, contextFor, FIELDS, fieldsFor, parse, searchRegistry, shapeOfSource, TARGETS, targetsFor, type TargetContext } from '../../../editor/data/fieldRegistry.ts';
import { createEmptyLayout, isSafePath } from '../../../schema/layoutSchema.js';

jest.setTimeout(30000);
const audit = require('../../../../../docs/designer-upgrade/field-audit.json');

const CONTEXTS: TargetContext[] = [
  {},
  { rowSource: 'derived.teams' }, { rowSource: 'derived.liveTeams' }, { rowSource: 'matchData.teams' },
  { rowSource: 'derived.overallStandings' }, { rowSource: 'derived.rankedStandings' }, { rowSource: 'derived.matchStandings' },
  { rowSource: 'live.aliveTeams' }, { rowSource: 'live.deadTeams' }, { rowSource: 'local.teams' },
  { rowSource: 'live.players' }, { rowSource: 'derived.fraggers' }, { rowSource: 'local.players' },
  { rowSource: 'item.players', parentRowSource: 'derived.teams' }, { rowSource: 'item.players', parentRowSource: 'live.aliveTeams' }, { rowSource: 'item.players', parentRowSource: 'local.teams' },
  { eventType: 'kill' }, { eventType: 'elimination' }, { eventType: 'milestone' }, { eventType: 'recall' }, { eventType: 'knock' },
  { rowSource: 'derived.teams', eventType: 'elimination' },
];

const every = (ctx: TargetContext) => {
  const out: Array<{ t: typeof TARGETS[number]; f: typeof FIELDS[number]; n?: number; path: string }> = [];
  for (const t of targetsFor(ctx, 'pro')) for (const f of fieldsFor(t, ctx, 'pro')) for (const n of t.takesN ? [1, 3, 16] : [undefined]) {
    const path = compose(t, f, ctx, n);
    if (path) out.push({ t, f, n, path });
  }
  return out;
};

test('parse(compose(x)) === x for every target, field and n; paths are unique and safe', () => {
  let count = 0;
  for (const ctx of CONTEXTS) {
    const seen = new Map<string, string>();
    for (const { t, f, n, path } of every(ctx)) {
      count++;
      expect(isSafePath(path)).toBe(true);
      const p = parse(path, ctx);
      expect(p).not.toBeNull();
      expect([p!.target.id, p!.field.id, p!.n]).toEqual([t.id, f.id, n]);
      const key = `${t.id}:${f.id}:${n}`;
      expect(seen.get(path) ?? key).toBe(key); // no two triples share a path
      seen.set(path, key);
    }
  }
  expect(count).toBeGreaterThan(400);
});

test('paths the registry cannot produce stay custom (parse → null)', () => {
  const row: TargetContext = { rowSource: 'derived.teams' };
  for (const p of ['derived.teams[0].players[2].killNum', 'item.players', 'item.unknownField', 'item.teamName', '', 'derived.teams[0].teamName.length', 'feed.kills[0].teamTag', 'variables.x'])
    if (p === 'item.teamName') expect(parse(p, row)).not.toBeNull(); else expect(parse(p, row)).toBeNull();
  expect(parse('item.teamName', {})).toBeNull();          // no row outside a list
  expect(parse('event.payload.teamTag', {})).toBeNull();  // no event outside an event layer
  expect(parse('item.kills', { rowSource: 'derived.teams' })).toBeNull(); // that list calls it totalKills
  expect(parse('item.kills', { rowSource: 'live.aliveTeams' })?.field.id).toBe('team.kills');
  expect(parse('derived.teams[2].teamName', {})).toMatchObject({ n: 3 });
});

test('the context follows the repeaters and the event around the layer', () => {
  const doc: any = { ...createEmptyLayout(), elements: [
    { id: 'L', type: 'repeater', x: 0, y: 0, w: 1, h: 1, repeater: { source: 'derived.teams', limit: 4, direction: 'column' }, children: [
      { id: 'P', type: 'repeater', x: 0, y: 0, w: 1, h: 1, repeater: { source: 'item.players', limit: 4, direction: 'row' }, children: [{ id: 'n', type: 'text', x: 0, y: 0, w: 1, h: 1 }] }] },
    { id: 'alert', type: 'group', x: 0, y: 0, w: 1, h: 1, anim: { onEvent: { event: 'elimination', preset: 'fadeIn', duration: 300, hold: 3000 } }, children: [{ id: 'msg', type: 'text', x: 0, y: 0, w: 1, h: 1 }] },
  ] };
  expect(contextFor(doc, 'n')).toEqual({ rowSource: 'item.players', parentRowSource: 'derived.teams', eventType: null });
  expect(shapeOfSource('item.players', 'derivedTeam')).toBe('rawPlayer');
  expect(contextFor(doc, 'msg').eventType).toBe('elimination');
  const ids = (ctx: TargetContext, m: 'simple' | 'pro' = 'pro') => targetsFor(ctx, m).map((t) => t.id);
  expect(ids(contextFor(doc, 'n')).slice(0, 2)).toEqual(['row', 'rowParent']);
  expect(ids(contextFor(doc, 'msg'))).toContain('eventTeam');
  expect(ids(contextFor(doc, 'msg'))).not.toContain('eventPlayer'); // an elimination has no player
  expect(ids({}, 'simple')).not.toContain('overallRank');
  expect(searchRegistry(FIELDS, 'frags').map((f) => f.id)).toEqual(expect.arrayContaining(['team.kills', 'player.kills']));
});

test('every registry path exists in real data (simulation, sample events, desktop sample)', async () => {
  const sim = createSimulation(undefined, { teamCount: 4 });
  const engine = createOverlayEngine({ tournamentId: SIM_TOURNAMENT_ID, roundId: SIM_ROUND_ID, matchId: null, followSelected: true, view: null } as any, { transport: sim.transport });
  await new Promise<void>((resolve) => { const un = engine.subscribe((s: any) => { if (s.matchData?.teams?.length && s.overallData && !s.status.loading) { un(); resolve(); } }); });
  await new Promise((r) => setTimeout(r, 150));
  sim.controls.kill(0); sim.controls.eliminate(3);
  await new Promise((r) => setTimeout(r, 150));
  const state: any = engine.getState();
  const root = buildScope(state, { theme: {}, variables: {}, brand: {} } as any, null, { sampleLocal: true });
  const rowScope = (src: string, outer: BindingScope): BindingScope => {
    const items = resolveRepeaterItems({ source: src, limit: 50, direction: 'column' } as any, outer);
    return itemScope(outer, items[0] ?? {}, 0, 0);
  };
  const scopesFor = (ctx: TargetContext): BindingScope[] => {
    let s = root;
    if (ctx.parentRowSource) s = rowScope(ctx.parentRowSource, s);
    if (ctx.rowSource) s = rowScope(ctx.rowSource, s);
    if (ctx.eventType) return [{ ...s, event: sampleEvent(ctx.eventType as any, state) }];
    // a field of "the team in this event" only has to exist for SOME event type
    return [s];
  };
  const missing: string[] = [];
  for (const ctx of CONTEXTS) {
    const scopes = scopesFor(ctx);
    for (const { t, f, n, path } of every(ctx)) {
      if (n != null && n > 1) continue; // the sample has 4 teams: #1 is enough to prove the shape
      if (t.id === 'eventTeam' || t.id === 'eventPlayer') continue; // checked below across event types
      if (!scopes.some((s) => resolvePathDetailed(s, path).found)) missing.push(`${JSON.stringify(ctx)} ${t.id}/${f.id}: ${path}`);
    }
  }
  // event fields: each must exist in at least one sample event payload
  for (const t of TARGETS.filter((x) => x.id === 'eventTeam' || x.id === 'eventPlayer')) {
    const evs = ['kill', 'elimination', 'milestone', 'recall', 'knock'];
    const ctx = { eventType: 'kill' };
    for (const f of fieldsFor(t, ctx, 'pro')) {
      const path = compose(t, f, ctx)!;
      if (!evs.some((e) => resolvePathDetailed({ ...root, event: sampleEvent(e as any, state) }, path).found)) missing.push(`${t.id}/${f.id}: ${path}`);
    }
  }
  engine.destroy();
  expect(missing).toEqual([]);
});

test('auditIds point at real field-audit.json entries', () => {
  const ids = new Set(audit.fields.map((f: any) => f.id));
  for (const f of FIELDS) if (f.auditId) expect(ids.has(f.auditId) ? f.auditId : `missing ${f.auditId}`).toBe(f.auditId);
  expect(FIELDS.filter((f) => f.simple).length).toBeGreaterThanOrEqual(25);
  expect(new Set(FIELDS.map((f) => f.id)).size).toBe(FIELDS.length);
});
