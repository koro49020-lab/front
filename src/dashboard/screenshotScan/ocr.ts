import { createWorker, PSM, Worker as TesseractWorker } from 'tesseract.js';

/** A recognized word with its box in the (preprocessed) image's pixel space. */
export interface OcrWord {
  text: string;
  confidence: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

// Worker, wasm core and eng.traineddata are copied into public/tesseract by
// scripts/copy-tesseract.js, so OCR never needs the network.
function assetUrl(path: string) {
  return new URL(`${process.env.PUBLIC_URL || ''}${path}`, window.location.href).href;
}

let workerPromise: Promise<TesseractWorker> | null = null;

function getWorker(): Promise<TesseractWorker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const worker = await createWorker('eng', 1 /* LSTM_ONLY */, {
        workerPath: assetUrl('/tesseract/worker.min.js'),
        corePath: assetUrl('/tesseract/core'),
        langPath: assetUrl('/tesseract/lang'),
        gzip: true,
      });
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
        preserve_interword_spaces: '1',
      });
      return worker;
    })().catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

const SCALE = 2;
// Game result screens draw white text on dark *and* gold panels. Gold has a
// low blue channel and the dark panels are dark everywhere, so the minimum
// RGB channel isolates the white text on both.
const TEXT_MIN_CHANNEL = 150;

/**
 * Upscales and binarizes a screenshot into dark text on a white background.
 * `maxWidth`: cap the result's width (a phone-size screenshot doubled is
 * ~14 Mpx — slow, and near mobile canvas limits); never below 1×.
 */
async function preprocess(file: Blob, maxWidth?: number): Promise<{ canvas: HTMLCanvasElement; scale: number }> {
  const bitmap = await createImageBitmap(file);
  const scale = maxWidth ? Math.max(1, Math.min(SCALE, maxWidth / bitmap.width)) : SCALE;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.min(d[i], d[i + 1], d[i + 2]) >= TEXT_MIN_CHANNEL ? 0 : 255;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return { canvas, scale };
}

/** Runs OCR on one result screenshot and returns its words (+ the scale they are in). */
export async function recognizeScreenshot(file: Blob, maxWidth?: number): Promise<{ words: OcrWord[]; width: number; scale: number }> {
  const [worker, { canvas, scale }] = await Promise.all([getWorker(), preprocess(file, maxWidth)]);
  const { data } = await worker.recognize(canvas);
  const words = (data.words ?? [])
    .filter((w) => w.text.trim())
    .map((w) => ({
      text: w.text.trim(),
      confidence: w.confidence,
      x0: w.bbox.x0,
      y0: w.bbox.y0,
      x1: w.bbox.x1,
      y1: w.bbox.y1,
    }));
  return { words, width: canvas.width, scale };
}

// ── Region re-reads ────────────────────────────────────────────────────────
// The page pass (above) finds WHERE things are. Each name / number is then
// re-read from its own crop, which is far more accurate than one sparse pass
// over a whole screenshot: the crop is scaled to the size Tesseract reads
// best, thresholded for its own background (dark box, grey overlay or gold
// panel — Otsu per crop), and read with the right mode — one text line for a
// name, digits only for a slot / kill count / rank.

type Rect = { x0: number; y0: number; x1: number; y1: number };

function makeWorker(params: Record<string, string>): () => Promise<TesseractWorker> {
  let p: Promise<TesseractWorker> | null = null;
  return () => {
    if (!p) {
      p = (async () => {
        const worker = await createWorker('eng', 1, {
          workerPath: assetUrl('/tesseract/worker.min.js'),
          corePath: assetUrl('/tesseract/core'),
          langPath: assetUrl('/tesseract/lang'),
          gzip: true,
        });
        await worker.setParameters(params as any);
        return worker;
      })().catch((err) => {
        p = null;
        throw err;
      });
    }
    return p;
  };
}

/** One text line (a player name). */
const getLineWorker = makeWorker({ tessedit_pageseg_mode: PSM.SINGLE_LINE, preserve_interword_spaces: '1' });
/** Digits only — slot numbers, kill counts, ranks — read as a line and as a word. */
const getDigitWorker = makeWorker({ tessedit_pageseg_mode: PSM.SINGLE_LINE, tessedit_char_whitelist: '0123456789' });
const getDigitWordWorker = makeWorker({ tessedit_pageseg_mode: PSM.SINGLE_WORD, tessedit_char_whitelist: '0123456789' });

