// Video backgrounds / assets are compressed HERE, in the browser, before
// upload, so what Cloudinary stores (and OBS downloads) is already small:
//   - the first 5 s only (a background loops; a longer file is cut),
//   - made into a SEAMLESS LOOP: the last LOOP_FADE s cross-fade back into
//     the start, so the last frame runs straight on into the first and the
//     loop never jumps (the source's first 5 + LOOP_FADE s are used:
//     output u ∈ [0, D) shows source time u + F, and while that is past D it
//     is blended towards source time u + F − D, which ends exactly on the
//     frame the next loop starts with),
//   - at most 1920×1080 (the size these backgrounds are made at),
//   - source frame rate kept up to 60 fps, so motion stays smooth,
//   - H.264 in MP4 (VP9 / VP8 in WebM where H.264 cannot be encoded),
//     variable bitrate of ~0.07 bit per pixel per frame (1080p30 ≈ 4.4
//     Mbit/s, so 5 s ≈ 2.5 MB), a key frame every second, no audio,
//   - index at the front of the file, so it starts and loops at once.
// It plays as stored: no Cloudinary transform, no second lossy pass.
//
// Any format: two routes, tried in order.
//   1. Demux + decode with mediabunny (MP4/MOV, WebM/MKV, MPEG-TS, Ogg…).
//      Each encoder setup is tried with the hardware encoder, then the
//      software one: a hardware encoder can accept a setup and then fail
//      part-way ("The given encoding is not supported"), so a failure while
//      converting moves on to the next setup instead of stopping.
//   2. Anything else the browser can PLAY (other containers / codecs): it is
//      played muted in a hidden <video>, its first 5 s (+ the fade) of frames
//      are drawn and encoded, and that recording then goes through route 1
//      for the loop (takes about as long as the clip, at most ~6 s).
//
// Encoding runs on WebCodecs (Chrome / Edge) through mediabunny, loaded only
// when a video is picked.
//
// TRANSPARENT videos (WebM VP8/VP9 with alpha, or anything whose frames have
// see-through pixels) stay transparent: they are encoded as VP9 (else VP8)
// WITH alpha in WebM (H.264/MP4 cannot carry alpha), drawn on cleared
// transparent canvases, cross-faded so alpha blends correctly, and the result
// is checked to still carry alpha. A transparent source is never turned into
// an opaque video: if no encoder keeps the alpha, a WebM under the upload
// limit is kept as it is (not cut), else the upload stops with a message.

export const MAX_VIDEO_SECONDS = 5;
/** Seconds of cross-fade that close the loop. */
export const LOOP_FADE = 0.8;
const MAX_W = 1920;
const MAX_H = 1080;
const MAX_FPS = 60;
const BITS_PER_PIXEL = 0.07;
const MIN_BITRATE = 1_500_000;
const MAX_BITRATE = 8_000_000;
/** A transparent WebM that cannot be re-encoded with alpha is kept as is up to this size. */
const MAX_ALPHA_PASSTHROUGH_BYTES = 12 * 1024 * 1024;

/** Shared between the two routes: whether the source is known to be transparent. */
interface AlphaState { alpha: boolean }

export interface CompressedVideo {
  blob: Blob;
  width: number;
  height: number;
  /** Seconds, after the cut. */
  duration: number;
  fps: number;
  /** The source was longer than MAX_VIDEO_SECONDS and was cut. */
  trimmed: boolean;
  /** Seconds of cross-fade closing the loop (0: too short to loop). */
  loopFade: number;
  ext: 'mp4' | 'webm';
}

type Mb = typeof import('mediabunny');
type Codec = 'avc' | 'vp9' | 'vp8';
type Hw = 'no-preference' | 'prefer-software';
const HW: Hw[] = ['no-preference', 'prefer-software'];

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
const errMsg = (e: unknown) => (e as Error)?.message || String(e);
const bitrateFor = (w: number, h: number, fps: number) =>
  Math.round(Math.min(MAX_BITRATE, Math.max(MIN_BITRATE, w * h * fps * BITS_PER_PIXEL)));
function fitSize(w: number, h: number) {
  const scale = Math.min(1, MAX_W / w, MAX_H / h);
  return { width: even(w * scale), height: even(h * scale) };
}
const outputFor = (mb: Mb, codec: Codec) => {
  const target = new mb.BufferTarget();
  const output = new mb.Output({
    format: codec === 'avc' ? new mb.Mp4OutputFormat({ fastStart: 'in-memory' }) : new mb.WebMOutputFormat(),
    target,
  });
  return { target, output };
};
const result = (buf: ArrayBuffer, codec: Codec, w: number, h: number, duration: number, fps: number, trimmed: boolean, loopFade = 0): CompressedVideo => ({
  blob: new Blob([buf], { type: codec === 'avc' ? 'video/mp4' : 'video/webm' }),
  width: w,
  height: h,
  duration,
  fps,
  trimmed,
  loopFade,
  ext: codec === 'avc' ? 'mp4' : 'webm',
});

