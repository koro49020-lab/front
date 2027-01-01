// The tournament's overlay background (Tournament.overlayBackground): a
// picture or a short muted looping video behind the Info link and the desktop
// 3D Studio. Upload a file, paste one (Ctrl+V a picture, a file or a link of
// your own uploads), or pick one of the tournament's Assets. Same compression
// as the HUD assets (hudAssets.ts): pictures ≤1920×1080 WebP, videos the
// first few seconds as compact H.264. Bytes go browser → Cloudinary → OBS.
// Hue / saturation / lightness are saved with the background and applied
// where it is shown (a CSS filter), so the uploaded file stays as it is and
// can be re-tuned at any time, pictures and videos alike.

import React, { useEffect, useRef, useState } from 'react';
import { BG_ADJUST_DEFAULTS, cleanAdjust, cleanBackground, type InfoBackground } from './overlayInfo.ts';
import SceneBackground from './SceneBackground.tsx';
import AssetThumb from './AssetThumb';
import {
  BACKGROUND_MAX_SIZE, MEDIA_ACCEPT, MAX_VIDEO_SECONDS, assetKind, compressAsset, formatBytes, loadAssets,
  uploadAsset, type HudAsset,
} from './hudAssets.ts';

const errText = (e: unknown) =>
  (e as any)?.response?.data?.message || (e as any)?.response?.data?.error?.message || (e as Error)?.message || 'Something went wrong';

const btn: React.CSSProperties = {
  background: '#0B0C0E', border: '1px solid #24262B', color: '#F4F2EE', padding: '6px 10px', fontSize: 11, fontWeight: 600, cursor: 'pointer',
};
const on: React.CSSProperties = { ...btn, borderColor: '#E11D2E', background: 'rgba(225,29,46,.12)' };
const note: React.CSSProperties = { fontSize: 11, color: '#93959C', lineHeight: 1.4 };

const ADJUSTERS = [
  { key: 'hue', label: 'Hue', min: -180, max: 180, unit: '°' },
  { key: 'sat', label: 'Saturation', min: 0, max: 200, unit: '%' },
  { key: 'light', label: 'Lightness', min: 0, max: 200, unit: '%' },
] as const;

/** Hue / saturation / lightness sliders for a background. */
const ColourAdjust: React.FC<{ value: InfoBackground; onChange: (next: InfoBackground) => void }> = ({ value, onChange }) => {
  const set = (key: 'hue' | 'sat' | 'light', v: number) => {
    const { hue, sat, light, ...rest } = value;
    onChange({ ...rest, ...cleanAdjust({ hue, sat, light, [key]: v }) });
  };
  const changed = value.hue !== undefined || value.sat !== undefined || value.light !== undefined;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxWidth: 420 }}>
      {ADJUSTERS.map(a => {
        const v = value[a.key] ?? BG_ADJUST_DEFAULTS[a.key];
        return (
          <label key={a.key} style={{ display: 'flex', alignItems: 'center', gap: 8, ...note }}>
            <span style={{ width: 70, flex: 'none' }}>{a.label}</span>
            <input
              type="range" min={a.min} max={a.max} step={1} value={v} style={{ flex: 1, minWidth: 0 }}
              aria-label={a.label}
              onChange={e => set(a.key, Number(e.target.value))}
              onDoubleClick={() => set(a.key, BG_ADJUST_DEFAULTS[a.key])}
              title="Double-click to reset"
            />
            <span style={{ width: 44, textAlign: 'right', color: '#F4F2EE', fontVariantNumeric: 'tabular-nums' }}>{v}{a.unit}</span>
          </label>
        );
      })}
      {changed && (
        <div>
          <button type="button" style={btn} onClick={() => { const { hue, sat, light, ...rest } = value; onChange(rest); }}>Reset colours</button>
        </div>
      )}
    </div>
  );
};