/** Otsu threshold of a 0..255 histogram. */
function otsu(hist: number[], total: number): number {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, thr = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) { best = between; thr = t; }
  }
  return thr;
}

/**
 * Crops `r` (source pixels) to black-on-white text, `targetH` px tall.
 * 'white': text is the brightest thing (white names/numbers) — the minimum
 * RGB channel separates it from dark AND gold backgrounds. 'bright': text is
 * coloured (the slot numbers) — the maximum channel.
 * `bias` shifts the Otsu threshold (a second attempt reads bolder/thinner).
 */
function cropCanvas(bitmap: ImageBitmap, r: Rect, mode: 'white' | 'bright', targetH: number, bias = 0, stretchX = 1): HTMLCanvasElement {
  return cropWithMap(bitmap, r, mode, targetH, bias, stretchX).canvas;
}

/** cropCanvas + a function taking a crop pixel back to source pixels. */
function cropWithMap(bitmap: ImageBitmap, r: Rect, mode: 'white' | 'bright', targetH: number, bias = 0, stretchX = 1): { canvas: HTMLCanvasElement; toSrc: (x: number, y: number) => [number, number] } {
  const sx = Math.max(0, Math.floor(r.x0)), sy = Math.max(0, Math.floor(r.y0));
  const sw = Math.max(1, Math.min(bitmap.width, Math.ceil(r.x1)) - sx);
  const sh = Math.max(1, Math.min(bitmap.height, Math.ceil(r.y1)) - sy);
  const k = Math.max(1, Math.min(5, targetH / sh));
  const pad = Math.max(16, Math.round(targetH * 0.35));
  const w = Math.round(sw * k * stretchX), h = Math.round(sh * k);
  const canvas = document.createElement('canvas');
  canvas.width = w + pad * 2;
  canvas.height = h + pad * 2;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, sx, sy, sw, sh, pad, pad, w, h);
  const img = ctx.getImageData(pad, pad, w, h);
  const d = img.data;
  const hist = new Array(256).fill(0);
  const vals = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const v = mode === 'white' ? Math.min(d[i], d[i + 1], d[i + 2]) : Math.max(d[i], d[i + 1], d[i + 2]);
    vals[j] = v;
    hist[v]++;
  }
  // Floor: on a near-empty crop Otsu splits background noise.
  // (dimmed slot numbers — a team that left — are only ~70 bright).
  const thr = Math.max(mode === 'white' ? 110 : 50, Math.min(235, otsu(hist, w * h) + bias));
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const v = vals[j] >= thr ? 0 : 255;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.putImageData(img, pad, pad);
  return { canvas, toSrc: (x, y) => [sx + (x - pad) / (k * stretchX), sy + (y - pad) / k] };
}

/**
 * Black ink blocks in a binarized crop (made with targetH 0, i.e. 1:1, pad
 * 16), as source-pixel rects: runs of rows with ink, each trimmed to its ink
 * columns. Blocks shorter than minHeight (source px — specks) are dropped.
 */
function inkBlocks(canvas: HTMLCanvasElement, src: Rect, minHeight: number): Rect[] {
  const pad = 16;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const { width: w, height: h } = canvas;
  const d = ctx.getImageData(0, 0, w, h).data;
  const ink = (x: number, y: number) => d[(y * w + x) * 4] < 128;
  const rowInk = new Array(h).fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (ink(x, y)) rowInk[y]++;
  const out: Rect[] = [];
  const minH = Math.max(6, minHeight);
  let y = 0;
  while (y < h) {
    if (rowInk[y] < 2) { y++; continue; }
    let end = y, gap = 0;
    while (end + 1 < h && gap <= 4) { end++; gap = rowInk[end] < 2 ? gap + 1 : 0; }
    const y1 = end - gap;
    let x0 = w, x1 = -1;
    for (let yy = y; yy <= y1; yy++) for (let x = 0; x < w; x++) if (ink(x, yy)) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
    if (y1 - y + 1 >= minH && x1 > x0) {
      const m = (y1 - y) * 0.15;
      out.push({ x0: src.x0 + x0 - pad - m, y0: src.y0 + y - pad - m, x1: src.x0 + x1 - pad + m, y1: src.y0 + y1 - pad + m });
    }
    y = end + 1;
  }
  return out;
}

