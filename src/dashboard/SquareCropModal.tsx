// Square crop for a team's group roster photo: drag to move, wheel / slider
// to zoom, output is always OUTPUT×OUTPUT (1080×1080). Runs entirely on this
// computer — only the finished picture is uploaded (uploadToCloudinary).
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export const GROUP_PHOTO_SIZE = 1080;
const FRAME = 420; // on-screen crop square, px
const MAX_ZOOM = 5;

export interface CropView { x: number; y: number; zoom: number }

/** Cover scale: the smaller image side fills the frame at zoom 1. */
export function coverScale(w: number, h: number, frame: number): number {
  return frame / Math.min(w, h);
}

/** Keeps the image covering the whole frame (no empty edges). */
export function clampView(v: CropView, w: number, h: number, frame: number): CropView {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, v.zoom));
  const s = coverScale(w, h, frame) * zoom;
  const clamp = (val: number, size: number) => Math.min(0, Math.max(frame - size, val));
  return { zoom, x: clamp(v.x, w * s), y: clamp(v.y, h * s) };
}

/** Centred view at zoom 1. */
export function initialView(w: number, h: number, frame: number): CropView {
  const s = coverScale(w, h, frame);
  return { zoom: 1, x: (frame - w * s) / 2, y: (frame - h * s) / 2 };
}

/** Changes zoom while keeping the image point under (px, py) in the frame fixed. */
export function zoomAt(v: CropView, zoom: number, px: number, py: number, w: number, h: number, frame: number): CropView {
  const s0 = coverScale(w, h, frame);
  const oldS = s0 * v.zoom;
  const z = Math.min(MAX_ZOOM, Math.max(1, zoom));
  const newS = s0 * z;
  const ix = (px - v.x) / oldS;
  const iy = (py - v.y) / oldS;
  return clampView({ zoom: z, x: px - ix * newS, y: py - iy * newS }, w, h, frame);
}

/** The source square (image pixels) the frame shows. */
export function sourceRect(v: CropView, w: number, h: number, frame: number): { sx: number; sy: number; size: number } {
  const s = coverScale(w, h, frame) * v.zoom;
  const size = Math.min(frame / s, w, h);
  const sx = Math.min(w - size, Math.max(0, -v.x / s));
  const sy = Math.min(h - size, Math.max(0, -v.y / s));
  return { sx, sy, size };
}

