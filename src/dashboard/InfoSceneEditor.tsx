// DisplayHud → Observer → Info → "Scene": one editor for everything the Info
// link shows.
//   - Sequence: the overlays the link plays (one = a single overlay, two or
//     more = a rotation, every N seconds, optionally shuffled).
//   - Canvas: the link's 1920×1080 stage. The tournament's overlay
//     background (picture or muted looping video, set in the tournament form:
//     OverlayBackgroundPicker.tsx) fills it; the selected overlay is shown LIVE
//     (an iframe of its own overlay link) and is dragged / corner-scaled into
//     place. Each item of the sequence keeps its own placement.
// Saving sends the scene, then the pick / rotation (DisplayHud.saveScene):
// two small JSON posts.
// Only the one preview iframe loads overlay data, and only while this is open.
// "Preview match" picks which match of the round that iframe shows, so an
// overlay can be placed with real numbers in it. It is a fixed-match preview
// link only: the live match and what the Auto-result link shows stay as they are.

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_INFO_LAYOUT, INFO_STAGE_H, INFO_STAGE_W, MIN_CROP_KEEP, cleanCrop, layoutBox, layoutCrop, layoutSy, type InfoCrop,
  type InfoBackground, type InfoLayout, type InfoScene,
} from './overlayInfo.ts';
import SceneBackground from './SceneBackground.tsx';

export interface InfoOptionGroup { label: string; options: { value: string; label: string }[] }
export interface ScenePick { pick: string; theme: string | null; layout?: InfoLayout | null }
export interface SceneDraft { picks: ScenePick[]; shuffle: boolean; intervalSec: number }

const ROTATION_MIN_SEC = 10;
const MAX_ITEMS = 20;
const OVERLAY_W = 1920;
const OVERLAY_H = 1080;
const MIN_W = 160; // stage px, smallest an overlay can be scaled to

