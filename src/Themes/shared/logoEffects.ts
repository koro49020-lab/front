// Logo change effects, shared by the tournament logo GIF builder
// (utils/imagePrep/animatedLogo.ts bakes them into in-between frames) and the
// live team logo <-> flag switch (hooks/logoFlagSwitch.ts plays them with the
// Web Animations API, picked on DisplayHud as SWITCH FLAGS EFFECT).
//
// Kept free of DOM and gifenc code so the overlays and the code-sdk runtime
// can import it cheaply. The backend keeps the same id list
// (Render_hosted/test-back/controller/overlaySync.controller.js LOGO_EFFECTS).
//
// An effect is two poses over time: how the old image goes ('out') and how the
// new one comes ('in'). `outEnd` / `inStart` say when each runs on a 0..1
// timeline: 0.5 / 0.5 = one after the other, 1 / 0 = both at once (the GIF
// draws them together; the live switch has one element, so it always plays
// out, swaps, then in).

export type LogoEffect =
  | 'none' | 'zoom' | 'fade' | 'slide' | 'flip'
  | 'zoomThrough' | 'slideRight' | 'slideUp' | 'slideDown' | 'flipV' | 'spin'
  | 'wipe' | 'wipeDown' | 'iris' | 'drop' | 'squash' | 'swing';

export type LogoClip =
  /** Fractions of the size cut from top, right, bottom, left. */
  | { inset: [number, number, number, number] }
  /** Radius as a fraction of the size, around the centre (0.71 covers the corners). */
  | { circle: number };

export interface LogoPose {
  opacity: number;
  sx: number;
  sy: number;
  /** Offset as a fraction of the size. */
  tx: number;
  ty: number;
  /** Degrees, clockwise. */
  rot: number;
  clip?: LogoClip;
}

export type LogoRole = 'out' | 'in';

interface Preset {
  label: string;
  outEnd: number;
  inStart: number;
  /** u: 0..1 within the role's own window. out(0) and in(1) are the plain image. */
  out: (u: number) => Partial<LogoPose>;
  in: (u: number) => Partial<LogoPose>;
  /** GIF: a dithered pixel-by-pixel dissolve instead of drawing both poses. */
  dissolve?: boolean;
  /** Live switch: moves by its full size, so it also fades and travels half as far (the element isn't clipped). */
  travel?: boolean;
}

export const easeIn = (t: number) => t * t;
export const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
export const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
/** Ends at 1 after overshooting a little, so the new logo "pops" in. */
export const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};
export const easeOutBounce = (t: number) => {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
  return n1 * (t -= 2.625 / d1) * t + 0.984375;
};

const IRIS_FULL = 0.71;
const rad = (deg: number) => (deg * Math.PI) / 180;
/** A turn of `deg` about the top-left corner, as a turn about the centre plus an offset. */
const cornerTurn = (deg: number): Partial<LogoPose> => {
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  return { rot: deg, tx: 0.5 * c - 0.5 * s - 0.5, ty: 0.5 * s + 0.5 * c - 0.5 };
};