/**
 * In a kill-count search area ("…  2 eliminations"), the number = the first
 * cluster of glyph columns from the left, ended by a gap wider than the
 * space between two digits. Specks (clusters much shorter than the text)
 * are skipped. Source-pixel rect, or null when there is no ink.
 */
function locateNumber(bitmap: ImageBitmap, r: Rect, up = 1, gapK = 0.2): Rect | null {
  const targetH = (r.y1 - r.y0) * up;
  const { canvas } = cropWithMap(bitmap, r, 'white', targetH);
  const pad = Math.max(16, Math.round(targetH * 0.35));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const w = canvas.width - pad * 2, h = canvas.height - pad * 2;
  if (w < 2 || h < 2) return null;
  const d = ctx.getImageData(pad, pad, w, h).data;
  const kk = w / (r.x1 - r.x0);
  const textH = h / 1.5;
  const colTop = new Array(w).fill(-1), colBottom = new Array(w).fill(-1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      if (d[(y * w + x) * 4] < 128) { if (colTop[x] < 0) colTop[x] = y; colBottom[x] = y; }
    }
  }
  const maxGap = Math.max(2, textH * gapK);
  let x = 0;
  while (x < w) {
    if (colTop[x] < 0) { x++; continue; }
    let end = x, gap = 0, top = colTop[x], bottom = colBottom[x];
    while (end + 1 < w && gap <= maxGap) {
      end++;
      if (colTop[end] < 0) gap++;
      else { gap = 0; top = Math.min(top, colTop[end]); bottom = Math.max(bottom, colBottom[end]); }
    }
    const x1 = end - gap;
    if (bottom - top >= textH * 0.55) {
      const m = textH * 0.2;
      return { x0: r.x0 + (x - m) / kk, y0: r.y0 + (top - m) / kk, x1: r.x0 + (x1 + m) / kk, y1: r.y0 + (bottom + m) / kk };
    }
    x = end + 1;
  }
  return null;
}

// (upscale, digit-gap) settings for finding the kill count. Each fails on a
// different few rows — the narrow "0" breaks into two strokes at 1:1, a wide
// gap swallows the "e" — so their vote is the answer: 58/58 right on the
// sample screenshots, against 51–53 for any one setting.
const KILL_LOCATES: [number, number][] = [[1, 0.2], [2, 0.2], [2, 0.32], [3, 0.32], [2, 0.45]];

/** The kill count in its search area, by vote of the locate settings; null when none read a number. */
async function readKills(bitmap: ImageBitmap, area: Rect): Promise<number | null> {
  const votes = new Map<number, number>();
  for (const [up, gapK] of KILL_LOCATES) {
    const spot = locateNumber(bitmap, area, up, gapK);
    const read = spot && await readNumber(bitmap, spot, 'white');
    if (read) votes.set(read.value, (votes.get(read.value) || 0) + 1 + read.confidence / 100);
  }
  let best: number | null = null, bestVotes = -1;
  votes.forEach((v, value) => { if (v > bestVotes) { bestVotes = v; best = value; } });
  return best;
}

export interface Reading { text: string; confidence: number; }

/** Reads one name strip; the best of two thresholds by confidence. */
async function readLine(bitmap: ImageBitmap, r: Rect): Promise<Reading> {
  const worker = await getLineWorker();
  let best: Reading = { text: '', confidence: 0 };
  for (const bias of [0, 25]) {
    const { data } = await worker.recognize(cropCanvas(bitmap, r, 'white', 72, bias));
    const text = (data.text || '').replace(/\s+/g, ' ').trim();
    if (text && data.confidence > best.confidence) best = { text, confidence: data.confidence };
    if (best.confidence >= 88) break;
  }
  return best;
}