const SquareCropModal: React.FC<{
  file: File;
  title?: string;
  onCancel: () => void;
  onUse: (blob: Blob) => void | Promise<void>;
}> = ({ file, title = 'Group roster photo', onCancel, onUse }) => {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<CropView>({ x: 0, y: 0, zoom: 1 });
  const [busy, setBusy] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; sx: number; sy: number; vx: number; vy: number } | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const el = new Image();
    el.onload = () => { setImg(el); setView(initialView(el.naturalWidth, el.naturalHeight, FRAME)); };
    el.onerror = () => setError('This picture could not be opened. Try a JPG, PNG or WebP file.');
    el.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Wheel zoom needs a non-passive listener to stop the page from scrolling.
  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el || !img) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const v = viewRef.current;
      const next = v.zoom * Math.exp(-e.deltaY * 0.0015);
      setView(zoomAt(v, next, e.clientX - r.left, e.clientY - r.top, img.naturalWidth, img.naturalHeight, FRAME));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [img]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    if (!img) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, vx: viewRef.current.x, vy: viewRef.current.y };
  }, [img]);
  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !img) return;
    setView(v => clampView({ ...v, x: d.vx + e.clientX - d.sx, y: d.vy + e.clientY - d.sy }, img.naturalWidth, img.naturalHeight, FRAME));
  }, [img]);
  const onPointerUp = useCallback((e: React.PointerEvent) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  }, []);

  const setZoom = useCallback((z: number) => {
    if (!img) return;
    setView(v => zoomAt(v, z, FRAME / 2, FRAME / 2, img.naturalWidth, img.naturalHeight, FRAME));
  }, [img]);

  const use = useCallback(async () => {
    if (!img || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { sx, sy, size } = sourceRect(viewRef.current, img.naturalWidth, img.naturalHeight, FRAME);
      const canvas = document.createElement('canvas');
      canvas.width = GROUP_PHOTO_SIZE;
      canvas.height = GROUP_PHOTO_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas is not available in this browser');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, size, size, 0, 0, GROUP_PHOTO_SIZE, GROUP_PHOTO_SIZE);
      const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/png'));
      if (!blob) throw new Error('This picture could not be encoded');
      await onUse(blob);
    } catch (err: any) {
      setError(err?.message || 'Upload failed');
      setBusy(false);
    }
  }, [img, busy, onUse]);

  const s = img ? coverScale(img.naturalWidth, img.naturalHeight, FRAME) * view.zoom : 1;
  const small = img ? Math.min(img.naturalWidth, img.naturalHeight) / view.zoom < GROUP_PHOTO_SIZE : false;

  return (
    // stopPropagation: this renders inside the team form's backdrop, whose click closes the form.
    <div className="tm-modal-overlay" style={{ zIndex: 260 }} onClick={e => e.stopPropagation()}>
      <div className="tm-modal-box" style={{ maxWidth: FRAME + 48, padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span className="tm-orb" style={{ color: '#F4F2EE', fontSize: 15, fontWeight: 700, textTransform: 'uppercase' }}>{title}</span>
          <span className="tm-mono" style={{ fontSize: 11, color: '#55565C' }}>{GROUP_PHOTO_SIZE}×{GROUP_PHOTO_SIZE}</span>
        </div>

        <div
          ref={frameRef}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
          style={{ width: FRAME, height: FRAME, position: 'relative', overflow: 'hidden', background: '#000', border: '1px solid #24262B', cursor: img ? 'grab' : 'default', touchAction: 'none', userSelect: 'none', alignSelf: 'center' }}
        >
          {img && (
            <img src={img.src} alt="" draggable={false}
              style={{ position: 'absolute', left: view.x, top: view.y, width: img.naturalWidth * s, height: img.naturalHeight * s, maxWidth: 'none', pointerEvents: 'none' }} />
          )}
          {/* Rule-of-thirds guide */}
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none',
            backgroundImage: 'linear-gradient(to right, transparent calc(33.33% - 0.5px), rgba(255,255,255,0.18) 33.33%, transparent calc(33.33% + 0.5px), transparent calc(66.66% - 0.5px), rgba(255,255,255,0.18) 66.66%, transparent calc(66.66% + 0.5px)), linear-gradient(to bottom, transparent calc(33.33% - 0.5px), rgba(255,255,255,0.18) 33.33%, transparent calc(33.33% + 0.5px), transparent calc(66.66% - 0.5px), rgba(255,255,255,0.18) 66.66%, transparent calc(66.66% + 0.5px))' }} />
          {!img && !error && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#93959C', fontSize: 13 }}>Loading…</div>}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="tm-mono" style={{ fontSize: 10, color: '#93959C', letterSpacing: '0.08em' }}>ZOOM</span>
          <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={view.zoom} disabled={!img}
            onChange={e => setZoom(Number(e.target.value))} style={{ flex: 1, accentColor: '#E11D2E' }} />
          <button type="button" className="tm-btn-ghost" style={{ padding: '6px 12px', fontSize: 12 }} disabled={!img}
            onClick={() => img && setView(initialView(img.naturalWidth, img.naturalHeight, FRAME))}>Reset</button>
        </div>
        <div style={{ fontSize: 12, color: small ? '#E8A33D' : '#55565C' }}>
          {small ? 'This area is smaller than 1080 px in the original, so it will be enlarged and may look soft.'
            : 'Drag to move, scroll or use the slider to zoom.'}
        </div>
        {error && <div style={{ fontSize: 12, color: '#E11D2E' }}>{error}</div>}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', borderTop: '1px solid #24262B', paddingTop: 12 }}>
          <button type="button" className="tm-btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="button" className="tm-btn-primary" onClick={use} disabled={!img || busy}>
            {busy ? 'UPLOADING…' : 'USE PHOTO'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default SquareCropModal;
