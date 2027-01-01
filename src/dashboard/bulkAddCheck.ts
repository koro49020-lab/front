// Final check of a group's Bulk add / Update-from-CSV before the teams go in.
// Runs when the user presses Add (after they've gone through the rows) and
// lists anything that looks like a mistake: a ticked team whose name or tag is
// not what the CSV says, the same team on two rows, clashing or missing slot
// numbers, rows that will be left out. Pure — no network, no React.
import { normalizeName } from './screenshotScan/util';

export type CheckLevel = 'error' | 'warn' | 'info';
export interface CheckIssue {
  level: CheckLevel;
  /** Short kind, for tests and grouping. */
  kind: 'name' | 'tag' | 'weak' | 'same-team' | 'dup-slot' | 'slot-taken' | 'dup-tag' | 'dup-name'
    | 'not-ticked' | 'not-found' | 'will-create' | 'keeps-slot' | 'slot-gap' | 'skipped';
  text: string;
  /** Result row index this is about (to jump to it), if any. */
  row?: number;
}

export interface CheckTeam { _id: string; teamFullName?: string; teamTag?: string }
export interface CheckRow {
  teamName: string;
  teamTag: string;
  slot: number | null;
  /** Line number in the pasted CSV. */
  rowNum: number;
  /** The tag was made up by the smart convert — don't compare it. */
  tagGuessed?: boolean;
  matches: CheckTeam[];
  /** Ticked team id, if any. */
  marked: string | null;
  /** Match score of the ticked team, 0..1. */
  score?: number;
}

export interface CheckInput {
  rows: CheckRow[];
  /** 'create' = the "Create missing & add" button: unmatched rows become new teams. */
  mode: 'add' | 'create';
  /** Update from CSV: teams already in the group keep their slot. */
  addOnly?: boolean;
  /** Teams already in the group → their slot. */
  groupSlots?: Map<string, number | null>;
  /** Rows the CSV reader skipped (missing name or tag). */
  parserWarnings?: string[];
}

const WEAK_SCORE = 0.6;

const rowLabel = (r: CheckRow) => `Row ${r.rowNum}${r.slot != null ? ` (slot ${r.slot})` : ''}`;
const teamLabel = (t: CheckTeam) => `${t.teamFullName || '?'} [${t.teamTag || '?'}]`;