// Read settings for the game's condensed digits, best first. Stretching the
// crop 1.6× wide is what makes Tesseract read them (measured on real
// screenshots: 15/25 slot numbers right unstretched, 23/25 with the vote).
const NUMBER_READS: { word: boolean; h: number }[] = [
  { word: false, h: 48 },
  { word: true, h: 72 },
  { word: false, h: 110 },
  { word: true, h: 110 },
];

/**
 * Reads a 1-2 digit number by a confidence-weighted vote of several read
 * settings; stops early when the first two agree confidently. null when no
 * setting produced a number. `confidence` = winning votes / all votes × 100.
 */
async function readNumber(bitmap: ImageBitmap, r: Rect, mode: 'white' | 'bright'): Promise<{ value: number; confidence: number } | null> {
  const [line, word] = await Promise.all([getDigitWorker(), getDigitWordWorker()]);
  const votes = new Map<number, number>();
  let total = 0;
  for (let i = 0; i < NUMBER_READS.length; i++) {
    const c = NUMBER_READS[i];
    const { data } = await (c.word ? word : line).recognize(cropCanvas(bitmap, r, mode, c.h, 0, 1.6));
    const t = (data.text || '').replace(/\D/g, '');
    const conf = Math.max(1, data.confidence);
    total += conf;
    if (/^\d{1,2}$/.test(t)) votes.set(Number(t), (votes.get(Number(t)) || 0) + conf);
    if (i === 1 && votes.size === 1 && total >= 170) break;
  }
  let best: { value: number; confidence: number } | null = null;
  votes.forEach((v, value) => { if (!best || v > best.confidence) best = { value, confidence: v }; });
  return best && { value: (best as any).value, confidence: Math.round(((best as any).confidence / total) * 100) };
}

const toSource = (r: Rect, scale: number): Rect => ({ x0: r.x0 / scale, y0: r.y0 / scale, x1: r.x1 / scale, y1: r.y1 / scale });
// RegExp() so the es5 TS target doesn't reject the `u` flag (see util.ts).
const NON_NAME = new RegExp('[^\\p{L}\\p{N}]', 'gu');
const readable = (t: string) => t.replace(NON_NAME, '').length;

/**
 * Picks between the page-pass reading and the line re-read of one name.
 * The line read wins unless it is clearly worse (much shorter — it lost
 * glyphs — or low confidence); both are kept for matching.
 */
function pickName(page: string, line: Reading): { name: string; alts: string[] } {
  const p = page.trim(), l = line.text.trim();
  if (!l) return { name: p, alts: [] };
  if (!p) return { name: l, alts: [] };
  const useLine = line.confidence >= 55 && readable(l) >= readable(p) * 0.7;
  return useLine ? { name: l, alts: l === p ? [] : [p] } : { name: p, alts: l === p ? [] : [l] };
}

// ── Slot-list OCR (in-game team list, slotList.ts) ─────────────────────────

/**
 * One in-game team-list screenshot → slot boxes (slot number + player names).
 * Page pass finds the boxes; every name is re-read on its own line and every
 * box's slot number by a digits-only pass; then the reading-order rule
 * (orderAndInferSlots, called by the caller) fixes/fills numbers.
 */
export async function recognizeSlotList(file: Blob, onProgress?: (done: number, total: number) => void): Promise<import('./slotList').SlotBox[]> {
  const { parseInGameSlotList } = await import('./slotList');
  // Phone screenshots are already large: ~1-1.2× is plenty for the layout pass.
  const { words, width, scale } = await recognizeScreenshot(file, 3000);
  const boxes = parseInGameSlotList(words, width);
  if (!boxes.length) return boxes;
  const bitmap = await createImageBitmap(file);
  const total = boxes.reduce((s, b) => s + b.players.length + 1, 0);
  let done = 0;
  try {
    for (const b of boxes) {
      if (b.slotRegion) {
        const read = await readNumber(bitmap, toSource(b.slotRegion, scale), 'bright');
        // A clear digits-only vote beats the page pass; a split one only fills a gap.
        if (read && read.value > 0 && (b.slot === null || read.confidence >= 60)) b.slot = read.value;
      }
      onProgress?.(++done, total);
      b.altNames = [];
      for (let i = 0; i < b.players.length; i++) {
        const rect = b.nameRects?.[i];
        if (!rect) { b.altNames.push([]); continue; }
        const picked = pickName(b.players[i], await readLine(bitmap, toSource(rect, scale)));
        b.players[i] = picked.name;
        b.altNames.push(picked.alts);
        onProgress?.(++done, total);
      }
    }
  } finally {
    bitmap.close();
  }
  return boxes;
}

