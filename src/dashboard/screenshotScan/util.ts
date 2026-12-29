// Ported from imageResize/src/matchData/util.ts.

let idSeq = 0;
export function makeId() {
  idSeq += 1;
  return `${Date.now()}-${idSeq}-${Math.random().toString(36).slice(2, 8)}`;
}

// Built with RegExp() so TypeScript's es5 target doesn't reject the `u` flag;
// Babel handles it at runtime like any other unicode regex.
const NON_NAME_CHARS = new RegExp('[^\\p{L}\\p{N}]', 'gu');

/** Lowercase letters/digits only (any script), for fuzzy comparisons and lookup keys. */
export function normalizeName(value: string): string {
  return value.toLowerCase().replace(NON_NAME_CHARS, '');
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

/** 0..1 similarity between two names after normalization. */
export function nameSimilarity(a: string, b: string): number {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return 0;
  return 1 - levenshtein(na, nb) / Math.max(na.length, nb.length);
}

// ── OCR-aware player-name matching ─────────────────────────────────────────
// Game fonts make OCR swap look-alike glyphs (O/0/D/Q, I/l/1/|, S/5, B/8, Z/2,
// G/6, rn/m, vv/w). Folding every look-alike to one letter before comparing
// turns "CLUTCHZ5" vs "CLUTCH25" or "Demaotivate" vs "Demotivate" into
// near-exact matches without loosening the threshold for real differences.

/** Accents off (Ä → A, Đ → D) so a name typed plainly still matches. */
function stripMarks(value: string): string {
  return value
    .normalize('NFKD')
    .replace(new RegExp('\\p{M}', 'gu'), '')
    .replace(/[ĐđÐð]/g, 'd')
    .replace(/[Øø]/g, 'o')
    .replace(/[×✕✖]/g, 'x')
    .replace(/[ŁłƗ]/g, 'l');
}

/** Lowercase, accents off, then look-alike glyphs folded together. */
export function ocrFold(value: string): string {
  return normalizeName(stripMarks(value))
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
    .replace(/[0odq]/g, 'o')
    .replace(/[1il|!]/g, 'i')
    .replace(/[7t]/g, 't')
    .replace(/[5s]/g, 's')
    .replace(/[8b]/g, 'b')
    .replace(/[2z]/g, 'z')
    .replace(/[6g9]/g, 'g')
    .replace(/[uv]/g, 'u')
    .replace(/[a4]/g, 'a');
}

function similarityOf(na: string, nb: string): number {
  if (!na || !nb) return 0;
  return 1 - levenshtein(na, nb) / Math.max(na.length, nb.length);
}

/**
 * 0..1 similarity of an OCR'd player name to a known one. The best of: plain
 * normalized, accent-free, look-alike-folded, and "one contains the other"
 * (OCR dropped a symbol/CJK character at an end, or the roster has the bare
 * name without the clan prefix).
 */
export function playerNameSimilarity(read: string, known: string): number {
  const a = normalizeName(read), b = normalizeName(known);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const fa = ocrFold(read), fb = ocrFold(known);
  let best = Math.max(similarityOf(a, b), similarityOf(normalizeName(stripMarks(read)), normalizeName(stripMarks(known))));
  // Folded matches are slightly discounted: two different names can fold equal.
  best = Math.max(best, similarityOf(fa, fb) * 0.97);
  const [s, l] = fa.length <= fb.length ? [fa, fb] : [fb, fa];
  if (s.length >= 4 && l.includes(s)) best = Math.max(best, 0.72 + 0.25 * (s.length / l.length));
  return best;
}
