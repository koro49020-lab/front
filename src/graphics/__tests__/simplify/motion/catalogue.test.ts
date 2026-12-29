// MARK (Designer Simplify W1): Simple mode's short lists point at real triggers / effects,
// and a rule Simple starts is never on an effect Simple hides.
import {
  CURATED_EFFECTS, CURATED_SET, EFFECTS, EFFECT_LIST, SIMPLE_TRIGGERS, TRIGGERS, effectsFor, suggestionsFor, triggerLabel, triggersFor,
} from '../../../editor/animationLibrary.ts';
import { SIM_FIRE_GROUPS, SIM_MILESTONES_ALL, SIM_QUICK_FIRE } from '../../../editor/simulation.ts';

const text = { id: 't', type: 'text', x: 0, y: 0, w: 100, h: 20 } as any;

test('every Simple trigger and curated effect exists', () => {
  for (const id of Object.keys(SIMPLE_TRIGGERS)) expect(TRIGGERS[id]).toBeTruthy();
  for (const id of CURATED_EFFECTS) expect(EFFECTS[id]).toBeTruthy();
  expect(Object.keys(SIMPLE_TRIGGERS)).toHaveLength(25);
  expect(CURATED_EFFECTS.length).toBeGreaterThanOrEqual(18);
  expect(CURATED_EFFECTS.length).toBeLessThanOrEqual(24);
});

test('every Simple trigger starts on a curated effect, and every suggestion is curated', () => {
  for (const id of Object.keys(SIMPLE_TRIGGERS)) expect(CURATED_SET.has(TRIGGERS[id].defaultEffect)).toBe(true);
  for (const row of ['none', 'team', 'player'] as const) for (const s of suggestionsFor(row)) expect(CURATED_SET.has(s.effect)).toBe(true);
});

test('Simple lists are subsets of Pro, in the same order; Pro is unchanged', () => {
  for (const row of ['none', 'team', 'player'] as const) {
    const pro = triggersFor(row);
    const simple = triggersFor(row, 'simple');
    expect(simple.every((t) => pro.includes(t))).toBe(true);
    expect(simple.map((t) => pro.indexOf(t))).toEqual([...simple.map((t) => pro.indexOf(t))].sort((a, b) => a - b));
    expect(triggersFor(row, 'pro')).toEqual(pro);
  }
  for (const t of Object.values(TRIGGERS)) {
    const simple = effectsFor(t.kind, text, 'simple').flatMap((g) => g.effects);
    expect(simple.every((e) => CURATED_SET.has(e.id))).toBe(true);
  }
});

test('Simple words are UI only: Pro keeps the long labels that clip names use', () => {
  expect(triggerLabel(TRIGGERS.appear, 'simple')).toBe('Appears');
  expect(triggerLabel(TRIGGERS.appear)).toBe(TRIGGERS.appear.label);
  expect(triggerLabel(TRIGGERS.anyDamage, 'simple')).toBe(TRIGGERS.anyDamage.label);
  expect(EFFECT_LIST).toHaveLength(180);
});

test('the Test bar reaches every sim control, Kill stolen included', () => {
  const ids = [...SIM_QUICK_FIRE, ...SIM_FIRE_GROUPS.flatMap((g) => g.items)].map((i) => i.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).toEqual(expect.arrayContaining(['kill', 'knock', 'eliminate', 'recall', 'revive', 'heal', 'pulseFiring', 'teamsLeft4', 'ms-killSteal', 'matchStart', 'matchEnd', 'shuffle']));
  expect(SIM_MILESTONES_ALL.map((m) => m.id)).toContain('killSteal');
});
