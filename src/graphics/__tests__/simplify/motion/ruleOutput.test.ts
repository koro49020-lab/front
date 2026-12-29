// MARK (Designer Simplify W1): the rule -> clip output must stay byte-identical.
//
// Every saved / published animation is a clip built by ruleToClip or withLifecycle.
// The Simple Motion tab only changes which triggers and effects are OFFERED; these
// snapshots (taken before any W1 change) prove the clips themselves never change.
// Never update them with -u without the user's sign-off.

import { createHash } from 'crypto';
import type { LayoutElement } from '../../../schema/layoutTypes.ts';
import {
  EFFECT_LIST, TRIGGERS, decodePreset, effectsFor, encodePreset, lifecycleOf, ruleToClip, withLifecycle, DEFAULT_OPTIONS,
} from '../../../editor/animationLibrary.ts';

const text: LayoutElement = { id: 't1', type: 'text', x: 40, y: 60, w: 300, h: 50, rotation: 5, opacity: 0.9, text: 'Hi', style: { color: '#22aaff', letterSpacing: 2 }, bind: { text: { path: 'live.totalKills' } } } as any;
const rect: LayoutElement = { id: 'r1', type: 'rect', x: 0, y: 0, w: 200, h: 80, style: { fill: { ref: 'theme.primary' } as any } } as any;
const group: LayoutElement = { id: 'g1', type: 'group', x: 10, y: 10, w: 400, h: 100, children: [] } as any;
const teamItem = { teamId: 'team1', teamName: 'A', players: [{ uId: '1' }], knocked: false };
const playerItem = { uId: '1', playerName: 'P', knocked: false, dead: false, healthPct: 80 };

const sha = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);

function allClips(el: LayoutElement) {
  const out: Record<string, string> = {};
  for (const t of Object.values(TRIGGERS)) {
    const ctx = t.rows === 'team' ? { item: teamItem } : t.rows === 'player' ? { item: playerItem } : {};
    const clips = effectsFor(t.kind, el).flatMap((g) => g.effects).map((e) => {
      const opts = [DEFAULT_OPTIONS, { speed: 0.6, hold: 1500, color: '#00ff88' }];
      return opts.map((o) => ruleToClip(el, { trigger: t.id, effect: e.id, n: t.param ? t.param.default + 1 : undefined, options: o }, 'c1', ctx));
    });
    out[t.id] = sha(clips);
  }
  return out;
}

test('ruleToClip output per trigger (text layer) is unchanged', () => {
  expect(allClips(text)).toMatchSnapshot();
});
test('ruleToClip output per trigger (shape with a theme fill) is unchanged', () => {
  expect(allClips(rect)).toMatchSnapshot();
});
test('ruleToClip output per trigger (group) is unchanged', () => {
  expect(allClips(group)).toMatchSnapshot();
});

test('a few full clips, readable, are unchanged', () => {
  expect([
    ruleToClip(text, { trigger: 'appear', effect: 'fadeIn', options: DEFAULT_OPTIONS }, 'enter'),
    ruleToClip(rect, { trigger: 'teamJustEliminated', effect: 'themeSweep', options: DEFAULT_OPTIONS }, 'c2', { item: teamItem }),
    ruleToClip(text, { trigger: 'playerKnocked', effect: 'alertPulse', options: DEFAULT_OPTIONS }, 'c3', { item: playerItem }),
    ruleToClip(text, { trigger: 'anyElimination', effect: 'popInOut', options: { speed: 1.6, hold: 2000, color: '#ff0000' } }, 'c4'),
  ]).toMatchSnapshot();
});

test('withLifecycle output is unchanged', () => {
  const lives = [
    { in: 'slideInLeft', stay: null, out: null },
    { in: 'slideInLeft', stay: 5, out: null },
    { in: 'zoomIn', stay: 8, out: 'fadeOut' },
    { in: null, stay: null, out: 'wipeOutLeft' },
    { in: 'popIn', stay: null, out: 'popOut' },
  ];
  const withOther = { ...text, timeline: { clips: [ruleToClip(text, { trigger: 'anyKill', effect: 'pop', options: DEFAULT_OPTIONS }, 'k1')] } } as LayoutElement;
  const out = lives.map((l) => withLifecycle(withOther, l));
  expect(sha(out)).toMatchSnapshot();
  expect(out.map(lifecycleOf)).toEqual(lives.map((l) => ({ ...l, out: l.out ?? (l.stay != null ? (l.in === 'slideInLeft' ? 'slideOutLeft' : 'fadeOut') : null) })));
});

test('trigger and effect ids / labels (they are written into clip.name) are unchanged', () => {
  expect(Object.values(TRIGGERS).map((t) => `${t.id}|${t.kind}|${t.rows}|${t.label}`)).toMatchSnapshot();
  expect(sha(EFFECT_LIST.map((e) => `${e.id}|${e.group}|${e.family}|${e.label}`))).toMatchSnapshot();
  expect(EFFECT_LIST.length).toBe(180);
  expect(Object.keys(TRIGGERS).length).toBe(47);
});

test('encodePreset / decodePreset round-trips every effect', () => {
  for (const e of EFFECT_LIST) {
    const o = { speed: 0.6, hold: 1200, color: '#abcdef' };
    expect(decodePreset(encodePreset(e.id, o, 'anyKill'))).toEqual({ effect: e.id, options: o, trigger: 'anyKill' });
  }
});