const OverlayBackgroundPicker: React.FC<{
  value: InfoBackground | null;
  onChange: (next: InfoBackground | null) => void;
  /** Editing an existing tournament: its Assets can be picked. */
  tournamentId?: string | null;
  /** True while an upload runs (the form waits before saving). */
  onBusy?: (busy: boolean) => void;
  /** The tournament's Assets when the caller already has them (skips the GET). */
  knownAssets?: HudAsset[];
}> = ({ value, onChange, tournamentId, onBusy, knownAssets }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusyRaw] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [assets, setAssets] = useState<HudAsset[] | null>(null);
  const alive = useRef(true);
  // Reset on (re)mount: StrictMode's first unmount would otherwise throw a finished upload away.
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  const setBusy = (b: string | null) => { setBusyRaw(b); onBusy?.(!!b); };

  useEffect(() => {
    if (knownAssets) { setAssets(knownAssets); return undefined; }
    if (!tournamentId) return undefined;
    let live = true;
    loadAssets(tournamentId).then(a => { if (live) setAssets(a); }).catch(() => { if (live) setAssets([]); });
    return () => { live = false; };
  }, [tournamentId, knownAssets]);

  const fit = value?.fit || 'cover';

  const upload = async (file: File | undefined | null) => {
    if (!file) return;
    setError(null);
    setDone(null);
    setBusy('Compressing…');
    try {
      const c = await compressAsset(file, BACKGROUND_MAX_SIZE, f => setBusy(`Compressing video… ${Math.round(f * 100)} %`));
      if (!alive.current) return;
      const sizes = `${formatBytes(c.originalBytes)} → ${formatBytes(c.blob.size)}${c.trimmed ? ` (cut to a seamless ${MAX_VIDEO_SECONDS} s loop)` : ''}`;
      setBusy(`Uploading ${sizes}…`);
      const stored = await uploadAsset(c, file.name || 'background', c.kind === 'video' ? f => setBusy(`Uploading ${sizes}… ${Math.round(f * 100)} %`) : undefined);
      if (!alive.current) return;
      setDone(`Stored ${sizes}`);
      onChange({ url: stored.url, kind: stored.kind === 'video' ? 'video' : 'image', w: stored.w, h: stored.h, fit, ...cleanAdjust(value) });
    } catch (e) {
      if (alive.current) setError(errText(e));
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  const applyLink = (raw: string) => {
    const url = raw.trim();
    if (!url) return;
    const b = cleanBackground({ url, fit, ...cleanAdjust(value) });
    if (!b) {
      setError('Only links of your own uploads work here (res.cloudinary.com/…/image|video/upload/…). For any other picture, download it and upload or paste the file.');
      return;
    }
    setError(null);
    setDone(null);
    setLink('');
    onChange(b);
    // The size is only for the note; a picture can tell it.
    if (b.kind === 'image') {
      const img = new Image();
      img.onload = () => { if (alive.current) onChange({ ...b, w: img.naturalWidth, h: img.naturalHeight }); };
      img.src = url;
    }
  };

  const onPaste = (e: React.ClipboardEvent) => {
    const file = Array.from(e.clipboardData.files || [])[0];
    if (file) {
      e.preventDefault();
      void upload(file);
      return;
    }
    const text = e.clipboardData.getData('text');
    if (text && /^https?:\/\//.test(text.trim()) && (e.target as HTMLElement).tagName !== 'INPUT') {
      e.preventDefault();
      applyLink(text);
    }
  };

  return (
    <div onPaste={onPaste} tabIndex={-1} style={{ display: 'flex', flexDirection: 'column', gap: 8, outline: 'none' }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <div style={{ position: 'relative', width: 192, height: 108, flex: 'none', border: '1px solid #24262B', background: '#0B0C0E', overflow: 'hidden' }}>
          {value
            ? <SceneBackground background={value} />
            : <div style={{ ...note, position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 8 }}>No background. Paste a picture here (Ctrl+V)</div>}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
          <div style={note}>
            {value ? `${value.kind === 'video' ? 'Video (muted, loops)' : 'Picture'}${value.w ? ` · ${value.w}×${value.h}` : ''}` : 'Shown behind the Auto-result link and the desktop 3D Studio.'}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" style={btn} disabled={!!busy} onClick={() => fileRef.current?.click()}>Upload picture / video</button>
            {value && (
              <>
                <button type="button" style={value.fit === 'cover' ? on : btn} onClick={() => onChange({ ...value, fit: 'cover' })} title="Fill the screen, cropping the edges">Fill</button>
                <button type="button" style={value.fit === 'contain' ? on : btn} onClick={() => onChange({ ...value, fit: 'contain' })} title="Whole picture inside the screen">Fit</button>
                <button type="button" style={btn} onClick={() => onChange(null)}>Remove</button>
              </>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              className="db-input" style={{ flex: 1, minWidth: 0, padding: '6px 8px', fontSize: 12 }}
              placeholder="…or paste a link of your upload" value={link}
              onChange={e => setLink(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyLink(link); } }}
            />
            <button type="button" style={btn} disabled={!link.trim()} onClick={() => applyLink(link)}>Use</button>
          </div>
        </div>
      </div>
      {value && <ColourAdjust value={value} onChange={onChange} />}
      <input ref={fileRef} type="file" accept={MEDIA_ACCEPT} hidden onChange={e => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
      {busy && <div style={{ ...note, color: '#F4F2EE' }}>{busy}</div>}
      {error && <div style={{ ...note, color: '#F87171' }}>{error}</div>}
      {done && !busy && <div style={{ ...note, color: '#4ADE80' }}>{done}</div>}
      <div style={note}>
        Any picture (incl. HEIC, TIFF, SVG): converted to WebP, at most 1920×1080. Any video the browser can read (MP4, MOV, MKV, WebM, AVI…): the first {MAX_VIDEO_SECONDS} s, compressed here to
        1920×1080 H.264 with no sound, made into a seamless loop (the end fades back into the start). Best size: 1920×1080.
      </div>
      {assets && assets.length > 0 && (
        <>
          <div style={note}>Or pick from this tournament's Assets</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))', gap: 6 }}>
            {assets.map(a => (
              <button
                key={a.id} type="button" title={a.label}
                style={{ position: 'relative', padding: 0, aspectRatio: '16/9', overflow: 'hidden', cursor: 'pointer', background: '#0B0C0E', border: `1px solid ${value?.url === a.url ? '#E11D2E' : '#24262B'}` }}
                onClick={() => onChange({ url: a.url, kind: assetKind(a), w: a.w, h: a.h, fit, ...cleanAdjust(value) })}
              >
                <AssetThumb asset={a} size={160} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                {assetKind(a) === 'video' && <span style={{ position: 'absolute', left: 3, bottom: 1, fontSize: 10, color: '#fff', textShadow: '0 0 2px #000' }}>▶</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default OverlayBackgroundPicker;
