import React, { useCallback, useEffect, useMemo, useRef, useState, ChangeEvent } from 'react';
import { FaImage, FaTimes, FaExclamationTriangle, FaPlus, FaArrowLeft, FaArrowRight } from 'react-icons/fa';
import api from '../login/api';
import { ImportResultView, MatchCsvImportResult, Stat } from './MatchDataCsvImport';
import { useTournamentMatches } from './useTournamentMatches';
import type { DirectoryTeam, OcrRow } from './screenshotScan/types';
import type { SlotBox } from './screenshotScan/slotList';
import {
  LineupTeam, LineupPlayer, ResultGroup, NAME_MATCH, NAME_GUESS, PLAYER_ID_FORMAT,
  buildLineup, matchLineupPlayers, groupResultRows, matchResults, pairGroupWithTeam,
  buildPreview, importRows, guessSlots, placePoints, teamForSlot,
} from './screenshotScan/resultWizard';
import { makeId } from './screenshotScan/util';

// ── MatchData result import from two screenshots ─────────────────────────────
// Step 1 — the in-game team list (slot number + player names per box): each
//   box is matched to a team of this match, each name to a known player of
//   the roster source picked (a previous match, every match, or the Teams
//   catalog) and so to a UID. Unmatched names are highlighted; every name and
//   UID can be edited.
// Step 2 — the final result screen (rank, name, N eliminations): each block
//   is matched to the step-1 line-up — same game font both times, so names
//   match reliably — giving every player's kills and the team's rank.
// Step 3 — preview of the standings; import posts to the same
//   POST /matchdata/:id/import-csv the CSV import uses (rank → place points).
// OCR runs in the browser (screenshotScan/ocr.ts); the server only gets the
// UID directory request and the final import.

type Step = 'lineup' | 'results' | 'preview';

const inputCls = 'bg-[#0B0C0E] border border-[#24262B] text-[#F4F2EE] font-mono text-[11px] px-2 py-1 outline-none focus-visible:border-[#E11D2E] min-w-0';
const RED = 'border-[#E11D2E]/70';
const AMBER = 'border-[#F59E0B]/70';

/** Highlight for how well a read name matched. */
function matchTone(sim: number, matched: boolean): { cls: string; label: string; color: string } {
  if (!matched) return { cls: RED, label: 'no match', color: 'text-[#E11D2E]' };
  if (sim >= NAME_MATCH) return { cls: '', label: 'matched', color: 'text-[#22C55E]' };
  if (sim >= NAME_GUESS) return { cls: AMBER, label: 'check', color: 'text-[#F59E0B]' };
  return { cls: AMBER, label: 'guess', color: 'text-[#F59E0B]' };
}

const Btn: React.FC<{ onClick: () => void; disabled?: boolean; primary?: boolean; children: React.ReactNode; className?: string }> = ({ onClick, disabled, primary, children, className = '' }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`flex items-center justify-center gap-2 px-5 py-3 font-display font-bold text-[12px] tracking-wide disabled:opacity-40 disabled:cursor-not-allowed ${primary
      ? 'bg-[#E11D2E] hover:bg-[#8C1220] text-white'
      : 'border border-[#24262B] text-[#93959C] hover:border-[#E11D2E]/50 hover:text-[#E11D2E]'} ${className}`}
  >
    {children}
  </button>
);

const DropZone: React.FC<{ id: string; busy: string | null; count: number; title: string; hint: string; onFiles: (f: File[]) => void }> = ({ id, busy, count, title, hint, onFiles }) => (
  <>
    <label htmlFor={id} className={`flex flex-col items-center gap-2 mt-4 px-4 py-6 border border-dashed border-[#24262B] ${busy ? 'cursor-wait' : 'cursor-pointer hover:border-[#E11D2E]/50'}`}>
      <FaImage size={18} className="text-[#E11D2E]" />
      <span className="text-sm font-semibold text-[#F4F2EE] text-center">
        {busy || (count ? `${count} screenshot${count === 1 ? '' : 's'} read — add more (the list scrolls)` : title)}
      </span>
      <span className="font-mono text-[10px] text-[#55565C] text-center">{hint}</span>
    </label>
    <input
      id={id}
      type="file"
      accept="image/*"
      multiple
      className="hidden"
      disabled={!!busy}
      onChange={(e: ChangeEvent<HTMLInputElement>) => { const f = Array.from(e.target.files || []); e.target.value = ''; onFiles(f); }}
    />
  </>
);