const fmtSecs = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m${s % 60 ? ` ${s % 60}s` : ''}` : `${s}s`);
const errText = (e: unknown) =>
  (e as any)?.response?.data?.message || (e as any)?.response?.data?.error?.message || (e as Error)?.message || 'Something went wrong';

const CSS = `
.ise-card { background: #131418; border: 1px solid #24262B; width: min(1500px, 97vw); max-height: 94vh; display: flex; flex-direction: column; }
.ise-body { display: grid; grid-template-columns: 290px minmax(0, 1fr) 260px; gap: 14px; padding: 0 18px 14px; min-height: 0; overflow: auto; }
.ise-col { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.ise-h { font-family: 'JetBrains Mono', monospace; font-size: 10px; font-weight: 700; letter-spacing: .08em; color: #93959C; text-transform: uppercase; }
.ise-stage-wrap { position: relative; width: 100%; aspect-ratio: 16 / 9; overflow: hidden; border: 1px solid #24262B;
  background-color: #1a1b20; background-image: linear-gradient(45deg,#22242a 25%,transparent 25%),linear-gradient(-45deg,#22242a 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#22242a 75%),linear-gradient(-45deg,transparent 75%,#22242a 75%);
  background-size: 24px 24px; background-position: 0 0,0 12px,12px -12px,-12px 0; user-select: none; touch-action: none; }
.ise-box { position: absolute; outline: 2px solid #E11D2E; cursor: move; }
.ise-ghost { position: absolute; outline: 1px dashed rgba(244,242,238,.35); pointer-events: none; color: rgba(244,242,238,.5); font: 600 10px system-ui; padding: 2px 4px; }
.ise-h-dot { position: absolute; width: 12px; height: 12px; background: #E11D2E; border: 2px solid #fff; }
.ise-row { display: flex; align-items: center; gap: 6px; padding: 6px 8px; background: #0B0C0E; border: 1px solid #24262B; font-size: 12px; color: #F4F2EE; cursor: pointer; }
.ise-row.on { border-color: #E11D2E; background: rgba(225,29,46,.08); }
.ise-row.drag-over { border-top: 2px solid #4ADE80; }
.ise-row button { background: none; border: 1px solid #24262B; color: #93959C; width: 22px; height: 22px; cursor: pointer; font-size: 11px; line-height: 1; flex: none; }
.ise-row button:hover:not(:disabled) { border-color: #E11D2E; color: #F4F2EE; }
.ise-row button:disabled { opacity: .35; cursor: default; }
.ise-num { width: 74px; background: #0B0C0E; border: 1px solid #24262B; color: #F4F2EE; padding: 4px 6px; font: 12px 'JetBrains Mono', monospace; }
.ise-btn { background: #0B0C0E; border: 1px solid #24262B; color: #F4F2EE; padding: 6px 10px; font-size: 11px; font-weight: 600; cursor: pointer; }
.ise-btn:hover:not(:disabled) { border-color: #E11D2E; }
.ise-btn:disabled { opacity: .4; cursor: default; }
.ise-btn.on { border-color: #4ADE80; color: #4ADE80; }
.ise-assets { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; max-height: 220px; overflow: auto; }
.ise-assets button { position: relative; padding: 0; border: 1px solid #24262B; background: #0B0C0E; cursor: pointer; aspect-ratio: 16/9; overflow: hidden; }
.ise-assets button.on { border-color: #E11D2E; }
.ise-assets img { width: 100%; height: 100%; object-fit: cover; display: block; }
.ise-note { font-size: 11px; color: #93959C; line-height: 1.45; }
.ise-err { font-size: 12px; color: #F4636F; }
`;

const InfoSceneEditor = memo(({
  groups, themes, initial, initialScene, background, active, saving, error, tournamentId, tournamentName, previewUrl, controllerUrl, onSave, onStop, onClose,
  previewMatches = [], liveMatchId = null, roundKey = '', loopStored = false,
}: {
  /** The round's matches, for the canvas preview only. */
  previewMatches?: { id: string; label: string }[];
  /** The live match (what "Live match" previews). */
  liveMatchId?: string | null;
  /** Remembers the preview match per round in this browser. */
  roundKey?: string;
  /** A saved loop exists but is not playing now. */
  loopStored?: boolean;
  /** What the link shows behind the overlays: the tournament's background (set in the tournament form). */
  background: InfoBackground | null;
  groups: InfoOptionGroup[];
  themes: string[];
  initial: SceneDraft;
  initialScene: InfoScene;
  /** A rotation is playing on the link now. */
  active: boolean;
  saving: boolean;
  error: string | null;
  /** The tournament the background belongs to (for the note). */
  tournamentId: string;
  /** Its name: the link shows THIS tournament's background. */
  tournamentName?: string;
  /** The live overlay link of one pick, for the preview iframe (null = none available). */
  previewUrl: (pick: string, theme: string | null, matchId?: string | null) => string | null;
  /** The Info link with the result controller under it (browser tab only, never OBS). */
  controllerUrl?: string | null;
  onSave: (draft: SceneDraft, scene: InfoScene) => void;
  onStop: () => void;
  onClose: () => void;
}) => {
  const labels = useMemo(() => {
    const m = new Map<string, string>();
    groups.forEach(g => g.options.forEach(o => m.set(o.value, `${g.label} · ${o.label}`)));
    return m;
  }, [groups]);

  const [picks, setPicks] = useState<ScenePick[]>(() => initial.picks.filter(p => labels.has(p.pick)));
  const [sel, setSel] = useState(0);
  const [shuffle, setShuffle] = useState(initial.shuffle);
  const [mins, setMins] = useState(Math.floor(initial.intervalSec / 60));
  const [secs, setSecs] = useState(initial.intervalSec % 60);
  const intervalSec = Math.max(0, mins) * 60 + Math.max(0, secs);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const rotation = picks.length >= 2;
  const validInterval = intervalSec >= ROTATION_MIN_SEC && intervalSec <= 3600;
  const valid = !rotation || validInterval;
  const cur = picks[sel] || null;
  const layout: InfoLayout = cur?.layout || DEFAULT_INFO_LAYOUT;

  useEffect(() => { if (sel >= picks.length) setSel(Math.max(0, picks.length - 1)); }, [picks.length, sel]);

  const setLayout = useCallback((l: InfoLayout) => {
    const sc = (v: number) => Math.round(Math.min(4, Math.max(0.1, v)) * 10000) / 10000;
    const s = sc(l.s);
    const ys = sc(l.sy ?? l.s);
    const clean: InfoLayout = {
      x: Math.round(Math.min(5120, Math.max(-2560, l.x))),
      y: Math.round(Math.min(2880, Math.max(-1440, l.y))),
      s,
      ...(ys !== s ? { sy: ys } : {}),
    };
    const crop = cleanCrop(l.crop);
    if (crop) clean.crop = crop;
    setPicks(prev => prev.map((p, i) => (i === sel ? { ...p, layout: clean } : p)));
  }, [sel]);
  // Off: X, Y, W and H are each set on their own. On: W and H keep 16:9.
  const [lockRatio, setLockRatio] = useState(false);
  const sy = layoutSy(layout);
  const crop = layoutCrop(layout);
  // The part of the overlay left after the crop, in its own px.
  const keptW = OVERLAY_W - crop.l - crop.r;
  const keptH = OVERLAY_H - crop.t - crop.b;
  const shown = layoutBox(layout);

  // Size % (both sides together), keeping the box centred where it is.
  const resizeTo = (scale: number) => {
    const f = Math.max(0.1, scale) / layout.s;
    const s = layout.s * f;
    const nsy = sy * f;
    const cx = layout.x + (keptW * layout.s) / 2;
    const cy = layout.y + (keptH * sy) / 2;
    setLayout({ ...layout, s, sy: nsy, x: cx - (keptW * s) / 2, y: cy - (keptH * nsy) / 2 });
  };
  // W or H typed (the box on screen, after the crop): the top-left corner stays where it is.
  const setWidth = (w: number) => {
    const s = Math.max(0.1, w / keptW);
    setLayout({ ...layout, s, sy: lockRatio ? s : sy });
  };
  const setHeight = (h: number) => {
    const nsy = Math.max(0.1, h / keptH);
    setLayout({ ...layout, s: lockRatio ? nsy : layout.s, sy: nsy });
  };
  // One crop side typed, in the overlay's own px; x/y move so the rest stays put on screen.
  const setCropSide = (side: keyof InfoCrop, v: number) => {
    const next = cleanCrop({ ...crop, [side]: v }) || { l: 0, t: 0, r: 0, b: 0 };
    setLayout({
      ...layout,
      crop: next,
      x: layout.x + (next.l - crop.l) * layout.s,
      y: layout.y + (next.t - crop.t) * sy,
    });
  };

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= picks.length) return;
    setPicks(prev => {
      const next = prev.slice();
      const [it] = next.splice(from, 1);
      next.splice(to, 0, it);
      return next;
    });
    setSel(to);
  };

  // ── Canvas scale ──
  const wrapRef = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.3);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setK(el.clientWidth / INFO_STAGE_W));
    ro.observe(el);
    setK(el.clientWidth / INFO_STAGE_W);
    return () => ro.disconnect();
  }, []);

  // ── Drag / corner or edge resize (the opposite side stays put; 16:9 kept with the lock or Shift) ──
  // Alt on a handle crops instead, like an OBS source: that side is cut off.
  const gesture = useRef<{ mode: 'move' | 'scale'; cx: number; cy: number; px: number; py: number; start: InfoLayout } | null>(null);
  const onPointerDown = (e: React.PointerEvent, mode: 'move' | 'scale', cx = 1, cy = 1) => {
    if (!cur) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    gesture.current = { mode, cx, cy, px: e.clientX, py: e.clientY, start: layout };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g || k <= 0) return;
    const dx = (e.clientX - g.px) / k;
    const dy = (e.clientY - g.py) / k;
    if (g.mode === 'move') {
      let x = g.start.x + dx;
      let y = g.start.y + dy;
      // Snap to the stage edges and centre within 12 stage px (hold Alt to place freely).
      if (!e.altKey) {
        const { w, h } = layoutBox(g.start);
        const snap = (v: number, targets: number[]) => targets.find(t => Math.abs(v - t) < 12) ?? v;
        x = snap(x, [0, INFO_STAGE_W - w, (INFO_STAGE_W - w) / 2]);
        y = snap(y, [0, INFO_STAGE_H - h, (INFO_STAGE_H - h) / 2]);
      }
      setLayout({ ...g.start, x, y });
      return;
    }
    const gsy = layoutSy(g.start);
    if (e.altKey) {
      // Crop: dragging a side inwards cuts that much of the overlay off
      // (outwards gives it back); the other sides stay where they are.
      const c0 = layoutCrop(g.start);
      const c = { ...c0 };
      if (g.cx < 0) c.l = c0.l + dx / g.start.s;
      if (g.cx > 0) c.r = c0.r - dx / g.start.s;
      if (g.cy < 0) c.t = c0.t + dy / gsy;
      if (g.cy > 0) c.b = c0.b - dy / gsy;
      const next = cleanCrop(c) || { l: 0, t: 0, r: 0, b: 0 };
      setLayout({
        ...g.start,
        crop: next,
        x: g.start.x + (next.l - c0.l) * g.start.s,
        y: g.start.y + (next.t - c0.t) * gsy,
      });
      return;
    }
    const { w: startW, h: startH } = layoutBox(g.start);
    let newW: number;
    let newH: number;
    if ((lockRatio || e.shiftKey) && g.cx !== 0 && g.cy !== 0) {
      const d = (g.cx * dx + g.cy * dy * (startW / startH)) / 2;
      newW = Math.max(MIN_W, startW + d);
      newH = newW * (startH / startW);
    } else {
      // Edge handles (cx or cy 0) change one side only.
      newW = g.cx === 0 ? startW : Math.max(MIN_W, startW + g.cx * dx);
      newH = g.cy === 0 ? startH : Math.max(MIN_W * (OVERLAY_H / OVERLAY_W), startH + g.cy * dy);
    }
    const c0 = layoutCrop(g.start);
    setLayout({
      ...g.start,
      s: newW / (OVERLAY_W - c0.l - c0.r),
      sy: newH / (OVERLAY_H - c0.t - c0.b),
      x: g.cx < 0 ? g.start.x + (startW - newW) : g.start.x,
      y: g.cy < 0 ? g.start.y + (startH - newH) : g.start.y,
    });
  };
  const onPointerUp = () => { gesture.current = null; };

  const nudge = (e: React.KeyboardEvent) => {
    if (!cur) return;
    const step = e.shiftKey ? 10 : 1;
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const v = d[e.key];
    if (!v) return;
    e.preventDefault();
    setLayout({ ...layout, x: layout.x + v[0], y: layout.y + v[1] });
  };

  // Preview match ('' = the live match). Remembered per round in this browser;
  // a match no longer in the round falls back to the live one.
  const pmKey = roundKey ? `hudInfoPreviewMatch:${roundKey}` : '';
  const [previewMatch, setPreviewMatchRaw] = useState<string>(() => {
    try { return (pmKey && localStorage.getItem(pmKey)) || ''; } catch { return ''; }
  });
  const pinned = previewMatch && previewMatches.some(m => m.id === previewMatch) ? previewMatch : '';
  const setPreviewMatch = (v: string) => {
    setPreviewMatchRaw(v);
    try { if (pmKey) { if (v) localStorage.setItem(pmKey, v); else localStorage.removeItem(pmKey); } } catch {}
  };
  const preview = cur ? previewUrl(cur.pick, cur.theme, pinned || null) : null;

  const save = () => {
    // A single overlay keeps its placement under its view (scene.layouts),
    // set by DisplayHud, which knows the view name of a pick.
    // The background now lives on the tournament; the scene keeps what it
    // holds (DisplayHud moves an old one over and clears it).
    onSave({ picks, shuffle, intervalSec }, { background: initialScene.background, layouts: initialScene.layouts });
  };

  const box = (l: InfoLayout) => { const b = layoutBox(l); return { left: b.x * k, top: b.y * k, width: b.w * k, height: b.h * k }; };

  return (
    <div className="hd-modal-backdrop" onClick={onClose}>
      <style>{CSS}</style>
      <div className="ise-card" onClick={e => e.stopPropagation()}>
        <div className="hd-modal-hdr" style={{ padding: '16px 18px 0' }}>
          <span className="hd-modal-title">Auto-result scene</span>
          <button className="hd-modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="hd-modal-sub" style={{ padding: '0 18px' }}>
          The one Auto-result link: a 1920×1080 picture (set the OBS Browser Source to 1920×1080). Add overlays, place each
          one on the background, and save. Two or more play in turn.
        </div>

        <div className="ise-body">
          {/* ── Sequence ── */}
          <div className="ise-col">
            <span className="ise-h">Sequence{rotation && shuffle ? ' (shuffled each loop)' : ''}</span>
            {loopStored && (
              <div className="ise-note" style={{ color: '#FBBF24' }}>
                Your saved loop (kept until you save a different one). It is not playing now: Save to start it again.
              </div>
            )}
            <select
              className="hd-info-select"
              value=""
              disabled={picks.length >= MAX_ITEMS}
              onChange={e => {
                const v = e.target.value;
                if (!v) return;
                setPicks(prev => [...prev, { pick: v, theme: null, layout: null }]);
                setSel(picks.length);
              }}
            >
              <option value="">+ Add overlay…</option>
              {groups.map(g => (
                <optgroup key={g.label} label={g.label}>
                  {g.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </optgroup>
              ))}
            </select>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {picks.length === 0 && <div className="ise-note">No overlay: add one. Saving now keeps the background only.</div>}
              {picks.map((p, i) => (
                <div
                  key={`${p.pick}-${i}`}
                  className={`ise-row ${i === sel ? 'on' : ''} ${dragOver === i && dragFrom !== null && dragFrom !== i ? 'drag-over' : ''}`}
                  draggable
                  onDragStart={() => setDragFrom(i)}
                  onDragOver={e => { e.preventDefault(); setDragOver(i); }}
                  onDragEnd={() => { setDragFrom(null); setDragOver(null); }}
                  onDrop={e => { e.preventDefault(); if (dragFrom !== null) move(dragFrom, i); setDragFrom(null); setDragOver(null); }}
                  onClick={() => setSel(i)}
                  title="Drag to reorder · click to place it on the canvas"
                >
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: '#55565C', width: 16 }}>{i + 1}</span>
                  <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{labels.get(p.pick) || p.pick}</span>
                  <button type="button" title="Move up" disabled={i === 0} onClick={e => { e.stopPropagation(); move(i, i - 1); }}>↑</button>
                  <button type="button" title="Move down" disabled={i === picks.length - 1} onClick={e => { e.stopPropagation(); move(i, i + 1); }}>↓</button>
                  <button type="button" title="Remove" onClick={e => { e.stopPropagation(); setPicks(prev => prev.filter((_, j) => j !== i)); }}>✕</button>
                </div>
              ))}
            </div>
            {cur && (
              <label className="ise-note" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                Theme
                <select
                  className="hd-info-select"
                  value={cur.theme || ''}
                  onChange={e => { const theme = e.target.value || null; setPicks(prev => prev.map((q, j) => (j === sel ? { ...q, theme } : q))); }}
                >
                  <option value="">Selected theme</option>
                  {themes.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
            )}
            {rotation && (
              <>
                <span className="ise-h" style={{ marginTop: 6 }}>Rotation</span>
                <label className="ise-note">Change every&nbsp;
                  <input className="ise-num" style={{ width: 48 }} type="number" min={0} max={60} value={mins} onChange={e => setMins(Number(e.target.value) || 0)} /> min&nbsp;
                  <input className="ise-num" style={{ width: 48 }} type="number" min={0} max={59} value={secs} onChange={e => setSecs(Number(e.target.value) || 0)} /> s
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button type="button" className={`ise-btn ${shuffle ? 'on' : ''}`} onClick={() => setShuffle(s => !s)}>Shuffle {shuffle ? 'on' : 'off'}</button>
                  <span className="ise-note">One loop: {validInterval ? fmtSecs(picks.length * intervalSec) : '—'} + extra standings pages</span>
                </div>
                {!validInterval && <div className="ise-err">Each overlay needs {ROTATION_MIN_SEC} s – 60 min.</div>}
                <div className="ise-note">Match / Overall standings (auto page) stay until every page is shown: each page gets this time, then the next overlay.</div>
              </>
            )}
          </div>

          {/* ── Canvas ── */}
          <div className="ise-col">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="ise-h" style={{ flex: 1 }}>Canvas 1920 × 1080 {cur ? `· ${labels.get(cur.pick) || cur.pick}` : ''}</span>
              <label
                className="ise-note"
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                title="Which match's data the canvas preview shows, only to place the overlays. It does not change the live match or what the Auto-result link shows."
              >
                Preview match
                <select className="hd-info-select" value={pinned} onChange={e => setPreviewMatch(e.target.value)}>
                  <option value="">Live match{liveMatchId ? ` (${previewMatches.find(m => m.id === liveMatchId)?.label || 'selected'})` : ''}</option>
                  {previewMatches.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </label>
            </div>
            {pinned && (
              <div className="ise-note" style={{ color: '#FBBF24' }}>
                Preview only: the canvas shows {previewMatches.find(m => m.id === pinned)?.label}. The live match and the Auto-result link are not changed.
              </div>
            )}
            <div
              ref={wrapRef}
              className="ise-stage-wrap"
              tabIndex={0}
              onKeyDown={nudge}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              <div style={{ position: 'absolute', inset: 0 }}>
                {background && <SceneBackground background={background} />}
              </div>
              {picks.map((p, i) => (i === sel ? null : (
                <div key={`g-${i}`} className="ise-ghost" style={box(p.layout || DEFAULT_INFO_LAYOUT)}>{i + 1}</div>
              )))}
              {cur && (
                <>
                  <div style={{ position: 'absolute', ...box(layout), overflow: 'hidden', pointerEvents: 'none' }}>
                    {preview ? (
                      <iframe
                        key={preview}
                        title="Overlay preview"
                        src={preview}
                        scrolling="no"
                        style={{
                          position: 'absolute', top: 0, left: 0, width: OVERLAY_W, height: OVERLAY_H, border: 0, overflow: 'hidden',
                          background: 'transparent', transformOrigin: '0 0',
                          transform: `translate(${-crop.l * layout.s * k}px, ${-crop.t * sy * k}px) scale(${layout.s * k}, ${sy * k})`,
                        }}
                      />
                    ) : (
                      <div className="ise-note" style={{ padding: 8 }}>No live preview: pick a live match first.</div>
                    )}
                  </div>
                  <div className="ise-box" style={box(layout)} onPointerDown={e => onPointerDown(e, 'move')}>
                    {([[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]] as const).map(([cx, cy]) => (
                      <span
                        key={`${cx}${cy}`}
                        className="ise-h-dot"
                        title="Drag to resize · hold Alt to crop this side"
                        style={{
                          left: cx < 0 ? -7 : cx === 0 ? 'calc(50% - 7px)' : undefined, right: cx > 0 ? -7 : undefined,
                          top: cy < 0 ? -7 : cy === 0 ? 'calc(50% - 7px)' : undefined, bottom: cy > 0 ? -7 : undefined,
                          cursor: cx === 0 ? 'ns-resize' : cy === 0 ? 'ew-resize' : cx === cy ? 'nwse-resize' : 'nesw-resize',
                        }}
                        onPointerDown={e => onPointerDown(e, 'scale', cx, cy)}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
            <div className="ise-note">
              Drag to move (snaps to edges and centre, hold Alt to place freely) · drag a corner or edge to resize (Shift keeps 16:9) · hold Alt and drag a corner or edge to crop that side, like in OBS · arrow keys nudge 1 px, Shift+arrow 10 px.
              Overlays above 100 % (bigger than they were designed) get slightly softer pictures.
            </div>
          </div>

          {/* ── Inspector ── */}
          <div className="ise-col">
            <span className="ise-h">Placement</span>
            {cur ? (
              <>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <label className="ise-note">X <input className="ise-num" type="number" value={Math.round(layout.x)} onChange={e => setLayout({ ...layout, x: Number(e.target.value) || 0 })} /></label>
                  <label className="ise-note">Y <input className="ise-num" type="number" value={Math.round(layout.y)} onChange={e => setLayout({ ...layout, y: Number(e.target.value) || 0 })} /></label>
                  <label className="ise-note" title="Width in stage px">
                    W
                    <input className="ise-num" type="number" min={192} max={7680} value={Math.round(shown.w)} onChange={e => setWidth(Number(e.target.value) || OVERLAY_W)} />
                  </label>
                  <label className="ise-note" title="Height in stage px">
                    H
                    <input className="ise-num" type="number" min={108} max={4320} value={Math.round(shown.h)} onChange={e => setHeight(Number(e.target.value) || OVERLAY_H)} />
                  </label>
                  <label className="ise-note" title="Of the overlay's own 1920×1080 size; 100 % fills the screen">
                    Size %
                    <input
                      className="ise-num"
                      type="number"
                      min={10}
                      max={400}
                      value={Math.round(layout.s * 100)}
                      onChange={e => resizeTo((Number(e.target.value) || 100) / 100)}
                    />
                  </label>
                </div>
                <span className="ise-note" title="Px cut off each side of the overlay's own 1920×1080 frame (Alt+drag a handle on the canvas does the same)">Crop (px of the overlay)</span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(['l', 't', 'r', 'b'] as const).map(side => (
                    <label key={side} className="ise-note" title={`Crop ${({ l: 'left', t: 'top', r: 'right', b: 'bottom' })[side]}`}>
                      {({ l: 'Left', t: 'Top', r: 'Right', b: 'Bottom' })[side]}
                      <input
                        className="ise-num"
                        type="number"
                        min={0}
                        max={(side === 'l' || side === 'r' ? OVERLAY_W : OVERLAY_H) - MIN_CROP_KEEP}
                        value={crop[side]}
                        onChange={e => setCropSide(side, Number(e.target.value) || 0)}
                      />
                    </label>
                  ))}
                  <button type="button" className="ise-btn" disabled={!layout.crop} onClick={() => { const { crop: _c, ...rest } = layout; setLayout({ ...rest, x: layout.x - crop.l * layout.s, y: layout.y - crop.t * sy }); }}>Reset crop</button>
                </div>
                <label className="ise-note" style={{ display: 'flex', alignItems: 'center', gap: 6 }} title="On: width and height change together (16:9). Shift while dragging a corner does the same.">
                  <input type="checkbox" checked={lockRatio} onChange={e => setLockRatio(e.target.checked)} /> Keep 16:9 (W and H together)
                </label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="ise-btn" onClick={() => setLayout(DEFAULT_INFO_LAYOUT)} title="The default: the overlay at 1920×1080, filling the screen">Full screen</button>
                  <button
                    type="button"
                    className="ise-btn"
                    onClick={() => setLayout({ ...layout, x: (INFO_STAGE_W - shown.w) / 2, y: (INFO_STAGE_H - shown.h) / 2 })}
                  >Centre</button>
                  <button
                    type="button"
                    className="ise-btn"
                    disabled={picks.length < 2}
                    onClick={() => setPicks(prev => prev.map(p => ({ ...p, layout })))}
                    title="Give every overlay in the sequence this placement"
                  >Copy to all</button>
                </div>
              </>
            ) : <div className="ise-note">Add an overlay to place it.</div>}

            <span className="ise-h" style={{ marginTop: 10 }}>Background</span>
            <div className="ise-note">
              This link shows {tournamentName ? <b>{tournamentName}</b> : 'the selected tournament'}, so it uses that tournament's background:{' '}
              {background
                ? `${background.kind === 'video' ? 'video (muted, loops)' : 'picture'}${background.w ? ` · ${background.w}×${background.h}` : ''}.`
                : 'none set (the overlays sit on a transparent page).'}
              {' '}Set it in Tournaments → edit {tournamentName ? `"${tournamentName}"` : 'that tournament'} → Overlay background (the desktop 3D Studio uses the same one). While a match is being played the link is black.
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 18px', borderTop: '1px solid #24262B' }}>
          {error && <span className="ise-err" style={{ flex: 1 }}>{error}</span>}
          <span style={{ flex: error ? 0 : 1 }} />
          {controllerUrl && (
            <button
              type="button"
              className="hd-modal-json-btn"
              title="Opens the Auto-result link with Prev / Next / Pause under it, in a browser tab. The plain Auto-result link (OBS) never shows these buttons."
              onClick={() => window.open(controllerUrl, '_blank')}
            >Open controller</button>
          )}
          {active && <button type="button" className="hd-modal-json-btn" disabled={saving} onClick={onStop}>Stop rotation</button>}
          <button type="button" className="hd-modal-json-btn" disabled={saving} onClick={onClose}>Cancel</button>
          <button type="button" className="hd-modal-copy-btn" disabled={!valid || saving} onClick={save}>
            {saving ? 'Saving…' : rotation ? (active ? 'Save & restart rotation' : 'Save & start rotation') : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
});

export default InfoSceneEditor;