/**
 * Loop plan for a clip of `src` seconds: output length D and fade F, the
 * source used being [0, D + F). Clips under 1 s are not faded.
 */
export function loopPlan(src: number, max = MAX_VIDEO_SECONDS, fade = LOOP_FADE): { duration: number; fade: number } {
  if (!(src > 0)) return { duration: 0, fade: 0 };
  if (src >= max + fade) return { duration: max, fade };
  if (src < 1) return { duration: src, fade: 0 };
  const f = Math.min(fade, src * 0.25);
  return { duration: src - f, fade: f };
}

/** Weight of the loop-start frame at source time s (0 outside the fade). */
export const loopWeight = (s: number, duration: number, fade: number): number =>
  (fade > 0 && s >= duration ? Math.min(1, Math.max(0, (s - duration) / fade)) : 0);

export async function compressVideo(file: File, onProgress?: (fraction: number) => void): Promise<CompressedVideo> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoDecoder === 'undefined') {
    throw new Error(`${file.name}: this browser cannot compress video. Use Chrome or Edge.`);
  }
  const mb = await import('mediabunny');
  const reasons: string[] = [];
  const state: AlphaState = { alpha: false };
  try {
    const out = await viaDemux(mb, file, reasons, onProgress, undefined, state);
    if (out) return out;
  } catch (e) {
    reasons.push(errMsg(e));
  }
  try {
    onProgress?.(0);
    return await viaPlayback(mb, file, reasons, onProgress, state);
  } catch (e) {
    reasons.push(errMsg(e));
  }
  console.warn('[videoCompress] no conversion worked', { file: file.name, type: file.type, alpha: state.alpha, reasons });
  if (state.alpha) {
    throw new Error(`${file.name}: this transparent video could not be converted with its transparency (${reasons.slice(-3).join(' · ')}). Export it as WebM (VP9 with alpha) under 12 MB and try again.`);
  }
  throw new Error(`${file.name}: this video cannot be converted in this browser (${reasons.slice(-3).join(' · ')}). Try Chrome or Edge, or export it as MP4.`);
}