const PRESETS: Record<LogoEffect, Preset> = {
  zoom: {
    label: 'Zoom', outEnd: 0.5, inStart: 0.5,
    out: (u) => { const s = 1 - easeIn(u); return { sx: s, sy: s }; },
    in: (u) => { const s = easeOutBack(u); return { sx: s, sy: s }; },
  },
  fade: {
    label: 'Fade', outEnd: 1, inStart: 0, dissolve: true,
    out: (u) => ({ opacity: 1 - easeIn(u) }),
    in: (u) => ({ opacity: easeOut(u) }),
  },
  slide: {
    label: 'Slide left', outEnd: 1, inStart: 0, travel: true,
    out: (u) => ({ tx: -easeInOut(u) }),
    in: (u) => ({ tx: 1 - easeInOut(u) }),
  },
  slideRight: {
    label: 'Slide right', outEnd: 1, inStart: 0, travel: true,
    out: (u) => ({ tx: easeInOut(u) }),
    in: (u) => ({ tx: -(1 - easeInOut(u)) }),
  },
  slideUp: {
    label: 'Slide up', outEnd: 1, inStart: 0, travel: true,
    out: (u) => ({ ty: -easeInOut(u) }),
    in: (u) => ({ ty: 1 - easeInOut(u) }),
  },
  slideDown: {
    label: 'Slide down', outEnd: 1, inStart: 0, travel: true,
    out: (u) => ({ ty: easeInOut(u) }),
    in: (u) => ({ ty: -(1 - easeInOut(u)) }),
  },
  flip: {
    label: 'Flip', outEnd: 0.5, inStart: 0.5,
    out: (u) => ({ sx: Math.cos((Math.PI / 2) * u) }),
    in: (u) => ({ sx: Math.sin((Math.PI / 2) * u) }),
  },
  flipV: {
    label: 'Flip vertical', outEnd: 0.5, inStart: 0.5,
    out: (u) => ({ sy: Math.cos((Math.PI / 2) * u) }),
    in: (u) => ({ sy: Math.sin((Math.PI / 2) * u) }),
  },
  zoomThrough: {
    label: 'Zoom through', outEnd: 0.6, inStart: 0.4,
    out: (u) => { const s = 1 + 0.8 * easeIn(u); return { sx: s, sy: s, opacity: 1 - u }; },
    in: (u) => { const s = 1.8 - 0.8 * easeOut(u); return { sx: s, sy: s, opacity: u }; },
  },
  spin: {
    label: 'Spin', outEnd: 0.5, inStart: 0.5,
    out: (u) => { const e = easeIn(u); return { rot: 180 * e, sx: 1 - e, sy: 1 - e }; },
    in: (u) => { const e = easeOut(u); return { rot: -180 * (1 - e), sx: e, sy: e }; },
  },
  wipe: {
    label: 'Wipe', outEnd: 1, inStart: 0,
    out: (u) => ({ clip: { inset: [0, 0, 0, easeInOut(u)] } }),
    in: (u) => ({ clip: { inset: [0, 1 - easeInOut(u), 0, 0] } }),
  },
  wipeDown: {
    label: 'Wipe down', outEnd: 1, inStart: 0,
    out: (u) => ({ clip: { inset: [easeInOut(u), 0, 0, 0] } }),
    in: (u) => ({ clip: { inset: [0, 0, 1 - easeInOut(u), 0] } }),
  },
  iris: {
    label: 'Iris', outEnd: 0.5, inStart: 0.5,
    out: (u) => ({ clip: { circle: IRIS_FULL * (1 - easeIn(u)) } }),
    in: (u) => ({ clip: { circle: IRIS_FULL * easeOut(u) } }),
  },
  drop: {
    label: 'Drop + bounce', outEnd: 0.4, inStart: 0.4, travel: true,
    out: (u) => ({ ty: easeIn(u) }),
    in: (u) => ({ ty: -(1 - easeOutBounce(u)) }),
  },
  squash: {
    label: 'Squash', outEnd: 0.5, inStart: 0.5,
    out: (u) => { const e = easeIn(u); return { sx: 1 + 0.4 * e, sy: 1 - e }; },
    in: (u) => ({ sx: 1.4 - 0.4 * easeOut(u), sy: easeOutBack(u) }),
  },
  swing: {
    label: 'Swing', outEnd: 0.5, inStart: 0.5,
    out: (u) => ({ ...cornerTurn(90 * easeIn(u)), opacity: 1 - easeIn(u) }),
    in: (u) => ({ ...cornerTurn(-90 * (1 - easeOutBack(u))), opacity: Math.min(1, u * 2) }),
  },
  none: {
    label: 'None (cut)', outEnd: 0.5, inStart: 0.5,
    out: () => ({}),
    in: () => ({}),
  },
};

/** Picker order: the original five first, then the newer ones, cut last. */
const ORDER: LogoEffect[] = [
  'zoom', 'fade', 'slide', 'flip',
  'zoomThrough', 'slideRight', 'slideUp', 'slideDown', 'flipV', 'spin',
  'wipe', 'wipeDown', 'iris', 'drop', 'squash', 'swing',
  'none',
];

export const LOGO_EFFECTS: { id: LogoEffect; label: string }[] = ORDER.map((id) => ({ id, label: PRESETS[id].label }));
export const LOGO_EFFECT_IDS: readonly LogoEffect[] = ORDER;

