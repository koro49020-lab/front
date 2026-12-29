import {
  LOGO_EFFECTS,
  IDENTITY_POSE,
  logoEffectOf,
  rolePose,
  timelinePose,
  toKeyframes,
  type LogoEffect,
} from '../logoEffects';

const ids = LOGO_EFFECTS.map((e) => e.id);
const close = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const plain = (effect: LogoEffect, role: 'out' | 'in', u: number) => {
  const p = rolePose(effect, role, u);
  const clipOpen = !p.clip
    || ('inset' in p.clip ? p.clip.inset.every((v) => close(v, 0)) : p.clip.circle >= 0.7);
  return close(p.opacity, 1) && close(p.sx, 1) && close(p.sy, 1) && close(p.tx, 0) && close(p.ty, 0)
    && close(((p.rot % 360) + 360) % 360, 0) && clipOpen;
};

describe('logo effects', () => {
  it('has 17 effects with unique ids and labels', () => {
    expect(ids).toHaveLength(17);
    expect(new Set(ids).size).toBe(ids.length);
    LOGO_EFFECTS.forEach((e) => expect(e.label).toBeTruthy());
  });

  it.each(ids)('%s starts and ends on the plain image', (id) => {
    expect(plain(id, 'out', 0)).toBe(true);
    expect(plain(id, 'in', 1)).toBe(true);
  });

  it('falls back to fade for unknown values', () => {
    expect(logoEffectOf('spin')).toBe('spin');
    expect(logoEffectOf('nope')).toBe('fade');
    expect(logoEffectOf(undefined)).toBe('fade');
    expect(logoEffectOf('toString')).toBe('fade');
    expect(logoEffectOf('x', 'zoom')).toBe('zoom');
  });

  it('windows the roles on the timeline', () => {
    expect(timelinePose('zoom', 'out', 0.75)).toBeNull();
    expect(timelinePose('zoom', 'in', 0.25)).toBeNull();
    expect(timelinePose('slide', 'out', 0.75)).not.toBeNull();
    expect(timelinePose('slide', 'in', 0.25)).not.toBeNull();
  });

  it('fade keyframes animate opacity only, from the element opacity', () => {
    const frames = toKeyframes('fade', 'out', { baseOpacity: 0.4 });
    expect(frames[0]).toEqual({ offset: 0, opacity: 0.4 });
    expect(frames[frames.length - 1]).toEqual({ offset: 1, opacity: 0 });
  });

  it('moving effects add a transform, keeping the element transform in front', () => {
    const frames = toKeyframes('spin', 'in', { baseTransform: 'matrix(1, 0, 0, 1, 5, 0)' });
    expect(frames).toHaveLength(9);
    frames.forEach((f) => expect(String(f.transform)).toMatch(/^matrix\(1, 0, 0, 1, 5, 0\) translate\(.+\) rotate\(.+deg\) scale\(.+\)$/));
    expect(IDENTITY_POSE.opacity).toBe(1);
  });

  it('clip effects add a clip-path on every keyframe', () => {
    toKeyframes('wipe', 'in').forEach((f) => expect(String(f.clipPath)).toMatch(/^inset\(/));
    toKeyframes('iris', 'out').forEach((f) => expect(String(f.clipPath)).toMatch(/^circle\(/));
  });
});