// ── Result-screen OCR (parseResults.ts) ────────────────────────────────────

/**
 * One final result screenshot → player rows (rank, name, kills), not yet
 * matched to teams. Names re-read per line, kills and the team's rank by a
 * digits-only pass over their own areas.
 */
export async function recognizeResults(file: Blob, shotKey: string, onProgress?: (done: number, total: number) => void): Promise<import('./types').OcrRow[]> {
  const { parseScreenshotWords, rankStrips, resultColumns } = await import('./parseResults');
  const { words, width, scale } = await recognizeScreenshot(file, 3000);
  const bitmap = await createImageBitmap(file);
  try {
    // The page pass rarely reads the big rank numbers, and without them the
    // team blocks are guessed by chunks of 4. A digits-only sweep down each
    // column's rank strip finds them; they join the words as anchors.
    // (Tesseract's own sparse mode misses lone big digits: each ink block in
    // the strip is cut out and read on its own instead.)
    for (const strip of rankStrips(words, width)) {
      const src = toSource(strip, scale);
      for (const blob of inkBlocks(cropWithMap(bitmap, src, 'white', 0).canvas, src, (src.y1 - src.y0) * 0.03)) {
        // Rank 1 is an emblem (wide wings), not a digit: digits are taller than wide.
        if (blob.x1 - blob.x0 > (blob.y1 - blob.y0) * 1.15) continue;
        const read = await readNumber(bitmap, blob, 'white');
        if (!read || read.value < 1 || read.confidence < 50) continue;
        words.push({ text: String(read.value), confidence: read.confidence, x0: blob.x0 * scale, y0: blob.y0 * scale, x1: blob.x1 * scale, y1: blob.y1 * scale });
      }
    }
    // Rows the page pass missed: an ink line in a column's "eliminations"
    // band with no row there gets stand-in words (an "eliminations" word and
    // an empty name spanning the name area); its name and kills are then
    // re-read from the image like every other row.
    for (const col of resultColumns(words, width)) {
      const band = toSource({ x0: col.elimX0, y0: col.top, x1: col.elimX1, y1: col.bottom }, scale);
      for (const line of inkBlocks(cropWithMap(bitmap, band, 'white', 0).canvas, band, (col.h / scale) * 0.5)) {
        const cy = ((line.y0 + line.y1) / 2) * scale;
        const lh = (line.y1 - line.y0) * scale;
        if (lh < col.h * 0.5 || lh > col.h * 2) continue;
        if (col.rowYs.some((y) => Math.abs(y - cy) < col.h * 1.3)) continue;
        const y0 = cy - col.h / 2, y1 = cy + col.h / 2;
        words.push({ text: 'eliminations', confidence: 0, x0: col.elimX0, y0, x1: col.elimX1, y1 });
        words.push({ text: '', confidence: 0, x0: col.nameLeft, y0: cy - col.h * 0.7, x1: col.nameLeft + (col.elimX0 - col.nameLeft) * 0.55, y1: cy + col.h * 0.7 });
      }
    }
    const rows = parseScreenshotWords(words, width, shotKey).filter((r) => r.rawName || r.nameRect);
    const total = rows.length;
    let done = 0;
    for (const r of rows) {
      if (r.killsRect) {
        // The page pass's guess ("J" → 5) is only the fallback.
        const kills = await readKills(bitmap, toSource(r.killsRect, scale));
        if (kills !== null) r.kills = kills;
      }
      if (r.nameRect) {
        const picked = pickName(r.rawName, await readLine(bitmap, toSource(r.nameRect, scale)));
        r.rawName = picked.name;
        r.altNames = picked.alts;
      }
      onProgress?.(++done, total);
    }
    return rows;
  } finally {
    bitmap.close();
  }
}