/** Route 1: mediabunny reads the file. null = it cannot (try route 2). */
async function viaDemux(mb: Mb, file: Blob, reasons: string[], onProgress?: (f: number) => void, trimmedOverride?: boolean, state?: AlphaState): Promise<CompressedVideo | null> {
  // Facts about the source, from a first look.
  const probe = new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.BlobSource(file) });
  let info: { w: number; h: number; srcFps: number; sourceDuration: number; first: number; alpha: boolean };
  try {
    const track = await probe.getPrimaryVideoTrack().catch(() => null);
    if (!track) { reasons.push('no video track mediabunny can read'); return null; }
    if (!(await track.canDecode().catch(() => false))) {
      reasons.push(`codec ${track.codec || 'unknown'} not decodable by WebCodecs`);
      return null;
    }
    // Some files (MPEG-TS, cut recordings) start at a later timestamp: the
    // 5 s are counted from the first frame, not from 0.
    const first = Math.max(0, await track.getFirstTimestamp().catch(() => 0));
    const sourceDuration = (await probe.computeDuration()) - first;
    if (!Number.isFinite(sourceDuration) || sourceDuration <= 0) { reasons.push('no length'); return null; }
    const stats = await track.computePacketStats(120).catch(() => null);
    const srcFps = stats && Number.isFinite(stats.averagePacketRate) && stats.averagePacketRate > 0 ? stats.averagePacketRate : 30;
    // WebM AlphaMode / alpha side data: the frames can be see-through.
    const alpha = !!(await track.canBeTransparent().catch(() => false));
    if (alpha && state) state.alpha = true;
    info = { w: track.displayWidth, h: track.displayHeight, srcFps, sourceDuration, first, alpha };
  } finally {
    try { probe.dispose(); } catch { /* older mediabunny */ }
  }

  const plan = loopPlan(info.sourceDuration);
  const duration = plan.duration;
  const trimmed = trimmedOverride ?? info.sourceDuration > plan.duration + plan.fade + 0.05;
  const { width, height } = fitSize(info.w, info.h);
  const fps = Math.min(MAX_FPS, Math.round(info.srcFps));
  const quality = new mb.Quality({ bitrate: bitrateFor(width, height, fps), bitrateMode: 'variable' });
  const small = { w: even(width * Math.min(1, 1280 / width)), h: even(height * Math.min(1, 1280 / width)) };

  // Tried in order until one converts all the way: some files (odd sizes,
  // rotation metadata, unusual profiles) or encoders refuse a setup.
  const alpha = info.alpha;
  // Transparent: VP9 / VP8 with alpha in WebM only (H.264 in MP4 has no alpha).
  const attempts: { codec: Codec; w: number; h: number; explicit: boolean }[] = alpha ? [
    { codec: 'vp9', w: width, h: height, explicit: true },
    { codec: 'vp9', w: width, h: height, explicit: false },
    { codec: 'vp8', w: width, h: height, explicit: true },
    { codec: 'vp9', w: small.w, h: small.h, explicit: false },
  ] : [
    { codec: 'avc', w: width, h: height, explicit: true },
    { codec: 'avc', w: width, h: height, explicit: false },
    { codec: 'vp9', w: width, h: height, explicit: true },
    { codec: 'vp8', w: width, h: height, explicit: true },
    { codec: 'avc', w: small.w, h: small.h, explicit: false },
  ];
  for (const at of attempts) {
    for (const hw of HW) {
      const q = at.explicit ? quality : new mb.Quality('high');
      const label = `${at.codec}${alpha ? '+alpha' : ''} ${at.w}×${at.h}${hw === 'prefer-software' ? ' sw' : ''}`;
      if (!(await mb.canEncodeVideo(at.codec, { width: at.w, height: at.h, frameRate: fps, quality: q, hardwareAcceleration: hw, ...(alpha ? { alpha: 'keep' as const } : {}) }).catch(() => false))) {
        reasons.push(`${label}: not encodable`);
        continue;
      }
      // A fresh reader each try: a failed conversion may leave the last one half-read.
      const input = new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.BlobSource(file) });
      const { target, output } = outputFor(mb, at.codec);
      try {
        const track = await input.getPrimaryVideoTrack();
        if (!track) { reasons.push(`${label}: no video track`); continue; }
        const source = new mb.VideoSampleSource({ codec: at.codec, quality: q, keyFrameInterval: 1, hardwareAcceleration: hw, sizeChangeBehavior: 'fill', ...(alpha ? { alpha: 'keep' as const } : {}) });
        output.addVideoTrack(source, { frameRate: fps, ...(alpha ? { canBeTransparent: true } : {}) });
        await output.start();
        await encodeLoop(mb, track, source, { first: info.first, duration, fade: plan.fade, w: at.w, h: at.h, fps, alpha }, onProgress);
        await output.finalize();
        if (!target.buffer || target.buffer.byteLength < 1000) { reasons.push(`${label}: empty file`); continue; }
        const out = result(target.buffer, at.codec, at.w, at.h, duration, fps, trimmed, plan.fade);
        if (alpha && !(await keepsAlpha(mb, out.blob))) { reasons.push(`${label}: alpha was lost`); continue; }
        return out;
      } catch (e) {
        // e.g. "The given encoding is not supported." from a hardware encoder part-way through.
        reasons.push(`${label}: ${errMsg(e)}`);
        await output.cancel().catch(() => {});
      } finally {
        try { input.dispose(); } catch { /* older mediabunny */ }
      }
    }
  }
  if (alpha) {
    // Never an opaque copy of a transparent video: keep a WebM as it is.
    const webm = file.type === 'video/webm' || /\.webm$/i.test((file as File).name || '');
    if (webm && file.size <= MAX_ALPHA_PASSTHROUGH_BYTES) {
      reasons.push('kept the original WebM (alpha)');
      return {
        blob: file.type === 'video/webm' ? file : new Blob([file], { type: 'video/webm' }),
        width: info.w, height: info.h, duration: info.sourceDuration, fps,
        trimmed: false, loopFade: 0, ext: 'webm',
      };
    }
    throw new Error('no encoder kept the transparency');
  }
  return null;
}

/** Whether an encoded clip still carries alpha (WebM AlphaMode / alpha side data). */
async function keepsAlpha(mb: Mb, blob: Blob): Promise<boolean> {
  const input = new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.BlobSource(blob) });
  try {
    const track = await input.getPrimaryVideoTrack();
    return !!track && !!(await track.canBeTransparent());
  } catch {
    return false;
  } finally {
    try { input.dispose(); } catch { /* older mediabunny */ }
  }
}