const MatchDataScreenshotImportModal: React.FC<{
  matchDataId: string;
  tournamentId?: string;
  matchId?: string;
  onClose: () => void;
  onImported: (result: MatchCsvImportResult) => void;
}> = ({ matchDataId, tournamentId, matchId, onClose, onImported }) => {
  const { options: matchOptions } = useTournamentMatches(tournamentId, matchId);
  const [step, setStep] = useState<Step>('lineup');

  // Roster source → known names + UIDs per team of this match.
  const [source, setSource] = useState('all');
  const [directory, setDirectory] = useState<DirectoryTeam[]>([]);
  const [dirLoading, setDirLoading] = useState(false);
  const [dirError, setDirError] = useState<string | null>(null);
  const teamById = useMemo(() => new Map(directory.map(t => [t.teamId, t])), [directory]);

  const [busy, setBusy] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  // Step 1: slot boxes as read (kept to re-match when the source changes) → line-up.
  const boxesRef = useRef<(SlotBox & { slotGuessed?: boolean })[]>([]);
  const [lineupShots, setLineupShots] = useState(0);
  const [lineup, setLineup] = useState<LineupTeam[]>([]);
  /** Players whose name/UID the user typed: kept when the roster source changes. */
  const editedRef = useRef<Set<string>>(new Set());

  // Step 2: result rows as read → groups matched to the line-up.
  const resultRowsRef = useRef<OcrRow[]>([]);
  const [resultShots, setResultShots] = useState(0);
  const [groups, setGroups] = useState<ResultGroup[]>([]);

  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [result, setResult] = useState<MatchCsvImportResult | null>(null);

  const lineupRef = useRef(lineup);
  lineupRef.current = lineup;

  /** Re-matches the line-up against a directory, keeping hand-typed names/UIDs. */
  const rematchLineup = useCallback((dir: DirectoryTeam[]) => {
    const fresh = buildLineup(boxesRef.current, dir);
    const old = lineupRef.current;
    setLineup(fresh.map((t0, i) => {
      const prev = old[i];
      if (!prev) return t0;
      // A team picked by hand stays picked under the new roster.
      const t = prev.teamBy === 'hand' && prev.teamId
        ? { ...matchLineupPlayers(t0, dir.find(d => d.teamId === prev.teamId)), teamBy: 'hand' as const, namesSuggest: undefined }
        : t0;
      return {
        ...t,
        key: prev.key,
        slot: prev.slot,
        slotGuessed: prev.slotGuessed,
        players: t.players.map((p, j) => {
          const before = prev.players[j];
          if (!before) return p;
          return editedRef.current.has(before.id) ? { ...before } : { ...p, id: before.id };
        }),
      };
    }));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setDirLoading(true);
    setDirError(null);
    api.get(`/matchdata/${matchDataId}/uid-directory`, { params: { source } })
      .then(({ data }) => {
        if (cancelled) return;
        const dir: DirectoryTeam[] = Array.isArray(data?.teams) ? data.teams : [];
        setDirectory(dir);
        if (boxesRef.current.length) rematchLineup(dir);
      })
      .catch((err: any) => { if (!cancelled) setDirError(err?.response?.data?.error || 'Could not load the roster'); })
      .finally(() => { if (!cancelled) setDirLoading(false); });
    return () => { cancelled = true; };
  }, [matchDataId, source, rematchLineup]);

  const directoryRef = useRef(directory);
  directoryRef.current = directory;

  // ── Step 1: read the in-game team list ─────────────────────────────────────
  const scanLineup = useCallback(async (files: File[]) => {
    const images = files.filter(f => f.type.startsWith('image/'));
    if (!images.length) return;
    setScanError(null);
    try {
      const { recognizeSlotList } = await import('./screenshotScan/ocr');
      const { orderAndInferSlots, mergeSlotBoxes } = await import('./screenshotScan/slotList');
      const lists: SlotBox[][] = [];
      for (let i = 0; i < images.length; i++) {
        const label = `Reading team list ${i + 1} of ${images.length}`;
        setBusy(`${label}…`);
        const boxes = await recognizeSlotList(images[i], (d, t) => setBusy(`${label} — ${Math.round((d / t) * 100)}%`));
        // Slot numbers not read get a neighbour guess (kept apart from the
        // read ones so a wrong guess never merges two teams).
        const ordered = orderAndInferSlots(boxes);
        const guessed = guessSlots(ordered);
        lists.push(ordered.map((b, j) => ({ ...b, guessSlot: guessed[j].slotGuessed ? guessed[j].slot : null } as any)));
      }
      const prior = boxesRef.current.map(b => ({ ...b, slot: b.slotGuessed ? null : b.slot, guessSlot: b.slotGuessed ? b.slot : null } as any));
      const merged = mergeSlotBoxes([prior, ...lists]).filter(b => b.players.length)
        .map((b: any) => (b.slot === null && b.guessSlot != null ? { ...b, slot: b.guessSlot, slotGuessed: true } : { ...b, slotGuessed: false }));
      if (!merged.length) {
        setScanError('No team boxes found. Use the in-game team list (the screen with "/0 Eliminations" after each name).');
        return;
      }
      boxesRef.current = merged;
      editedRef.current = new Set();
      lineupRef.current = [];
      setLineup(buildLineup(merged, directoryRef.current));
      setLineupShots(c => c + images.length);
    } catch (err: any) {
      setScanError(err?.message || 'Could not read the screenshot');
    } finally {
      setBusy(null);
    }
  }, []);

  // ── Step 2: read the final result screen ───────────────────────────────────
  const scanResults = useCallback(async (files: File[]) => {
    const images = files.filter(f => f.type.startsWith('image/'));
    if (!images.length) return;
    setScanError(null);
    try {
      const { recognizeResults } = await import('./screenshotScan/ocr');
      const fresh: OcrRow[] = [];
      for (let i = 0; i < images.length; i++) {
        const label = `Reading results ${i + 1} of ${images.length}`;
        setBusy(`${label}…`);
        fresh.push(...await recognizeResults(images[i], `res${Date.now()}-${i}`, (d, t) => setBusy(`${label} — ${Math.round((d / t) * 100)}%`)));
      }
      if (!fresh.length) {
        setScanError('No result rows found. Use the final result screen (rank, player name, "N eliminations").');
        return;
      }
      resultRowsRef.current = [...resultRowsRef.current, ...fresh];
      setGroups(matchResults(groupResultRows(resultRowsRef.current), lineupRef.current));
      setResultShots(c => c + images.length);
    } catch (err: any) {
      setScanError(err?.message || 'Could not read the screenshot');
    } finally {
      setBusy(null);
    }
  }, []);

  // Ctrl+V a screenshot into the current step.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files || []);
      if (!files.some(f => f.type.startsWith('image/')) || busy || result) return;
      e.preventDefault();
      if (step === 'lineup') scanLineup(files);
      else if (step === 'results') scanResults(files);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [step, busy, result, scanLineup, scanResults]);

  // ── Line-up edits ──────────────────────────────────────────────────────────
  const updatePlayer = (teamKey: string, id: string, patch: Partial<LineupPlayer>, byHand = true) => {
    if (byHand) editedRef.current.add(id);
    setLineup(prev => prev.map(t => (t.key !== teamKey ? t : { ...t, players: t.players.map(p => (p.id === id ? { ...p, ...patch } : p)) })));
  };
  const pickLineupTeam = (key: string, teamId: string) => {
    setLineup(prev => prev.map(t => {
      if (t.key !== key) return t;
      t.players.forEach(p => editedRef.current.delete(p.id));
      return matchLineupPlayers({ ...t, teamScore: 0, teamBy: teamId ? 'hand' : '', namesSuggest: undefined }, teamById.get(teamId));
    }));
  };
  /** A new slot number picks the match's team at that slot (names decide when two teams share it). */
  const changeSlot = (key: string, slot: number | null) => {
    const i = lineup.findIndex(t => t.key === key);
    if (i >= 0 && boxesRef.current[i]) boxesRef.current[i] = { ...boxesRef.current[i], slot, slotGuessed: false };
    setLineup(prev => prev.map(t => {
      if (t.key !== key) return t;
      const others = new Set(prev.filter(o => o.key !== key && o.teamId).map(o => o.teamId));
      const box = { players: t.players.map(p => p.raw), altNames: t.players.map(p => p.alts) };
      const found = teamForSlot(slot, box, directory, others);
      const base = { ...t, slot, slotGuessed: false, namesSuggest: undefined };
      if (!found) return base; // no team at that slot: keep the current pick
      t.players.forEach(p => editedRef.current.delete(p.id));
      return matchLineupPlayers({ ...base, teamBy: 'slot' }, found);
    }));
  };
  const pickKnownPlayer = (team: LineupTeam, p: LineupPlayer, uId: string) => {
    const known = teamById.get(team.teamId)?.players.find(k => k.uId === uId);
    updatePlayer(team.key, p.id, known
      ? { name: known.playerName, uid: known.uId, matchedUid: known.uId, similarity: 1 }
      : { name: p.raw, uid: '', matchedUid: '', similarity: 0 });
  };
  const addPlayer = (teamKey: string) => setLineup(prev => prev.map(t => (t.key !== teamKey ? t : {
    ...t, players: [...t.players, { id: makeId(), raw: '', alts: [], name: '', uid: '', matchedUid: '', similarity: 0 }],
  })));
  const removePlayer = (teamKey: string, id: string) =>
    setLineup(prev => prev.map(t => (t.key !== teamKey ? t : { ...t, players: t.players.filter(p => p.id !== id) })));
  const removeTeam = (key: string) => {
    const i = lineup.findIndex(t => t.key === key);
    if (i >= 0) boxesRef.current = boxesRef.current.filter((_, j) => j !== i);
    setLineup(prev => prev.filter(t => t.key !== key));
  };
  const addTeam = () => {
    boxesRef.current = [...boxesRef.current, { slot: null, players: [], column: 0, y: 0 }];
    setLineup(prev => [...prev, { key: makeId(), slot: null, slotGuessed: false, teamId: '', teamScore: 0, teamBy: '', players: [] }]);
  };

  const goToResults = () => {
    // The line-up may have been edited since the results were read: re-pair.
    setGroups(prev => prev.map(g => pairGroupWithTeam(g, lineup.find(t => t.key === g.teamKey))));
    setStep('results');
  };

  // ── Result edits ───────────────────────────────────────────────────────────
  const updateGroup = (key: string, patch: Partial<ResultGroup>) =>
    setGroups(prev => prev.map(g => (g.key === key ? { ...g, ...patch } : g)));
  const pickGroupTeam = (key: string, teamKey: string) =>
    setGroups(prev => prev.map(g => {
      if (g.key === key) return pairGroupWithTeam(g, lineup.find(t => t.key === teamKey));
      // One result per team: a team picked here leaves the block it was on.
      return teamKey && g.teamKey === teamKey ? pairGroupWithTeam(g, undefined) : g;
    }));
  const updateRow = (groupKey: string, id: string, patch: Partial<ResultGroup['rows'][number]>) =>
    setGroups(prev => prev.map(g => (g.key !== groupKey ? g : { ...g, rows: g.rows.map(r => (r.id === id ? { ...r, ...patch } : r)) })));
  const removeGroup = (key: string) => {
    resultRowsRef.current = resultRowsRef.current.filter(r => !groups.find(g => g.key === key)?.rows.some(x => x.id === r.id));
    setGroups(prev => prev.filter(g => g.key !== key));
  };

  // ── Preview + import ───────────────────────────────────────────────────────
  const teamIds = useMemo(() => new Set(directory.map(t => t.teamId)), [directory]);
  const preview = useMemo(() => buildPreview(lineup, groups, teamIds), [lineup, groups, teamIds]);
  const rowsToImport = useMemo(() => importRows(preview.teams, teamById), [preview, teamById]);
  const blocking = preview.teams.reduce((n, t) => n + t.players.filter(p => p.problem && !p.problem.startsWith('not on the result')).length, 0);

  const handleImport = useCallback(async () => {
    if (importing || !rowsToImport.length) return;
    setImporting(true);
    setImportError(null);
    try {
      const { data } = await api.post(`/matchdata/${matchDataId}/import-csv`, { rows: rowsToImport });
      setResult(data);
      onImported(data);
    } catch (err: any) {
      setImportError(err?.response?.data?.error || 'Import failed');
    } finally {
      setImporting(false);
    }
  }, [importing, rowsToImport, matchDataId, onImported]);

  const teamLabel = (teamId: string) => {
    const t = teamById.get(teamId);
    return t ? `${t.teamTag || t.teamName}` : '—';
  };
  const sourceLabel = (s: string) => (s === 'current' ? 'this match' : s === 'roster' ? 'team roster' : '');

  // Counts for step 1's footer.
  const lineupStats = useMemo(() => {
    let matched = 0, check = 0, none = 0, noUid = 0;
    lineup.forEach(t => t.players.forEach(p => {
      if (!p.matchedUid) none++;
      else if (p.similarity >= NAME_MATCH) matched++;
      else check++;
      if (!PLAYER_ID_FORMAT.test(p.uid.trim())) noUid++;
    }));
    return { matched, check, none, noUid, teams: lineup.length, noTeam: lineup.filter(t => !t.teamId).length };
  }, [lineup]);

  const steps: { id: Step; label: string }[] = [
    { id: 'lineup', label: '1 · Players & slots' },
    { id: 'results', label: '2 · Final results' },
    { id: 'preview', label: '3 · Preview' },
  ];

  return (
    <div className="fixed inset-0 z-[200] bg-[#0B0C0E]/92 flex items-center justify-center p-4">
      <div className="w-full max-w-5xl max-h-[94vh] bg-[#131418] border border-[#24262B] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-[#0F1013] border-b border-[#24262B] shrink-0">
          <div className="flex items-center gap-3">
            <span className="font-mono text-[9px] font-bold tracking-[0.2em] text-[#E11D2E] border border-[#E11D2E]/35 bg-[#E11D2E]/[0.06] px-2 py-1">SCAN</span>
            <div className="font-display font-bold text-base text-[#F4F2EE] uppercase">Import result from screenshots</div>
          </div>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 flex items-center justify-center border border-[#24262B] text-[#55565C] hover:border-[#E11D2E]/50 hover:text-[#E11D2E]">
            <FaTimes size={13} />
          </button>
        </div>

        {!result && (
          <div className="flex border-b border-[#24262B] shrink-0">
            {steps.map(s => (
              <div key={s.id} className={`flex-1 px-4 py-2 font-mono text-[10px] tracking-[0.15em] uppercase ${step === s.id ? 'text-[#F4F2EE] border-b-2 border-[#E11D2E]' : 'text-[#55565C]'}`}>
                {s.label}
              </div>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6">
          {result ? (
            <ImportResultView result={result} onClose={onClose} />
          ) : step === 'lineup' ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[9px] tracking-[0.18em] text-[#55565C] uppercase">Match names with the roster of</span>
                <select
                  value={source}
                  onChange={e => setSource(e.target.value)}
                  className="bg-[#0B0C0E] border border-[#24262B] text-[#E11D2E] font-mono text-[10px] font-bold px-3 py-1.5 outline-none focus-visible:border-[#E11D2E]"
                  aria-label="Roster source"
                >
                  <option value="all">ALL MATCHES IN TOURNAMENT</option>
                  {matchOptions.map(m => <option key={m._id} value={m._id}>{m.label}</option>)}
                </select>
                {dirLoading && <span className="font-mono text-[10px] text-[#55565C]">loading roster…</span>}
                {!dirLoading && !dirError && (
                  <span className="font-mono text-[10px] text-[#55565C]">{directory.length} teams · {directory.reduce((s, t) => s + t.players.length, 0)} known players</span>
                )}
              </div>
              {dirError && <p className="text-[13px] text-[#E11D2E] mt-2">{dirError}</p>}

              <DropZone
                id="shot-lineup"
                busy={busy}
                count={lineupShots}
                title="Choose the in-game team list screenshot(s), or paste one (Ctrl+V)"
                hint="the screen with the slot number and “/0 Eliminations” after every name — add a second shot if the list scrolls"
                onFiles={scanLineup}
              />
              {scanError && <p className="text-[13px] text-[#E11D2E] mt-3">{scanError}</p>}

              {lineup.length > 0 && (
                <>
                  <div className="flex flex-wrap gap-2 mt-4">
                    <Stat label="Teams" value={lineupStats.teams} />
                    <Stat label="Names matched" value={lineupStats.matched} />
                    {lineupStats.check > 0 && <Stat label="Check" value={lineupStats.check} accent />}
                    {lineupStats.none > 0 && <Stat label="Not matched" value={lineupStats.none} accent />}
                    {lineupStats.noUid > 0 && <Stat label="Need UID" value={lineupStats.noUid} accent />}
                  </div>
                  <p className="text-[12px] text-[#93959C] mt-3">
                    <span className="text-[#E11D2E]">Red</span> = name not found in the roster: pick the player or type the UID.{' '}
                    <span className="text-[#F59E0B]">Amber</span> = closest match or guessed slot, check it. Names and UIDs can all be edited.
                  </p>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-4">
                    {lineup.map(team => {
                      const dir = teamById.get(team.teamId);
                      const slotOff = team.slot !== null && dir?.slot != null && dir.slot !== team.slot;
                      return (
                        <div key={team.key} className={`bg-[#0F1013] border ${team.teamId ? 'border-[#24262B]' : RED}`}>
                          <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-[#24262B]">
                            <span className="font-mono text-[9px] tracking-wider text-[#55565C] uppercase">Slot</span>
                            <input
                              value={team.slot ?? ''}
                              onChange={e => { const v = e.target.value.replace(/\D/g, ''); changeSlot(team.key, v ? Number(v) : null); }}
                              className={`${inputCls} w-12 text-center ${team.slot === null ? RED : team.slotGuessed ? AMBER : ''}`}
                              aria-label="Slot number"
                              title={team.slotGuessed ? 'Not read — guessed from the boxes around it' : undefined}
                            />
                            <select
                              value={team.teamId}
                              onChange={e => pickLineupTeam(team.key, e.target.value)}
                              className={`${inputCls} flex-1 ${team.teamId ? '' : RED}`}
                              aria-label="Team"
                            >
                              <option value="">— pick team —</option>
                              {directory.map(t => (
                                <option key={t.teamId} value={t.teamId}>S{t.slot ?? '-'} · {t.teamTag || t.teamName} — {t.teamName}</option>
                              ))}
                            </select>
                            <button type="button" onClick={() => removeTeam(team.key)} className="font-mono text-[9px] px-2 py-1 border border-[#24262B] text-[#55565C] hover:border-[#E11D2E]/50 hover:text-[#E11D2E]">REMOVE</button>
                          </div>
                          <div className="px-3 pt-1.5 font-mono text-[9px] flex flex-wrap gap-x-2">
                            {team.teamBy === 'slot' && <span className="text-[#55565C]">team from slot {team.slot}</span>}
                            {team.teamBy === 'names' && <span className="text-[#55565C]">team from player names{team.slot !== null ? ` — no team at slot ${team.slot}` : ''}</span>}
                            {team.teamBy === 'hand' && <span className="text-[#55565C]">team picked by hand</span>}
                            {!team.teamId && <span className="text-[#E11D2E]">{team.slot !== null ? `no team at slot ${team.slot} and the names match none — pick the team` : 'pick the team'}</span>}
                            {team.slotGuessed && <span className="text-[#F59E0B]">slot number not read — guessed, check it</span>}
                            {slotOff && <span className="text-[#F59E0B]">this team is slot {dir!.slot} in the match</span>}
                            {team.namesSuggest && teamById.get(team.namesSuggest) && (
                              <span className="text-[#F59E0B]">
                                names look like {teamById.get(team.namesSuggest)!.teamName} —{' '}
                                <button type="button" className="underline hover:text-[#F4F2EE]" onClick={() => pickLineupTeam(team.key, team.namesSuggest!)}>use it</button>
                              </span>
                            )}
                          </div>
                          <div className="flex flex-col">
                            {team.players.map(p => {
                              const tone = matchTone(p.similarity, !!p.matchedUid);
                              const uidBad = !PLAYER_ID_FORMAT.test(p.uid.trim());
                              return (
                                <div key={p.id} className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.9fr)_18px] gap-1.5 items-center px-3 py-1.5 border-b border-[#24262B]/60 last:border-b-0">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1 font-mono text-[9px] min-w-0">
                                      <span className={`${tone.color} shrink-0`}>●</span>
                                      <span className="text-[#55565C] truncate" title={p.raw}>read: {p.raw || '—'}</span>
                                    </div>
                                    <input
                                      value={p.name}
                                      onChange={e => updatePlayer(team.key, p.id, { name: e.target.value })}
                                      className={`${inputCls} w-full mt-0.5 ${tone.cls}`}
                                      aria-label="Player name"
                                    />
                                  </div>
                                  <select
                                    value={p.matchedUid && dir?.players.some(k => k.uId === p.matchedUid) ? p.matchedUid : ''}
                                    onChange={e => pickKnownPlayer(team, p, e.target.value)}
                                    className={`${inputCls} w-full`}
                                    disabled={!dir}
                                    aria-label="Roster player"
                                  >
                                    <option value="">— {tone.label} —</option>
                                    {(dir?.players || []).map(k => (
                                      <option key={k.uId} value={k.uId}>
                                        {k.playerName}{k.source === 'match' && k.matchNo != null ? ` · M${k.matchNo}` : sourceLabel(k.source) ? ` · ${sourceLabel(k.source)}` : ''}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    value={p.uid}
                                    onChange={e => updatePlayer(team.key, p.id, { uid: e.target.value.replace(/\s/g, '') })}
                                    placeholder="UID"
                                    className={`${inputCls} w-full ${uidBad ? RED : ''}`}
                                    aria-label="Player UID"
                                  />
                                  <button type="button" onClick={() => removePlayer(team.key, p.id)} aria-label="Remove player" className="text-[#55565C] hover:text-[#E11D2E]"><FaTimes size={10} /></button>
                                </div>
                              );
                            })}
                            <button type="button" onClick={() => addPlayer(team.key)} className="flex items-center gap-1.5 px-3 py-1.5 font-mono text-[9px] text-[#55565C] hover:text-[#E11D2E]">
                              <FaPlus size={8} /> ADD PLAYER
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <button type="button" onClick={addTeam} className="flex items-center gap-1.5 mt-3 font-mono text-[10px] text-[#55565C] hover:text-[#E11D2E]">
                    <FaPlus size={9} /> ADD A TEAM THE SCREENSHOT MISSED
                  </button>
                </>
              )}

              <div className="flex gap-2 mt-6">
                <Btn onClick={onClose}>CANCEL</Btn>
                <Btn primary className="flex-1" onClick={goToResults} disabled={!lineup.length || !!busy}>
                  NEXT: FINAL RESULT SCREENSHOT <FaArrowRight size={10} />
                </Btn>
              </div>
            </>
          ) : step === 'results' ? (
            <>
              <DropZone
                id="shot-results"
                busy={busy}
                count={resultShots}
                title="Choose the final result screenshot(s), or paste one (Ctrl+V)"
                hint="the result screen: rank · player name · N eliminations — add every screenshot needed to show all teams"
                onFiles={scanResults}
              />
              {scanError && <p className="text-[13px] text-[#E11D2E] mt-3">{scanError}</p>}

              {groups.length > 0 && (
                <>
                  <div className="flex flex-wrap gap-2 mt-4">
                    <Stat label="Teams read" value={groups.length} />
                    <Stat label="Matched" value={groups.filter(g => g.teamKey).length} />
                    {groups.some(g => !g.teamKey) && <Stat label="Not matched" value={groups.filter(g => !g.teamKey).length} accent />}
                    <Stat label="Line-up teams" value={lineup.length} />
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-4">
                    {groups.map(g => {
                      const team = lineup.find(t => t.key === g.teamKey);
                      return (
                        <div key={g.key} className={`bg-[#0F1013] border ${team ? 'border-[#24262B]' : RED}`}>
                          <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-[#24262B]">
                            <span className="font-mono text-[9px] tracking-wider text-[#55565C] uppercase">Rank</span>
                            <input
                              value={g.rank}
                              onChange={e => updateGroup(g.key, { rank: e.target.value.replace(/\D/g, '') })}
                              className={`${inputCls} w-12 text-center ${g.rank ? '' : RED}`}
                              aria-label="Rank"
                            />
                            <select
                              value={g.teamKey}
                              onChange={e => pickGroupTeam(g.key, e.target.value)}
                              className={`${inputCls} flex-1 ${team ? '' : RED}`}
                              aria-label="Team"
                            >
                              <option value="">— pick team —</option>
                              {lineup.map(t => (
                                <option key={t.key} value={t.key}>S{t.slot ?? '-'} · {teamLabel(t.teamId)} — {t.players.map(p => p.name).filter(Boolean).slice(0, 2).join(', ')}</option>
                              ))}
                            </select>
                            <button type="button" onClick={() => removeGroup(g.key)} className="font-mono text-[9px] px-2 py-1 border border-[#24262B] text-[#55565C] hover:border-[#E11D2E]/50 hover:text-[#E11D2E]">REMOVE</button>
                          </div>
                          {g.rows.map(r => {
                            const tone = matchTone(r.similarity, !!r.playerId);
                            return (
                              <div key={r.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_52px] gap-1.5 items-center px-3 py-1.5 border-b border-[#24262B]/60 last:border-b-0">
                                <div className="flex items-center gap-1 font-mono text-[10px] min-w-0">
                                  <span className={`${tone.color} shrink-0`}>●</span>
                                  <span className="text-[#93959C] truncate" title={r.raw}>{r.raw}</span>
                                </div>
                                <select
                                  value={r.playerId}
                                  onChange={e => updateRow(g.key, r.id, { playerId: e.target.value, similarity: e.target.value ? 1 : 0 })}
                                  className={`${inputCls} w-full ${tone.cls}`}
                                  disabled={!team}
                                  aria-label="Player"
                                >
                                  <option value="">— {tone.label} —</option>
                                  {(team?.players || []).map(p => <option key={p.id} value={p.id}>{p.name || p.raw}</option>)}
                                </select>
                                <input
                                  value={r.kills}
                                  onChange={e => updateRow(g.key, r.id, { kills: e.target.value.replace(/\D/g, '') })}
                                  className={`${inputCls} w-full text-center`}
                                  aria-label="Kills"
                                  title="Kills"
                                />
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              <div className="flex gap-2 mt-6">
                <Btn onClick={() => setStep('lineup')}><FaArrowLeft size={10} /> BACK</Btn>
                <Btn primary className="flex-1" onClick={() => setStep('preview')} disabled={!groups.length || !!busy}>
                  NEXT: PREVIEW <FaArrowRight size={10} />
                </Btn>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <Stat label="Teams" value={preview.teams.length} />
                <Stat label="Players to import" value={rowsToImport.length} />
                {blocking > 0 && <Stat label="Need a fix" value={blocking} accent />}
                {preview.teams.some(t => t.rank === null) && <Stat label="No result · held back" value={preview.teams.filter(t => t.rank === null).length} accent />}
              </div>

              <div className="mt-4 border border-[#24262B] overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-[#0F1013] font-mono text-[9px] tracking-[0.15em] text-[#55565C] uppercase">
                    <tr>
                      <th className="px-3 py-2 w-12">Rank</th>
                      <th className="px-3 py-2 w-12">Slot</th>
                      <th className="px-3 py-2">Team</th>
                      <th className="px-3 py-2">Players · kills</th>
                      <th className="px-3 py-2 w-14 text-right">Kills</th>
                      <th className="px-3 py-2 w-14 text-right">Place</th>
                      <th className="px-3 py-2 w-14 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.teams.map(t => (
                      <tr key={t.key} className={`border-t border-[#24262B] align-top ${t.problems.length ? 'bg-[#E11D2E]/[0.05]' : ''}`}>
                        <td className="px-3 py-2 font-display font-bold text-[#F4F2EE]">{t.rank ?? '—'}</td>
                        <td className="px-3 py-2 font-mono text-[11px] text-[#93959C]">{t.slot ?? '—'}</td>
                        <td className="px-3 py-2">
                          <div className="text-[13px] font-semibold text-[#F4F2EE]">{teamById.get(t.teamId)?.teamName || '— no team —'}</div>
                          {t.problems.map(p => <div key={p} className="font-mono text-[9px] text-[#E11D2E] mt-0.5">{p}</div>)}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex flex-col gap-0.5">
                            {t.players.map(p => (
                              <div key={p.id} className="flex items-baseline gap-2 font-mono text-[11px]">
                                <span className={p.problem ? 'text-[#E11D2E]' : 'text-[#F4F2EE]'}>{p.name || '—'}</span>
                                <span className="text-[#55565C]">{p.uid || 'no UID'}</span>
                                <span className="text-[#F4F2EE] ml-auto tabular-nums">{p.kills}</span>
                                {p.problem && <span className="text-[9px] text-[#E11D2E]">{p.problem}</span>}
                              </div>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[12px] text-[#F4F2EE] tabular-nums">{t.kills}</td>
                        <td className="px-3 py-2 text-right font-mono text-[12px] text-[#F4F2EE] tabular-nums">{t.placePts}</td>
                        <td className="px-3 py-2 text-right font-mono text-[13px] font-bold text-[#F4F2EE] tabular-nums">{t.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="font-mono text-[10px] text-[#55565C] mt-2">
                Place points: {[1, 2, 3, 4, 5, 6, 7, 8].map(r => `#${r} ${placePoints(r)}`).join(' · ')} · then 0 — the server scores the rank the same way.
              </p>

              {preview.unplaced.length > 0 && (
                <div className="flex items-start gap-2 mt-4 px-3 py-2 bg-[#F59E0B]/10 border border-[#F59E0B]/30">
                  <FaExclamationTriangle className="text-[#F59E0B] shrink-0 mt-0.5" size={11} />
                  <span className="text-[12px] text-[#F4F2EE]">
                    {preview.unplaced.length} result block{preview.unplaced.length === 1 ? '' : 's'} (rank {preview.unplaced.map(g => g.rank || '?').join(', ')}) matched no line-up team and won't be imported — go back and pick their team.
                  </span>
                </div>
              )}
              {blocking > 0 && (
                <div className="flex items-start gap-2 mt-3 px-3 py-2 bg-[#E11D2E]/10 border border-[#E11D2E]/30">
                  <FaExclamationTriangle className="text-[#E11D2E] shrink-0 mt-0.5" size={11} />
                  <span className="text-[12px] text-[#F4F2EE]">Players marked in red are left out of the import until they're fixed (step 1 for names/UIDs, step 2 for kills).</span>
                </div>
              )}
              {importError && <p className="text-[13px] text-[#E11D2E] mt-4">{importError}</p>}

              <div className="flex gap-2 mt-6">
                <Btn onClick={() => setStep('results')}><FaArrowLeft size={10} /> BACK</Btn>
                <Btn primary className="flex-1" onClick={handleImport} disabled={!rowsToImport.length || importing}>
                  {importing ? 'IMPORTING…' : `IMPORT ${rowsToImport.length} PLAYER${rowsToImport.length === 1 ? '' : 'S'}`}
                </Btn>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default MatchDataScreenshotImportModal;
