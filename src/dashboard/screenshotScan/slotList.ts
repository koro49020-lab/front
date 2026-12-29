// PUBG Mobile in-game team list ("Remaining 74  Team 19" screen) → slot boxes.
//
// The screen is a grid of boxes; each box = a big coloured slot number, then
// one line per player: "<name>   /0 Eliminations". Words come from OCR with
// pixel boxes. Parsing:
//   1. every "Eliminations" word marks one player line and, by its x, which
//      grid column the line is in (columns = clusters of those x positions);
//   2. the line's name = the words left of its "/0", inside that column;
//   3. a TALL digits-only word at the start of a line is the slot number
//      (spaced digits "1 4" are joined);
//   4. down each column, a line with a slot number starts a new box; a big
//      vertical gap with no number also starts one (number not read).
// Pure function: no DOM, so it is unit-tested with recorded OCR output.

export interface SlotWord {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  confidence?: number;
}

export interface SlotBox {
  /** In-game slot number, null when OCR could not read it. */
  slot: number | null;
  players: string[];
  column: number;
  /** Top of the box's first line (for ordering / merging). */
  y: number;
  /** Where the slot number is drawn (image pixels) — re-read with a digits-only OCR pass. */
  slotRegion?: { x0: number; y0: number; x1: number; y1: number };
  /** Where each player's name is drawn (same order as players) — re-read line by line in ocr.ts. */
  nameRects?: { x0: number; y0: number; x1: number; y1: number }[];
  /** Other readings of each name (same order as players). */
  altNames?: string[][];
}

const ELIM_RE = /^e?l?imin|liminat|minatio|nations?$/i;
const KILLS_RE = /^\/?[0-9oODQ]{0,2}$|^\/$/; // "/0", "/", "0" (the count before Eliminations)
const DIGITS_RE = /^[0-9]{1,2}$/;

const midY = (w: SlotWord) => (w.y0 + w.y1) / 2;
const height = (w: SlotWord) => w.y1 - w.y0;
const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/** Clusters sorted numbers: a new cluster starts after a gap > tol. Returns cluster centres. */
function clusters(values: number[], tol: number): number[] {
  const s = [...values].sort((a, b) => a - b);
  const out: number[][] = [];
  for (const v of s) {
    const last = out[out.length - 1];
    if (last && v - last[last.length - 1] <= tol) last.push(v);
    else out.push([v]);
  }
  return out.map((c) => c.reduce((a, b) => a + b, 0) / c.length);
}

type Rect = { x0: number; y0: number; x1: number; y1: number };
interface Line { column: number; y: number; slot: number | null; name: string; region?: Rect; nameRect: Rect; nameX0: number; tallX0?: number; }

