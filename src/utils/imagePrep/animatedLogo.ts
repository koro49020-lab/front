import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { isDissolve, timelinePose, type LogoEffect, type LogoPose } from '../../Themes/shared/logoEffects';

// Several prepared logos become one looping GIF, so a tournament still has a
// single logo URL and every overlay shows it with a plain <img>. A GIF pixel is
// either solid or clear, so soft logo edges come out slightly harder than PNG.
// The change from one logo to the next is baked in as short in-between frames,
// drawn from the effect list shared with the live logo <-> flag switch
// (Themes/shared/logoEffects.ts).

/** One logo as RGBA pixels, `size` × `size`. */
export type LogoPixels = Uint8ClampedArray;

/** How one logo changes into the next. */
export type LogoTransition = LogoEffect;

export interface GifFrame {
  pixels: LogoPixels;
  delayMs: number;
  /** Palette size; in-between frames use fewer colours to keep the file small. */
  colors?: number;
}

const ALPHA_THRESHOLD = 128;
/** In-between frames: 10 × 50 ms = a half-second change. */
export const TRANSITION_STEPS = 10;
export const TRANSITION_FRAME_MS = 50;
const TRANSITION_COLORS = 128;

export function encodeLogoGif(frames: GifFrame[], size: number): Uint8Array {
  const gif = GIFEncoder();
  for (const { pixels, delayMs, colors = 256 } of frames) {
    const palette = quantize(pixels, colors, {
      format: 'rgba4444',
      oneBitAlpha: true,
      clearAlpha: true,
      clearAlphaThreshold: ALPHA_THRESHOLD,
    });
    const index = applyPalette(pixels, palette, 'rgba4444');
    const transparentIndex = palette.findIndex((color) => color[3] === 0);
    gif.writeFrame(index, size, size, {
      palette,
      delay: delayMs,
      repeat: 0, // forever
      transparent: transparentIndex >= 0,
      transparentIndex: Math.max(transparentIndex, 0),
      dispose: 2, // clear between frames, or the last one shows through the clear parts
    });
  }
  gif.finish();
  return gif.bytes();
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x: number, y: number) => (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

/**
 * Draws `src` onto `out` in `pose`: scaled, turned and shifted around the
 * centre, clipped, and (GIF alpha being on/off) a dithered opacity.
 * Nearest-neighbour: the frames are on screen for 50 ms each.
 */
function drawPose(out: LogoPixels, src: LogoPixels, size: number, pose: LogoPose) {
  const { sx, sy, rot, opacity, clip } = pose;
  if (Math.abs(sx) <= 0.001 || Math.abs(sy) <= 0.001 || opacity <= 0) return;
  const half = size / 2;
  const cos = Math.cos((rot * Math.PI) / 180);
  const sin = Math.sin((rot * Math.PI) / 180);
  const ox = pose.tx * size;
  const oy = pose.ty * size;
  const r2 = clip && 'circle' in clip ? (clip.circle * size) ** 2 : -1;
  const box = clip && 'inset' in clip
    ? { top: clip.inset[0] * size, right: size - clip.inset[1] * size, bottom: size - clip.inset[2] * size, left: clip.inset[3] * size }
    : null;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (opacity < 1 && opacity <= bayer(x, y)) continue;
      const dx = x + 0.5 - half - ox;
      const dy = y + 0.5 - half - oy;
      // Undo the turn, then the scale (the forward map is centre + offset + R·S·p).
      const px = (cos * dx + sin * dy) / sx;
      const py = (-sin * dx + cos * dy) / sy;
      const fu = px + half;
      const fv = py + half;
      const u = Math.floor(fu);
      const v = Math.floor(fv);
      if (u < 0 || u >= size || v < 0 || v >= size) continue;
      if (box && (fu < box.left || fu >= box.right || fv < box.top || fv >= box.bottom)) continue;
      if (r2 >= 0 && px * px + py * py > r2) continue;
      const s = (v * size + u) * 4;
      if (src[s + 3] < ALPHA_THRESHOLD) continue;
      const d = (y * size + x) * 4;
      out[d] = src[s];
      out[d + 1] = src[s + 1];
      out[d + 2] = src[s + 2];
      out[d + 3] = src[s + 3];
    }
  }
}

/**
 * The in-between frames from one logo to the next (both ends excluded).
 * GIF alpha is on/off, so "fade" is a dithered cross-fade, not a blend.
 */
export function transitionFrames(
  from: LogoPixels,
  to: LogoPixels,
  size: number,
  style: LogoTransition,
  steps = TRANSITION_STEPS,
): LogoPixels[] {
  if (style === 'none' || steps <= 0) return [];
  const frames: LogoPixels[] = [];
  for (let k = 1; k <= steps; k++) {
    const t = k / (steps + 1);
    const out = new Uint8ClampedArray(size * size * 4);
    if (isDissolve(style)) {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const src = t > bayer(x, y) ? to : from;
          const i = (y * size + x) * 4;
          out[i] = src[i];
          out[i + 1] = src[i + 1];
          out[i + 2] = src[i + 2];
          out[i + 3] = src[i + 3];
        }
      }
    } else {
      const outPose = timelinePose(style, 'out', t);
      const inPose = timelinePose(style, 'in', t);
      if (outPose) drawPose(out, from, size, outPose);
      if (inPose) drawPose(out, to, size, inPose);
    }
    frames.push(out);
  }
  return frames;
}

/** Each logo held for `holdMs`, then the change into the next; loops back to the first. */
export function logoSequence(logos: LogoPixels[], size: number, holdMs: number, transition: LogoTransition): GifFrame[] {
  const out: GifFrame[] = [];
  logos.forEach((pixels, i) => {
    out.push({ pixels, delayMs: holdMs });
    if (logos.length < 2) return;
    const next = logos[(i + 1) % logos.length];
    for (const between of transitionFrames(pixels, next, size, transition)) {
      out.push({ pixels: between, delayMs: TRANSITION_FRAME_MS, colors: TRANSITION_COLORS });
    }
  });
  return out;
}

/** Any image the browser can show, fitted and centred on a square canvas. */
async function toPixels(blob: Blob, size: number): Promise<LogoPixels> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(size / img.naturalWidth, size / img.naturalHeight);
    const width = img.naturalWidth * scale;
    const height = img.naturalHeight * scale;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas is not available');
    ctx.drawImage(img, (size - width) / 2, (size - height) / 2, width, height);
    return ctx.getImageData(0, 0, size, size).data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface AnimatedLogoOptions {
  holdMs: number;
  transition: LogoTransition;
}

export async function buildAnimatedLogo(blobs: Blob[], size: number, { holdMs, transition }: AnimatedLogoOptions): Promise<Blob> {
  const logos = await Promise.all(blobs.map((blob) => toPixels(blob, size)));
  const bytes = encodeLogoGif(logoSequence(logos, size, holdMs, transition), size);
  return new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'image/gif' });
}
