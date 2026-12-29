// "Scan in-game list" — screenshots of PUBG Mobile's in-game team list
// (slot number + player names per box) → teams with their slot numbers,
// added to the group being built (same path as "Paste slot list").
//
// Everything heavy runs on this device: Tesseract OCR (screenshotScan/ocr.ts,
// assets served from /tesseract, no network). The server gets ONE small
// request per scan: the player names per box (POST /teams/match-roster, a few
// KB) and answers with the best-matching teams.
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaCamera, FaCheck, FaSpinner, FaTimes } from 'react-icons/fa';
import api from '../login/api.tsx';
import type { SlotBox } from './screenshotScan/slotList';

interface Team { _id: string; teamFullName: string; teamTag: string; logo?: string; teamFlag?: string; }
interface Candidate extends Team { score: number; matched: number; total: number; }

interface Row {
  key: number;
  /** In-game slot number (editable). */
  slot: number | null;
  players: string[];
  candidates: Candidate[];
  teamId: string | null;
  include: boolean;
}

/** Score at which the top match is ticked by itself. */
const AUTO_PICK = 0.75;

export const SlotListScanModal: React.FC<{
  onClose: () => void;
  onApply: (marked: { team: Team; slot: number | null }[]) => void;
  groupLabel?: string;
}> = ({ onClose, onApply, groupLabel }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  // Group slot = in-game slot − offset (an event whose lobby numbering does
  // not start where the group's does). 0 = use the in-game number as is.
  const [offset, setOffset] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback((list: FileList | File[] | null | undefined) => {
    const pics = Array.from(list || []).filter((f) => f.type.startsWith('image/'));
    if (pics.length) setFiles((prev) => [...prev, ...pics].slice(0, 8));
  }, []);

  const scan = useCallback(async () => {
    if (!files.length) return;
    setError(null);
    try {
      const { recognizeSlotList } = await import('./screenshotScan/ocr');
      const { orderAndInferSlots, mergeSlotBoxes } = await import('./screenshotScan/slotList');
      const lists: SlotBox[][] = [];
      for (let i = 0; i < files.length; i++) {
        setBusy(`Reading screenshot ${i + 1} of ${files.length}…`);
        lists.push(orderAndInferSlots(await recognizeSlotList(files[i])));
      }
      const boxes = mergeSlotBoxes(lists).filter((b) => b.players.length);
      if (!boxes.length) {
        setError('No team boxes found. Use a screenshot of the in-game team list (the screen with "/0 Eliminations" under each name).');
        setBusy(null);
        return;
      }
      setBusy('Finding the teams…');
      const { data } = await api.post('/teams/match-roster', {
        boxes: boxes.map((b, i) => ({ key: i, players: b.players })),
      });
      const byKey = new Map<number, Candidate[]>((data?.boxes || []).map((r: any) => [r.key, r.candidates || []]));
      const used = new Set<string>();
      setRows(boxes.map((b, i) => {
        const candidates = byKey.get(i) || [];
        const top = candidates[0];
        const pick = top && top.score >= AUTO_PICK && !used.has(top._id) ? top._id : null;
        if (pick) used.add(pick);
        return { key: i, slot: b.slot, players: b.players, candidates, teamId: pick, include: !!pick };
      }));
    } catch (e: any) {
      setError(e?.response?.data?.error || e?.message || 'Scan failed');
    } finally {
      setBusy(null);
    }
  }, [files]);

  const update = (key: number, patch: Partial<Row>) =>
    setRows((prev) => prev && prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const ready = useMemo(() => (rows || []).filter((r) => r.include && r.teamId), [rows]);
  const problems = useMemo(() => {
    const out: string[] = [];
    const seenTeam = new Map<string, number>();
    const seenSlot = new Map<number, number>();
    for (const r of ready) {
      seenTeam.set(r.teamId!, (seenTeam.get(r.teamId!) || 0) + 1);
      if (r.slot != null) seenSlot.set(r.slot - offset, (seenSlot.get(r.slot - offset) || 0) + 1);
      if (r.slot != null && r.slot - offset < 1) out.push(`Slot ${r.slot} − offset ${offset} is below 1.`);
    }
    seenTeam.forEach((n, id) => {
      if (n > 1) {
        const t = rows!.flatMap((r) => r.candidates).find((c) => c._id === id);
        out.push(`${t?.teamFullName || 'A team'} is picked ${n} times.`);
      }
    });
    seenSlot.forEach((n, s) => { if (n > 1) out.push(`Slot ${s} is used ${n} times.`); });
    return out;
  }, [ready, rows, offset]);

  const apply = () => {
    if (problems.length) return;
    onApply(ready.map((r) => {
      const c = r.candidates.find((x) => x._id === r.teamId)!;
      const { score, matched, total, ...team } = c;
      return { team, slot: r.slot == null ? null : r.slot - offset };
    }));
    onClose();
  };

  return createPortal(
    <div className="gx-modal-overlay" onClick={busy ? undefined : onClose}>
      <div className="gx-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 860 }}>
        <div className="gx-modal-hdr">
          <span className="gx-disp" style={{ color: 'var(--gx-text)', fontSize: 15, fontWeight: 800, textTransform: 'uppercase' }}>
            Scan in-game team list{groupLabel ? ` — ${groupLabel}` : ''}
          </span>
          <button className="gx-close-btn" onClick={onClose} aria-label="Close" disabled={!!busy}><FaTimes size={13} /></button>
        </div>
        <div className="gx-modal-body">
          {!rows ? (
            <>
              <p style={{ color: 'var(--gx-text-dim)', fontSize: 12, marginTop: 0 }}>
                Take screenshots of the in-game team list (slot numbers with player names). Scroll and add more
                screenshots to cover every slot — teams seen twice are merged. Reading happens on this device.
              </p>
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
                onPaste={(e) => addFiles(Array.from(e.clipboardData.items).map((i) => i.getAsFile()).filter(Boolean) as File[])}
                tabIndex={0}
                style={{ border: '1px dashed var(--gx-border, #444)', borderRadius: 8, padding: 16, textAlign: 'center' }}
              >
                <button className="gx-btn-ghost" onClick={() => inputRef.current?.click()} disabled={!!busy}>
                  <FaCamera size={12} style={{ marginRight: 6 }} />Choose screenshots
                </button>
                <div style={{ color: 'var(--gx-text-dim)', fontSize: 11, marginTop: 6 }}>or drop / paste them here (up to 8)</div>
                <input ref={inputRef} type="file" accept="image/*" multiple style={{ display: 'none' }}
                  onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
                {files.length > 0 && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 10 }}>
                    {files.map((f, i) => (
                      <span key={i} className="gx-mono" style={{ fontSize: 11, padding: '2px 8px', border: '1px solid var(--gx-border, #444)', borderRadius: 10 }}>
                        {f.name}{' '}
                        <button type="button" aria-label={`Remove ${f.name}`} disabled={!!busy}
                          style={{ background: 'none', border: 0, color: 'inherit', cursor: 'pointer' }}
                          onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}>×</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {error && <p style={{ color: 'var(--gx-red)', fontSize: 12 }}>{error}</p>}
              <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
                <button className="gx-btn-ghost" onClick={onClose} disabled={!!busy}>Cancel</button>
                <button className="gx-btn-primary" onClick={scan} disabled={!files.length || !!busy}>
                  {busy ? <><FaSpinner size={11} className="gx-spin" /> {busy}</> : `Scan ${files.length || ''} screenshot${files.length === 1 ? '' : 's'}`}
                </button>
              </div>
              {busy && <p style={{ color: 'var(--gx-text-dim)', fontSize: 11 }}>The first scan loads the reader (a few seconds); later scans are quicker.</p>}
            </>
          ) : (
            <>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', fontSize: 12, color: 'var(--gx-text-dim)' }}>
                <span>{rows.length} box{rows.length === 1 ? '' : 'es'} read · {ready.length} ready to add</span>
                <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  Group slot = in-game slot −
                  <input type="number" min={0} max={99} value={offset} className="gx-search" style={{ width: 60, padding: '2px 6px' }}
                    onChange={(e) => setOffset(Math.max(0, Math.min(99, parseInt(e.target.value, 10) || 0)))} />
                </label>
              </div>
              <div style={{ maxHeight: '55vh', overflow: 'auto', marginTop: 10 }}>
                {rows.map((r) => {
                  const picked = r.candidates.find((c) => c._id === r.teamId);
                  return (
                    <div key={r.key} className="gx-bulk-row" style={{ display: 'grid', gridTemplateColumns: '28px 70px 1fr 1.2fr', gap: 10, alignItems: 'start', opacity: r.include ? 1 : 0.55 }}>
                      <input type="checkbox" checked={r.include} disabled={!r.teamId} aria-label="Add this team"
                        onChange={(e) => update(r.key, { include: e.target.checked })} style={{ marginTop: 6 }} />
                      <input type="number" min={1} max={99} value={r.slot ?? ''} placeholder="?" aria-label="In-game slot"
                        className="gx-search gx-mono" style={{ width: 62, padding: '4px 6px', borderColor: r.slot == null ? 'var(--gx-red)' : undefined }}
                        onChange={(e) => update(r.key, { slot: e.target.value === '' ? null : Math.max(1, Math.min(99, parseInt(e.target.value, 10) || 1)) })} />
                      <div className="gx-mono" style={{ fontSize: 11, color: 'var(--gx-text-dim)', lineHeight: 1.5, wordBreak: 'break-word' }}>
                        {r.players.join(' · ')}
                      </div>
                      <div>
                        {r.candidates.length ? (
                          <select className="gx-search" value={r.teamId || ''} style={{ width: '100%' }}
                            onChange={(e) => update(r.key, { teamId: e.target.value || null, include: !!e.target.value })}>
                            <option value="">— not this team —</option>
                            {r.candidates.map((c) => (
                              <option key={c._id} value={c._id}>
                                {c.teamFullName} [{c.teamTag}] · {Math.round(c.score * 100)}% ({c.matched}/{c.total} players)
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div className="gx-bulk-nomatch"><FaTimes size={10} /> No team in your database has these players</div>
                        )}
                        {picked && picked.score < AUTO_PICK && (
                          <div style={{ fontSize: 11, color: 'var(--gx-red)', marginTop: 3 }}>Weak match — check it.</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {problems.length > 0 && (
                <div style={{ color: 'var(--gx-red)', fontSize: 12, marginTop: 8 }}>{problems.map((p, i) => <div key={i}>{p}</div>)}</div>
              )}
              {ready.some((r) => r.slot == null) && (
                <p style={{ color: 'var(--gx-text-dim)', fontSize: 11, marginTop: 6 }}>Rows with no slot number get the next free slot.</p>
              )}
              <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
                <button className="gx-btn-ghost" onClick={() => { setRows(null); setError(null); }}>Back</button>
                <button className="gx-btn-primary" disabled={!ready.length || problems.length > 0} onClick={apply}>
                  <FaCheck size={11} style={{ marginRight: 6 }} />Add {ready.length} team{ready.length === 1 ? '' : 's'} with their slots
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default SlotListScanModal;