/** The live logo <-> flag switch default: today's fade. */
export const DEFAULT_LOGO_EFFECT: LogoEffect = 'fade';

export const isLogoEffect = (v: unknown): v is LogoEffect => typeof v === 'string' && Object.prototype.hasOwnProperty.call(PRESETS, v);
/** A valid effect id, or the fallback. */
export const logoEffectOf = (v: unknown, fallback: LogoEffect = DEFAULT_LOGO_EFFECT): LogoEffect => (isLogoEffect(v) ? v : fallback);

export const IDENTITY_POSE: LogoPose = { opacity: 1, sx: 1, sy: 1, tx: 0, ty: 0, rot: 0 };
const full = (p: Partial<LogoPose>): LogoPose => ({ ...IDENTITY_POSE, ...p });

/** The role's pose at `u` (0..1 within its own window). */
export function rolePose(effect: LogoEffect, role: LogoRole, u: number): LogoPose {
  const p = PRESETS[effect];
  const k = Math.min(1, Math.max(0, u));
  return full(role === 'out' ? p.out(k) : p.in(k));
}

/** The role's pose at `t` on the whole 0..1 timeline, or null while it isn't drawn. */
export function timelinePose(effect: LogoEffect, role: LogoRole, t: number): LogoPose | null {
  const p = PRESETS[effect];
  if (role === 'out') return t <= p.outEnd ? rolePose(effect, 'out', p.outEnd > 0 ? t / p.outEnd : 1) : null;
  return t >= p.inStart ? rolePose(effect, 'in', p.inStart < 1 ? (t - p.inStart) / (1 - p.inStart) : 1) : null;
}

export const isDissolve = (effect: LogoEffect) => PRESETS[effect].dissolve === true;

const num = (n: number) => Math.round(n * 10000) / 10000;
const pct = (n: number) => `${num(n * 100)}%`;

function clipCss(clip: LogoClip): string {
  if ('circle' in clip) return `circle(${pct(clip.circle)} at 50% 50%)`;
  return `inset(${clip.inset.map(pct).join(' ')})`;
}

/**
 * Web Animation keyframes for one role, `samples` + 1 points from start to end.
 * `baseOpacity` scales every opacity (the element's own, e.g. a 40 % watermark);
 * `baseTransform` (the element's computed transform, or 'none') is kept in front
 * of the effect's transform. Plain fades give opacity-only keyframes, exactly
 * as before; other effects add transform / clip-path only where they use them.
 */
export function toKeyframes(
  effect: LogoEffect,
  role: LogoRole,
  { samples = 8, baseOpacity = 1, baseTransform = 'none' }: { samples?: number; baseOpacity?: number; baseTransform?: string } = {},
): Keyframe[] {
  const p = PRESETS[effect];
  const poses: LogoPose[] = [];
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const pose = rolePose(effect, role, u);
    if (p.travel) {
      pose.tx *= 0.5;
      pose.ty *= 0.5;
      pose.opacity *= role === 'out' ? 1 - u : u;
    }
    poses.push(pose);
  }
  const moves = poses.some((q) => q.sx !== 1 || q.sy !== 1 || q.tx !== 0 || q.ty !== 0 || q.rot !== 0);
  const clips = poses.some((q) => q.clip);
  const base = baseTransform && baseTransform !== 'none' ? `${baseTransform} ` : '';
  return poses.map((q, i) => {
    const frame: Keyframe = { offset: num(i / samples), opacity: num(q.opacity * baseOpacity) };
    if (moves) {
      // Never exactly 0: a zero scale has no inverse, which some engines skip.
      const sx = Math.abs(q.sx) < 0.001 ? 0.001 : q.sx;
      const sy = Math.abs(q.sy) < 0.001 ? 0.001 : q.sy;
      frame.transform = `${base}translate(${pct(q.tx)}, ${pct(q.ty)}) rotate(${num(q.rot)}deg) scale(${num(sx)}, ${num(sy)})`;
      frame.transformOrigin = '50% 50%';
    }
    if (clips) frame.clipPath = q.clip ? clipCss(q.clip) : 'inset(0% 0% 0% 0%)';
    return frame;
  });
}