export function checkBulkAdd({ rows, mode, addOnly, groupSlots, parserWarnings }: CheckInput): CheckIssue[] {
  const issues: CheckIssue[] = [];
  const slots = groupSlots || new Map<string, number | null>();

  for (const w of parserWarnings || []) issues.push({ level: 'warn', kind: 'skipped', text: w });

  const rowsByTeam = new Map<string, number[]>();
  // Slot → rows that will put a NEW team (not one already in the group) there.
  const rowsBySlot = new Map<number, number[]>();

  rows.forEach((r, i) => {
    const team = r.marked ? r.matches.find(m => m._id === r.marked) : undefined;
    if (!team) {
      if (r.matches.length === 0) {
        issues.push(mode === 'create'
          ? { level: 'info', kind: 'will-create', row: i, text: `${rowLabel(r)}: "${r.teamName} [${r.teamTag}]" is not in your teams — it will be created as a new team.` }
          : { level: 'warn', kind: 'not-found', row: i, text: `${rowLabel(r)}: "${r.teamName} [${r.teamTag}]" was not found — it will NOT be added.` });
        if (mode === 'create' && r.slot != null) (rowsBySlot.get(r.slot) || rowsBySlot.set(r.slot, []).get(r.slot)!).push(i);
      } else {
        issues.push({ level: 'warn', kind: 'not-ticked', row: i, text: `${rowLabel(r)}: nothing ticked for "${r.teamName} [${r.teamTag}]" — it will NOT be added.` });
      }
      return;
    }

    (rowsByTeam.get(team._id) || rowsByTeam.set(team._id, []).get(team._id)!).push(i);

    const nameDiffers = normalizeName(r.teamName) !== normalizeName(team.teamFullName || '');
    const tagDiffers = !r.tagGuessed && normalizeName(r.teamTag) !== normalizeName(team.teamTag || '');
    const pct = r.score != null ? ` (${Math.round(r.score * 100)}% match)` : '';
    if (r.score != null && r.score < WEAK_SCORE && (nameDiffers || tagDiffers)) {
      issues.push({ level: 'error', kind: 'weak', row: i, text: `${rowLabel(r)}: CSV says "${r.teamName} [${r.teamTag}]" but the ticked team is ${teamLabel(team)}${pct} — is this the right team?` });
    } else {
      if (nameDiffers) issues.push({ level: 'warn', kind: 'name', row: i, text: `${rowLabel(r)}: name is different — CSV "${r.teamName}", team "${team.teamFullName}"${pct}.` });
      if (tagDiffers) issues.push({ level: 'warn', kind: 'tag', row: i, text: `${rowLabel(r)}: tag is different — CSV [${r.teamTag}], team [${team.teamTag}].` });
    }

    const inGroup = slots.has(team._id);
    if (inGroup && addOnly) {
      const cur = slots.get(team._id);
      if (r.slot != null && cur != null && cur !== r.slot) {
        issues.push({ level: 'info', kind: 'keeps-slot', row: i, text: `${rowLabel(r)}: ${teamLabel(team)} is already in the group on slot ${cur} — it stays there, not slot ${r.slot}.` });
      }
      return;
    }
    if (r.slot != null) (rowsBySlot.get(r.slot) || rowsBySlot.set(r.slot, []).get(r.slot)!).push(i);
  });

  rowsByTeam.forEach((idx, id) => {
    if (idx.length < 2) return;
    const t = rows[idx[0]].matches.find(m => m._id === id)!;
    issues.push({ level: 'error', kind: 'same-team', row: idx[1], text: `${teamLabel(t)} is ticked on ${idx.length} rows (${idx.map(i => rows[i].rowNum).join(', ')}) — a team can only be in one slot; only one will be kept.` });
  });

  // Slots already used in the group by teams this paste doesn't move.
  const slotOwner = new Map<number, string>();
  if (!addOnly) {
    // Normal Bulk add re-slots any team it lists, so only unlisted group teams hold a slot.
    const listed = new Set(rowsByTeam.keys());
    slots.forEach((s, id) => { if (s != null && !listed.has(id)) slotOwner.set(s, id); });
  } else {
    slots.forEach((s, id) => { if (s != null) slotOwner.set(s, id); });
  }

  rowsBySlot.forEach((idx, slot) => {
    if (idx.length > 1) {
      issues.push({ level: 'warn', kind: 'dup-slot', row: idx[1], text: `Slot ${slot} is on ${idx.length} rows (${idx.map(i => rows[i].rowNum).join(', ')}) — all but one move to the next free slot.` });
    }
    if (slotOwner.has(slot)) {
      issues.push({ level: 'warn', kind: 'slot-taken', row: idx[0], text: `Slot ${slot} already has a team in this group — ${rows[idx[0]].teamName} moves to the next free slot.` });
    }
  });

  const byKey = (key: (r: CheckRow) => string) => {
    const m = new Map<string, number[]>();
    rows.forEach((r, i) => { const k = key(r); if (k) (m.get(k) || m.set(k, []).get(k)!).push(i); });
    return m;
  };
  byKey(r => (r.tagGuessed ? '' : normalizeName(r.teamTag))).forEach(idx => {
    if (idx.length < 2) return;
    const names = new Set(idx.map(i => normalizeName(rows[i].teamName)));
    if (names.size < 2) return; // the same team listed twice shows up as "ticked on N rows"
    issues.push({ level: 'warn', kind: 'dup-tag', row: idx[1], text: `Tag [${rows[idx[0]].teamTag}] is used by different names on rows ${idx.map(i => rows[i].rowNum).join(', ')} — typo in a tag?` });
  });
  byKey(r => normalizeName(r.teamName)).forEach(idx => {
    if (idx.length < 2) return;
    const team = new Set(idx.map(i => rows[i].marked || `row${i}`));
    if (team.size === 1) return; // already reported as the same team
    issues.push({ level: 'warn', kind: 'dup-name', row: idx[1], text: `"${rows[idx[0]].teamName}" is listed ${idx.length} times (rows ${idx.map(i => rows[i].rowNum).join(', ')}).` });
  });

  // Holes in the CSV's slot numbers (1 … highest), counting slots the group already fills.
  const csvSlots = rows.map(r => r.slot).filter((s): s is number => s != null);
  if (csvSlots.length >= 2) {
    const filled = new Set<number>([...csvSlots, ...Array.from(slots.values()).filter((s): s is number => s != null)]);
    const max = Math.max(...csvSlots);
    const gaps: number[] = [];
    for (let s = 1; s <= max && gaps.length <= 10; s++) if (!filled.has(s)) gaps.push(s);
    if (gaps.length) issues.push({ level: 'info', kind: 'slot-gap', text: `No team on slot${gaps.length === 1 ? '' : 's'} ${gaps.slice(0, 10).join(', ')}${gaps.length > 10 ? '…' : ''}.` });
  }

  const order: Record<CheckLevel, number> = { error: 0, warn: 1, info: 2 };
  return issues.sort((a, b) => order[a.level] - order[b.level]);
}

/** Warnings or errors — the user should look before adding. Info alone doesn't stop the add. */
export const needsReview = (issues: CheckIssue[]) => issues.some(i => i.level !== 'info');