/** Whether the frame the video shows now has any see-through pixel. */
function frameHasAlpha(video: HTMLVideoElement): boolean {
  try {
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 90;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(video, 0, 0, c.width, c.height);
    const { data } = g.getImageData(0, 0, c.width, c.height);
    for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
  } catch { /* unreadable: treat as opaque */ }
  return false;
}

/**
 * Decodes source [first + F, first + D + F) and encodes it as [0, D); past D
 * each frame is blended towards the matching frame of [first, first + F)
 * (read by a second decoder alongside), so the output ends on the frame it
 * starts with. Frame rate capped at MAX_FPS.
 */
async function encodeLoop(
  mb: Mb, track: InstanceType<Mb['InputVideoTrack']>, source: InstanceType<Mb['VideoSampleSource']>,
  o: { first: number; duration: number; fade: number; w: number; h: number; fps: number; alpha?: boolean },
  onProgress?: (f: number) => void,
): Promise<void> {
  const { first, duration: D, fade: F, w, h } = o;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  const alpha = !!o.alpha;
  // Transparent sources are decoded onto transparent canvases (default: black behind).
  const sinkAlpha = alpha ? { alpha: true } : {};
  const main = new mb.CanvasSink(track, { width: w, height: h, fit: 'fill', poolSize: 2, ...sinkAlpha }).canvases(first + F, first + F + D);
  // The loop's start frames, consumed only during the fade (no pool: two are held at once).
  const head = F > 0 ? new mb.CanvasSink(track, { width: w, height: h, fit: 'fill', ...sinkAlpha }).canvases(first, first + F) : null;
  let headCur: { canvas: CanvasImageSource; timestamp: number } | null = null;
  let headNext = head ? (await head.next()).value || null : null;
  const minGap = 1 / MAX_FPS - 1e-4;
  let lastTs = -1;
  try {
    for await (const c of main) {
      const s = c.timestamp - first; // source time, from the clip start
      const ts = Math.max(0, s - F);
      if (ts >= D) break;
      if (lastTs >= 0 && ts - lastTs < minGap) continue;
      const weight = loopWeight(s, D, F);
      if (weight > 0 && head) {
        const want = first + (s - D);
        while (headNext && headNext.timestamp <= want + 1e-4) {
          headCur = headNext as any;
          headNext = (await head.next()).value || null;
        }
        if (!headCur && headNext) headCur = headNext as any;
      }
      if (alpha) {
        // Cleared each frame (a see-through frame must not show the last one),
        // and the fade adds (1 − w)·A + w·B so the alpha blends too.
        g.clearRect(0, 0, w, h);
        const fading = weight > 0 && !!headCur;
        g.globalAlpha = fading ? 1 - weight : 1;
        g.drawImage(c.canvas as CanvasImageSource, 0, 0, w, h);
        if (fading) {
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = weight;
          g.drawImage(headCur!.canvas as CanvasImageSource, 0, 0, w, h);
          g.globalCompositeOperation = 'source-over';
        }
        g.globalAlpha = 1;
      } else {
        g.globalAlpha = 1;
        g.drawImage(c.canvas as CanvasImageSource, 0, 0, w, h);
        if (weight > 0 && headCur) {
          g.globalAlpha = weight;
          g.drawImage(headCur.canvas as CanvasImageSource, 0, 0, w, h);
          g.globalAlpha = 1;
        }
      }
      const sample = new mb.VideoSample(canvas, { timestamp: ts, duration: Math.max(1 / MAX_FPS, c.duration || 1 / o.fps) });
      try { await source.add(sample); } finally { sample.close(); }
      lastTs = ts;
      onProgress?.(Math.min(1, ts / D));
    }
  } finally {
    await main.return(undefined).catch(() => {});
    if (head) await head.return(undefined).catch(() => {});
  }
  if (lastTs < 0) throw new Error('no frames decoded');
}

