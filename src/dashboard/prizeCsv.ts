// Paste a prize pool as CSV (or straight from Excel / Sheets: tab separated)
// on the tournament form. The format the user gave:
//
//   category,prize_per_unit_rs,quantity,total_rs
//   1st Position,5400,1,5400
//   Per Chicken,200,8,1600
//   MVP,500,1,500          ← MVP = most kills
//   WWCD,500,1,500
//
// Rows become: places (1st Position / 2nd Place / Rank 3 / Winner / Runner up /
// "6th-10th Position" ranges), perChicken × count ("Per Chicken"), mvp ("MVP",
// "Most Kills", "Top Fragger"), wwcd ("WWCD"), and any other named row an extra
// award. The total is the sum of the rows. The currency comes from the header
// suffix (_rs → RS) when there is one.
import type { PrizePool } from './PrizePoolFields';

export interface PrizeCsvResult {
  pool: PrizePool;
  /** rows read */
  rows: number;
  /** lines that had no amount and were ignored */
  skipped: string[];
}

/** Split one CSV line; "quoted, fields" keep their commas. */
function splitLine(line: string, sep: string): string[] {
  if (sep === '\t') return line.split('\t').map((c) => c.trim());
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q;
    } else if (ch === sep && !q) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const money = (s: string | undefined) => {
  const n = Number(String(s ?? '').replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const ORD = '(\\d+)\\s*(?:st|nd|rd|th)?';
const RANGE_RE = new RegExp(`^\\s*${ORD}\\s*(?:-|–|to)\\s*${ORD}\\b`, 'i');
const PLACE_RE = new RegExp(`^\\s*(?:${ORD}\\s*(?:position|place|rank|pos\\.?)?|(?:rank|place|position|pos\\.?)\\s*#?\\s*(\\d+))\\s*\\.?\\s*$`, 'i');

/** Which place a category names (1-based), or a range, or null. */
export function placeOf(category: string): [number, number] | null {
  const c = category.trim();
  if (/^(winner|champions?)$/i.test(c)) return [1, 1];
  const ru = c.match(/^(?:(\d+)\s*(?:st|nd|rd|th)?\s*)?runner[\s-]*up$/i);
  if (ru) { const k = ru[1] ? Number(ru[1]) : 1; return [k + 1, k + 1]; }
  const r = c.match(RANGE_RE);
  if (r) { const a = Number(r[1]); const b = Number(r[2]); return a > 0 && b >= a ? [a, b] : null; }
  const m = c.match(PLACE_RE);
  if (m) { const n = Number(m[1] || m[2]); return n > 0 ? [n, n] : null; }
  return null;
}

export function parsePrizeCsv(text: string, fallbackCurrency = 'USD'): PrizeCsvResult {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const sep = lines.some((l) => l.includes('\t')) ? '\t' : ',';
  let rows = lines.map((l) => splitLine(l, sep));

  // Header: a first row with no money in it.
  let col = { cat: 0, unit: 1, qty: 2, total: 3 };
  let currency = fallbackCurrency;
  const head = rows[0] || [];
  if (rows.length && !head.slice(1).some((c) => money(c) > 0)) {
    const h = head.map((c) => c.toLowerCase());
    const find = (re: RegExp, d: number) => { const i = h.findIndex((x) => re.test(x)); return i >= 0 ? i : d; };
    col = {
      cat: find(/categor|name|award|prize$|position|title/, 0),
      unit: find(/per|unit|each|amount|prize_/, 1),
      qty: find(/qty|quantity|count|no\.?|number/, 2),
      total: find(/total/, 3),
    };
    const suffix = h.map((x) => x.match(/_(rs|inr|npr|usd|eur|pkr|bdt|lkr)$/)).find(Boolean);
    if (suffix) currency = suffix[1].toUpperCase();
    rows = rows.slice(1);
  }

  const places: number[] = [];
  const pool: PrizePool = { total: 0, currency, places, wwcd: 0, mvp: 0, perChicken: 0, perChickenCount: 0, extras: [] };
  const skipped: string[] = [];
  let read = 0;
  let sum = 0;

  for (const r of rows) {
    const category = (r[col.cat] || '').replace(/^"|"$/g, '').trim();
    const qty = Math.max(1, Math.floor(money(r[col.qty])) || 1);
    let unit = money(r[col.unit]);
    let total = money(r[col.total]);
    if (r.length === 2) { unit = money(r[1]); total = unit; }
    if (!unit && total) unit = total / qty;
    if (!total) total = unit * qty;
    if (!category || !total) { skipped.push(r.join(sep === '\t' ? ' ' : ',')); continue; }
    read++;
    sum += total;

    if (/chicken|per\s*wwcd|per\s*win/i.test(category)) {
      pool.perChicken = unit;
      pool.perChickenCount = qty;
    } else if (/\bmvp\b|most\s*kills?|top\s*fragger/i.test(category)) {
      pool.mvp = (pool.mvp || 0) + total;
    } else if (/\bwwcd\b|winner\s*winner/i.test(category)) {
      pool.wwcd = (pool.wwcd || 0) + total;
    } else {
      const p = placeOf(category);
      if (p) {
        // "6th-10th Position, 500, 5": each place gets the unit amount.
        const each = p[0] === p[1] ? total : unit;
        for (let n = p[0]; n <= Math.min(p[1], 64); n++) places[n - 1] = each;
      } else if ((pool.extras || []).length < 8) {
        pool.extras!.push({ label: category.slice(0, 32), amount: total });
      }
    }
  }
  for (let i = 0; i < places.length; i++) if (!places[i]) places[i] = 0;
  pool.total = Math.round(sum * 100) / 100;
  return { pool, rows: read, skipped };
}