export function parseInGameSlotList(words: SlotWord[], imageWidth: number): SlotBox[] {
  const clean = words.filter((w) => w.text && w.text.trim());
  const elims = clean.filter((w) => ELIM_RE.test(w.text.trim()));
  if (!elims.length) return [];

  const lineH = median(elims.map(height)) || 20;
  // Player names are drawn a little taller than "Eliminations"; the slot
  // number about twice as tall as a name.
  const nameH = median(clean.filter((w) => !elims.includes(w) && height(w) <= lineH * 1.6 && height(w) >= lineH * 0.8).map(height)) || lineH;
  const colCentres = clusters(elims.map((w) => w.x0), imageWidth * 0.06);
  const columnOf = (x: number) => {
    let best = 0;
    colCentres.forEach((c, i) => { if (Math.abs(c - x) < Math.abs(colCentres[best] - x)) best = i; });
    return best;
  };
  // Column i spans from the previous column's "Eliminations" right edge to its own.
  const colRight = colCentres.map((_, i) => Math.max(...elims.filter((e) => columnOf(e.x0) === i).map((e) => e.x1)));
  const colLeft = colCentres.map((_, i) => (i === 0 ? 0 : colRight[i - 1] + 1));

  const used = new Set<SlotWord>(elims);
  const lines: Line[] = [];
  for (const e of [...elims].sort((a, b) => midY(a) - midY(b))) {
    const col = columnOf(e.x0);
    const yc = midY(e);
    const inLine = clean
      .filter((w) => !used.has(w) && w.x1 <= e.x0 + 2 && w.x0 >= colLeft[col] - 2
        && Math.abs(midY(w) - yc) <= Math.max(lineH * 0.7, height(w) * 0.45))
      .sort((a, b) => a.x0 - b.x0);
    // Drop the trailing "/0" kill count.
    let tailX = e.x0;
    while (inLine.length && KILLS_RE.test(inLine[inLine.length - 1].text.trim())) tailX = inLine.pop()!.x0;
    // Leading TALL glyphs = the slot number, whatever OCR made of them
    // ("1 4", "| £5", "7.3"): never part of the name. Digits read cleanly are
    // used as is; otherwise the area is re-read by a digits-only pass.
    const tall: SlotWord[] = [];
    while (inLine.length > 1 && height(inLine[0]) >= nameH * 1.45 && tall.length < 4) tall.push(inLine.shift()!);
    // Stray bar/punctuation OCR puts in front of a name ("|", "i", "7]").
    while (inLine.length > 1 && /^[|\[\](){}!il.,:;'"`~_-]{1,2}$/.test(inLine[0].text.trim())) tall.push(inLine.shift()!);
    tall.forEach((w) => used.add(w));
    inLine.forEach((w) => used.add(w));
    const name = inLine.map((w) => w.text.trim()).join(' ').replace(/\s+/g, ' ').trim();
    const slotText = tall.map((w) => w.text.trim()).join('');
    const slot = DIGITS_RE.test(slotText) ? Number(slotText) : null;
    const nameX0 = inLine.length ? inLine[0].x0 : e.x0;
    const region = {
      x0: Math.max(colLeft[col], (tall[0]?.x0 ?? nameX0 - nameH * 2.6) - nameH * 0.3),
      y0: Math.max(0, Math.min(tall[0]?.y0 ?? Infinity, e.y0 - nameH * 0.7)),
      x1: Math.max(colLeft[col] + 1, nameX0 - 2),
      y1: Math.max(...tall.map((w) => w.y1), e.y1 + nameH * 0.7),
    };
    // The name's own strip: from just right of the slot number to just left
    // of "/0", a little taller than the text (accents, descenders).
    const nameRect = {
      x0: Math.max(region.x1 - nameH * 0.15, inLine.length ? inLine[0].x0 - nameH * 0.3 : region.x1),
      y0: yc - nameH * 0.85,
      x1: Math.max(nameX0 + 2, Math.min(tailX - nameH * 0.25, inLine.length ? inLine[inLine.length - 1].x1 + nameH * 1.5 : tailX)),
      y1: yc + nameH * 0.85,
    };
    lines.push({ column: col, y: e.y0, slot: slot && slot > 0 && slot <= 99 ? slot : null, name, region, nameRect, nameX0, tallX0: tall[0]?.x0 });
  }

  // Slot number area = left of where the column's names line up. An indented
  // first name ("   Jefoo") must not drag the area off the number, so the
  // column's usual name start (median) caps it.
  colCentres.forEach((_, col) => {
    const colLines = lines.filter((l) => l.column === col && l.name);
    if (!colLines.length) return;
    const left = median(colLines.map((l) => l.nameX0));
    for (const l of lines) {
      if (l.column !== col || !l.region) continue;
      const x1 = Math.min(l.nameX0, left) - 2;
      l.region.x1 = Math.max(colLeft[col] + 1, x1);
      l.region.x0 = Math.max(colLeft[col], Math.min(l.tallX0 ?? Infinity, x1 - nameH * 2.6) - nameH * 0.3);
    }
  });

  // Walk each column top to bottom.
  const boxes: SlotBox[] = [];
  colCentres.forEach((_, col) => {
    const colLines = lines.filter((l) => l.column === col).sort((a, b) => a.y - b.y);
    const pitch = median(colLines.slice(1).map((l, i) => l.y - colLines[i].y)) || lineH * 2;
    let cur: SlotBox | null = null;
    let lastY = -Infinity;
    for (const l of colLines) {
      const gap = l.y - lastY;
      if (l.slot !== null || !cur || gap > pitch * 1.6) {
        cur = { slot: l.slot, players: [], column: col, y: l.y, slotRegion: l.region, nameRects: [] };
        boxes.push(cur);
      }
      if (l.name) { cur.players.push(l.name); cur.nameRects!.push(l.nameRect); }
      lastY = l.y;
    }
  });
  return boxes.filter((b) => b.players.length || b.slot !== null);
}

/** Name key for "same player in another screenshot": letters/digits only, lowercase. */
const nameKey = (n: string) => n.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '');

function nearlySame(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  if (s.length >= 5 && l.includes(s)) return true;
  // ≤ 2 edits for names of 6+ chars (OCR reads the same name a little differently each time).
  if (s.length < 6 || l.length - s.length > 2) return false;
  let prev = Array.from({ length: l.length + 1 }, (_, i) => i);
  for (let i = 1; i <= s.length; i++) {
    const cur = [i];
    for (let j = 1; j <= l.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (s[i - 1] === l[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[l.length] <= 2;
}

/** Same team = at least half of the smaller box's players match. */
function sameTeam(a: SlotBox, b: SlotBox): boolean {
  const ka = a.players.map(nameKey).filter(Boolean);
  const kb = b.players.map(nameKey).filter(Boolean);
  if (!ka.length || !kb.length) return false;
  const hits = ka.filter((x) => kb.some((y) => nearlySame(x, y))).length;
  return hits >= Math.max(1, Math.ceil(Math.min(ka.length, kb.length) / 2));
}

/**
 * Several screenshots of the same list (it scrolls): one box per team.
 * Boxes are the same team when their slot numbers agree, or — when one has
 * no number — when their player names do; the box keeps any number read.
 * Players are unioned. Numbered boxes first, by slot; then unnumbered.
 */
export function mergeSlotBoxes(lists: SlotBox[][]): SlotBox[] {
  const out: SlotBox[] = [];
  for (const list of lists) {
    for (const b of list) {
      const have = (b.slot !== null && out.find((o) => o.slot === b.slot))
        || out.find((o) => (o.slot === null || b.slot === null) && sameTeam(o, b));
      if (!have) { out.push({ ...b, players: [...b.players], altNames: b.altNames?.map((a) => [...a]) }); continue; }
      if (have.slot === null && b.slot !== null) have.slot = b.slot;
      for (const p of b.players) {
        if (!have.players.some((q) => nearlySame(nameKey(q), nameKey(p)))) {
          have.players.push(p);
          if (have.altNames) have.altNames.push(b.altNames?.[b.players.indexOf(p)] || []);
        }
      }
    }
  }
  const known = out.filter((b) => b.slot !== null).sort((a, b) => (a.slot as number) - (b.slot as number));
  return [...known, ...out.filter((b) => b.slot === null)];
}

/**
 * The in-game list is sorted by slot in reading order (row by row, left to
 * right). Puts boxes in that order, drops slot reads that break it (an OCR
 * "77" between 21 and 24), and fills a gap whose numbers are forced
 * (between 18 and 21 with two boxes → 19, 20). Returns new boxes.
 */
export function orderAndInferSlots(boxes: SlotBox[]): SlotBox[] {
  if (!boxes.length) return [];
  const pitch = median(boxes.map((b) => b.y)) || 1;
  const rowsY = clusters(boxes.map((b) => b.y), Math.max(8, pitch * 0.05));
  const rowOf = (y: number) => rowsY.reduce((best, c, i) => (Math.abs(c - y) < Math.abs(rowsY[best] - y) ? i : best), 0);
  const ordered = boxes.map((b) => ({ ...b })).sort((a, b) => rowOf(a.y) - rowOf(b.y) || a.column - b.column);

  // Longest strictly increasing run of the slot numbers that were read.
  const idx = ordered.map((b, i) => (b.slot !== null ? i : -1)).filter((i) => i >= 0);
  const len: number[] = [];
  const prev: number[] = [];
  idx.forEach((i, k) => {
    len[k] = 1; prev[k] = -1;
    for (let j = 0; j < k; j++) {
      const a = ordered[idx[j]].slot!, b = ordered[i].slot!;
      // Room for the boxes in between: b - a must be at least their count + 1.
      if (b > a && b - a >= i - idx[j] && len[j] + 1 > len[k]) { len[k] = len[j] + 1; prev[k] = j; }
    }
  });
  const keep = new Set<number>();
  // Equal-length chains: keep the one ending lowest ("…16, 19" over "…16, 77").
  const longest = len.length ? Math.max(...len) : 0;
  let k = -1;
  len.forEach((l, i) => { if (l === longest && (k < 0 || ordered[idx[i]].slot! < ordered[idx[k]].slot!)) k = i; });
  while (k >= 0) { keep.add(idx[k]); k = prev[k]; }
  ordered.forEach((b, i) => { if (b.slot !== null && !keep.has(i)) b.slot = null; });

  // Forced gaps: known a … known b with exactly b - a - 1 unknown boxes between.
  const known = ordered.map((b, i) => (b.slot !== null ? i : -1)).filter((i) => i >= 0);
  for (let j = 0; j + 1 < known.length; j++) {
    const i0 = known[j], i1 = known[j + 1];
    const a = ordered[i0].slot!, b = ordered[i1].slot!;
    if (i1 - i0 > 1 && b - a === i1 - i0) for (let i = i0 + 1; i < i1; i++) ordered[i].slot = a + (i - i0);
  }
  return ordered;
}