/** Route 2: the browser plays it; its frames are drawn and encoded. */
async function viaPlayback(mb: Mb, file: File, reasons: string[], onProgress?: (f: number) => void, state: AlphaState = { alpha: false }): Promise<CompressedVideo> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('the browser did not open it')), 20_000);
      video.onloadeddata = () => { clearTimeout(t); resolve(); };
      video.onerror = () => { clearTimeout(t); reject(new Error('the browser cannot play this format')); };
    });
    if (!video.videoWidth || !video.videoHeight) throw new Error('no picture in it');
    if (!state.alpha && frameHasAlpha(video)) state.alpha = true;
    const alpha = state.alpha;
    const srcDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : MAX_VIDEO_SECONDS;
    // Recorded with the fade's extra second, then looped by route 1.
    const duration = Math.min(srcDuration, MAX_VIDEO_SECONDS + LOOP_FADE);
    const trimmed = srcDuration > MAX_VIDEO_SECONDS + LOOP_FADE + 0.05;
    const { width, height } = fitSize(video.videoWidth, video.videoHeight);
    const fps = 30;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    // Twice the final bitrate: this recording is encoded once more for the loop.
    const quality = new mb.Quality({ bitrate: Math.min(MAX_BITRATE * 2, bitrateFor(width, height, fps) * 2), bitrateMode: 'variable' });

    const keep = alpha ? { alpha: 'keep' as const } : {};
    for (const codec of (alpha ? ['vp9', 'vp8'] : ['avc', 'vp9', 'vp8']) as Codec[]) {
      for (const hw of HW) {
        const label = `play+${codec}${alpha ? '+alpha' : ''}${hw === 'prefer-software' ? ' sw' : ''}`;
        if (!(await mb.canEncodeVideo(codec, { width, height, frameRate: fps, quality, hardwareAcceleration: hw, ...keep }).catch(() => false))) {
          reasons.push(`${label}: not encodable`);
          continue;
        }
        const { target, output } = outputFor(mb, codec);
        const source = new mb.VideoSampleSource({ codec, quality, keyFrameInterval: 1, hardwareAcceleration: hw, sizeChangeBehavior: 'fill', ...keep });
        output.addVideoTrack(source, { frameRate: fps, ...(alpha ? { canBeTransparent: true } : {}) });
        try {
          await output.start();
          await recordFrames(mb, video, g, canvas, source, duration, onProgress, alpha);
          await output.finalize();
          if (!target.buffer || target.buffer.byteLength < 1000) { reasons.push(`${label}: empty file`); continue; }
          const recorded = result(target.buffer, codec, width, height, duration, fps, trimmed);
          if (alpha && !(await keepsAlpha(mb, recorded.blob))) { reasons.push(`${label}: alpha was lost`); continue; }
          // Close the loop on the recording; if that fails, the plain recording cut to 5 s is still better than nothing.
          const looped = await viaDemux(mb, recorded.blob, reasons, undefined, trimmed).catch((e) => { reasons.push(`loop: ${errMsg(e)}`); return null; });
          return looped || recorded;
        } catch (e) {
          reasons.push(`${label}: ${errMsg(e)}`);
          await output.cancel().catch(() => {});
        }
      }
    }
    throw new Error('no encoder worked while playing it');
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

/** Plays `video` from 0 and encodes each shown frame until `duration` s. */
function recordFrames(
  mb: Mb, video: HTMLVideoElement, g: CanvasRenderingContext2D, canvas: HTMLCanvasElement,
  source: InstanceType<Mb['VideoSampleSource']>, duration: number, onProgress?: (f: number) => void, alpha = false,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let chain: Promise<void> = Promise.resolve();
    let failed = false;
    let done = false;
    let lastTs = -1;
    const finish = () => {
      if (done) return;
      done = true;
      video.pause();
      chain.then(resolve, reject);
    };
    const add = (ts: number) => {
      if (failed || ts <= lastTs) return;
      lastTs = ts;
      if (alpha) g.clearRect(0, 0, canvas.width, canvas.height);
      g.drawImage(video, 0, 0, canvas.width, canvas.height);
      const sample = new mb.VideoSample(canvas, { timestamp: ts, duration: 1 / 30 });
      chain = chain.then(() => source.add(sample)).finally(() => sample.close()).catch((e) => { failed = true; throw e; });
      onProgress?.(Math.min(1, ts / duration));
    };
    const rvfc = (video as any).requestVideoFrameCallback?.bind(video);
    const tick = (_now: number, meta?: { mediaTime: number }) => {
      if (done) return;
      const ts = meta ? meta.mediaTime : video.currentTime;
      if (ts >= duration || failed) { finish(); return; }
      add(ts);
      if (rvfc) rvfc(tick); else requestAnimationFrame((n) => tick(n));
    };
    video.onended = finish;
    video.currentTime = 0;
    video.play().then(() => {
      add(0);
      if (rvfc) rvfc(tick); else requestAnimationFrame((n) => tick(n));
    }, (e) => reject(new Error(`could not play it (${errMsg(e)})`)));
    // Never hang: the clip's length plus a margin.
    setTimeout(finish, (duration + 10) * 1000);
  });
}
