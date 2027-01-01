// DisplayHud "Assets" group: the tournament's labelled images, each a tile
// that opens (or copies) its OBS browser link, shown in categories (e.g.
// "Sponsors", "Lower thirds"). "Add asset" first asks which category (an
// existing one or a new name), then for the pictures. Rename / delete assets,
// rename a category. Compression, upload and the link live in hudAssets.ts.
// A video (MP4 / WebM / MOV) is an asset too: its link plays it muted, looped,
// through Cloudinary's compressed H.264 copy.
// The palette button sets the asset's hue / saturation live on every open
// OBS link, through the local relay (AssetColor.tsx, assetColorStore.ts).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FaCheck, FaExternalLinkAlt, FaFolder, FaLink, FaPalette, FaPen, FaPlay, FaPlus, FaTrash } from 'react-icons/fa';
import {
  type AssetFit, type HudAsset, DEFAULT_ASSET_CATEGORY, MAX_ASSETS, MAX_CATEGORY_LENGTH, assetCategories,
  assetCategory, assetLink, cleanCategory, compressAsset, formatBytes,
  labelFromFileName, loadAssets, newAssetId, saveAssets, uploadAsset, type CompressedAsset,
  MEDIA_ACCEPT, MAX_VIDEO_SECONDS, assetKind,
} from './hudAssets';
import AssetThumb from './AssetThumb';
import AssetColor from './AssetColor';
import { assetColorFilter, useAssetColors } from './assetColorStore.ts';
import { ASSETS_GROUP_CSS } from './assetsGroupCss';

interface Pending {
  key: string;
  name: string;
  label: string;
  compressed?: CompressedAsset;
  preview?: string;
  error?: string;
  /** Upload progress 0..1 (videos can take a while). */
  progress?: number;
}

const fmtDuration = (s?: number) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '');

const FITS: { value: AssetFit; label: string; title: string }[] = [
  { value: 'contain', label: 'FIT', title: 'Whole picture inside the frame' },
  { value: 'cover', label: 'FILL', title: 'Fill the frame, cropping the edges' },
  { value: 'native', label: '1:1', title: 'Real size, centered' },
];

const errText = (e: unknown) =>
  (e as any)?.response?.data?.message || (e as any)?.response?.data?.error?.message || (e as Error)?.message || 'Something went wrong';

const AssetsGroup: React.FC<{
  tournamentId: string;
  /** Already-loaded list (Navbar → ASSETS loads every tournament in one request): skips the GET. */
  initial?: HudAsset[];
  /** Only tiles whose name or category contains this text (case-insensitive). */
  filter?: string;
  /** Called after every successful save, with the stored list. */
  onSaved?: (assets: HudAsset[]) => void;
  /** URL of the tournament's background: that asset's BG tick shows ticked. */
  backgroundUrl?: string | null;
  /** Given → every tile gets a BG tick; the parent sets (or, for the ticked one, clears) the background. */
  onToggleBackground?: (asset: HudAsset) => void;
  /** Disables the BG ticks while a background save is running. */
  backgroundBusy?: boolean;
}> = ({ tournamentId, initial, filter, onSaved, backgroundUrl, onToggleBackground, backgroundBusy }) => {
  const [assets, setAssets] = useState<HudAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fit, setFit] = useState<AssetFit>(() => (localStorage.getItem('hd-asset-fit') as AssetFit) || 'contain');
  const [copied, setCopied] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; label: string } | null>(null);
  const [pending, setPending] = useState<Pending[] | null>(null);
  const [uploading, setUploading] = useState(false);
  // Category picker shown by "Add asset" (null = closed), the category the
  // picked files go into, and a category header being renamed.
  const [chooser, setChooser] = useState<string | null>(null);
  const [targetCat, setTargetCat] = useState(DEFAULT_ASSET_CATEGORY);
  const [renamingCat, setRenamingCat] = useState<{ from: string; to: string } | null>(null);
  const [coloring, setColoring] = useState<string | null>(null);
  const { colors } = useAssetColors();
  const fileInput = useRef<HTMLInputElement>(null);
  const latest = useRef<HudAsset[]>([]);
  latest.current = assets;
  // The upload starts on its own once every picked file is compressed, so it
  // reads the rows (removals, label edits) and the category as they are then.
  const pendingRef = useRef<Pending[] | null>(null);
  pendingRef.current = pending;
  const targetCatRef = useRef(targetCat);
  targetCatRef.current = targetCat;

  useEffect(() => {
    if (initial) { setAssets(initial); setLoading(false); setError(null); return undefined; }
    let live = true;
    setLoading(true);
    setError(null);
    setAssets([]);
    loadAssets(tournamentId)
      .then((a) => { if (live) setAssets(a); })
      .catch((e) => { if (live) setError(`Couldn't load the assets: ${errText(e)}`); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tournamentId]);

  useEffect(() => { localStorage.setItem('hd-asset-fit', fit); }, [fit]);

  // Saves the whole list; on failure the tiles go back to what is stored.
  const persist = useCallback(async (next: HudAsset[]) => {
    const before = latest.current;
    setAssets(next);
    setError(null);
    try {
      const stored = await saveAssets(tournamentId, next);
      setAssets(stored);
      onSaved?.(stored);
    } catch (e) {
      setAssets(before);
      setError(`Not saved: ${errText(e)}`);
    }
  }, [tournamentId, onSaved]);

  const pickFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    const list = Array.from(files).slice(0, Math.max(0, MAX_ASSETS - latest.current.length));
    if (!list.length) { setError(`A tournament can hold at most ${MAX_ASSETS} assets.`); return; }
    const rows: Pending[] = list.map((f) => ({ key: newAssetId(), name: f.name, label: labelFromFileName(f.name) }));
    setPending(rows);
    pendingRef.current = rows;
    // Compress one by one, so the list fills in as each is ready.
    const done: Pending[] = rows.map((r) => ({ ...r }));
    for (let i = 0; i < list.length; i++) {
      if (!pendingRef.current) return; // closed meanwhile
      try {
        const compressed = await compressAsset(list[i], undefined, (f) => {
          setPending((p) => p && p.map((r) => (r.key === rows[i].key ? { ...r, progress: f } : r)));
        });
        const preview = URL.createObjectURL(compressed.blob);
        done[i] = { ...done[i], compressed, preview };
        setPending((p) => p && p.map((r) => (r.key === rows[i].key ? { ...r, compressed, preview, progress: undefined } : r)));
      } catch (e) {
        done[i] = { ...done[i], error: errText(e) };
        setPending((p) => p && p.map((r) => (r.key === rows[i].key ? { ...r, error: errText(e) } : r)));
      }
    }
    // Upload them all straight away, each named after its file (rename any
    // tile later). Rows left out meanwhile stay out; edited labels are kept.
    const kept = pendingRef.current;
    if (!kept) return;
    const byKey = new Map(kept.map((r) => [r.key, r]));
    const toUpload = done.filter((r) => byKey.has(r.key)).map((r) => ({ ...r, label: byKey.get(r.key)!.label }));
    if (toUpload.some((r) => r.compressed)) await uploadPending(toUpload);
  };

  const q = (filter || '').trim().toLowerCase();
  const matches = (a: HudAsset) => !q || a.label.toLowerCase().includes(q) || assetCategory(a).toLowerCase().includes(q);
  const shownAssets = assets.filter(matches);
  const categories = assetCategories(q ? shownAssets : assets);
  const full = loading || assets.length >= MAX_ASSETS;

  // Picks the category, then opens the file dialog (still inside the click,
  // so the browser allows it).
  const addTo = (category: string) => {
    const cat = cleanCategory(category);
    if (!cat) return;
    setChooser(null);
    setTargetCat(cat);
    fileInput.current?.click();
  };

  const saveCategoryName = () => {
    if (!renamingCat) return;
    const { from } = renamingCat;
    const to = cleanCategory(renamingCat.to);
    setRenamingCat(null);
    if (!to || to === from) return;
    // A name that already exists merges the two categories.
    persist(latest.current.map((a) => (assetCategory(a) === from ? { ...a, category: to } : a)));
  };

  const closePending = () => {
    pending?.forEach((r) => r.preview && URL.revokeObjectURL(r.preview));
    setPending(null);
  };

  const uploadPending = async (rows: Pending[] | null = pendingRef.current) => {
    if (!rows) return;
    setUploading(true);
    const category = cleanCategory(targetCatRef.current) || DEFAULT_ASSET_CATEGORY;
    const added: HudAsset[] = [];
    const failed: Pending[] = [];
    for (const row of rows) {
      // A file that could not be compressed stays listed with its error.
      if (!row.compressed) { failed.push(row); continue; }
      const label = row.label.trim().slice(0, 80) || 'Asset';
      try {
        const stored = await uploadAsset(row.compressed, label, row.compressed.kind === 'video'
          ? (f) => setPending((p) => p && p.map((x) => (x.key === row.key ? { ...x, progress: f } : x)))
          : undefined);
        added.push({ id: newAssetId(), label, category, ...stored });
      } catch (e) {
        failed.push({ ...row, error: `Upload failed: ${errText(e)}` });
      }
    }
    if (added.length) await persist([...latest.current, ...added]);
    setUploading(false);
    // Only the failed rows stay listed, to retry or leave out.
    rows.forEach((r) => r.preview && !failed.some((f) => f.key === r.key) && URL.revokeObjectURL(r.preview));
    setPending(failed.length ? failed : null);
  };

  const copy = async (a: HudAsset) => {
    try {
      await navigator.clipboard.writeText(assetLink(a, fit));
      setCopied(a.id);
      setTimeout(() => setCopied((c) => (c === a.id ? null : c)), 1400);
    } catch {
      setError('The clipboard is blocked: open the asset and copy its address instead.');
    }
  };

  const saveLabel = () => {
    if (!editing) return;
    const label = editing.label.trim().slice(0, 80);
    setEditing(null);
    const cur = latest.current.find((a) => a.id === editing.id);
    if (!label || !cur || cur.label === label) return;
    persist(latest.current.map((a) => (a.id === editing.id ? { ...a, label } : a)));
  };

  const remove = (id: string) => {
    persist(latest.current.filter((a) => a.id !== id));
  };

  return (
    <div className="hd-group">
      <style>{ASSETS_GROUP_CSS}</style>
      <div className="hd-group-hdr">
        <span className="hd-group-label">Assets</span>
        <span className="hd-group-hint">pictures &amp; videos of this tournament · click to open, link icon to copy for OBS</span>
        <span className="hd-asset-fits" title="How each copied or opened link fits its picture in the frame">
          {FITS.map((f) => (
            <button key={f.value} type="button" title={f.title} className={`hd-pager-btn ${fit === f.value ? 'on' : ''}`} onClick={() => setFit(f.value)}>
              {f.label}
            </button>
          ))}
        </span>
      </div>
      {error && <div className="hd-asset-err">{error}</div>}
      {categories.map((cat) => (
        <div key={cat} className="hd-asset-cat">
          <div className="hd-asset-cat-hdr">
            <FaFolder className="hd-asset-cat-ic" />
            {renamingCat?.from === cat ? (
              <input
                autoFocus
                className="hd-asset-input"
                value={renamingCat.to}
                maxLength={MAX_CATEGORY_LENGTH}
                title="A name that already exists merges the two categories"
                onChange={(e) => setRenamingCat({ from: cat, to: e.target.value })}
                onBlur={saveCategoryName}
                onKeyDown={(e) => { if (e.key === 'Enter') saveCategoryName(); if (e.key === 'Escape') setRenamingCat(null); }}
              />
            ) : (
              <span className="hd-asset-cat-name">{cat}</span>
            )}
            <span className="hd-group-hint">{shownAssets.filter((a) => assetCategory(a) === cat).length}</span>
            <button type="button" className="hd-tile-copy" title="Rename this category" onClick={() => setRenamingCat({ from: cat, to: cat })}>
              <FaPen />
            </button>
            <button type="button" className="hd-tile-copy" title={`Add pictures to ${cat}`} disabled={full} onClick={() => addTo(cat)}>
              <FaPlus />
            </button>
          </div>
      <div className="hd-tiles">
        {shownAssets.filter((a) => assetCategory(a) === cat).map((a) => (
          <div key={a.id} className={`hd-tile hd-asset-tile${onToggleBackground && backgroundUrl === a.url ? ' is-bg' : ''}`} title={`${a.label} — opens the OBS link`} onClick={() => !editing && window.open(assetLink(a, fit), '_blank')}>
            <span style={{ position: 'relative', display: 'inline-flex' }}>
              <AssetThumb className="hd-asset-thumb" asset={a} style={colors[a.url] ? { filter: assetColorFilter(colors[a.url]) } : undefined} />
              {assetKind(a) === 'video' && (
                <FaPlay style={{ position: 'absolute', left: 4, bottom: 4, fontSize: 10, color: '#fff', filter: 'drop-shadow(0 0 2px #000)' }} />
              )}
              {onToggleBackground && backgroundUrl === a.url && <span className="hd-asset-bg-badge">BG</span>}
            </span>
            <span className="hd-tile-text">
              {editing?.id === a.id ? (
                <input
                  autoFocus
                  className="hd-asset-input"
                  value={editing.label}
                  maxLength={80}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setEditing({ id: a.id, label: e.target.value })}
                  onBlur={saveLabel}
                  onKeyDown={(e) => { if (e.key === 'Enter') saveLabel(); if (e.key === 'Escape') setEditing(null); }}
                />
              ) : (
                <span className="hd-tile-label">{a.label}</span>
              )}
              <span className="hd-tile-sub">
                {a.w}×{a.h}{assetKind(a) === 'video' ? ` · video ${fmtDuration(a.duration)}` : ''} · {formatBytes(a.bytes)}
              </span>
            </span>
            <FaExternalLinkAlt className="hd-tile-ic" />
            {onToggleBackground && (() => {
              const on = backgroundUrl === a.url;
              return (
                <button
                  type="button"
                  className={`hd-tile-copy hd-asset-bg${on ? ' on' : ''}`}
                  aria-pressed={on}
                  disabled={backgroundBusy}
                  title={on ? 'This is the tournament background. Click to remove it.' : 'Tick to make this the tournament background'}
                  onClick={(e) => { e.stopPropagation(); onToggleBackground(a); }}
                >
                  <span className="hd-bg-box">{on ? <FaCheck /> : null}</span>BG
                </button>
              );
            })()}
            <button type="button" className={`hd-tile-copy ${copied === a.id ? 'copied' : ''}`} title="Copy the OBS browser link" onClick={(e) => { e.stopPropagation(); copy(a); }}>
              {copied === a.id ? <FaCheck /> : <FaLink />}
            </button>
            <button type="button" className={`hd-tile-copy${colors[a.url] ? ' hd-asset-tinted' : ''}`} title="Hue / saturation (changes its open OBS links at once)" onClick={(e) => { e.stopPropagation(); setColoring(a.id); }}>
              <FaPalette />
            </button>
            <button type="button" className="hd-tile-copy" title="Rename" onClick={(e) => { e.stopPropagation(); setEditing({ id: a.id, label: a.label }); }}>
              <FaPen />
            </button>
            <button
              type="button"
              className="hd-tile-copy hd-asset-del"
              title="Delete"
              onClick={(e) => { e.stopPropagation(); remove(a.id); }}
            >
              <FaTrash />
            </button>
          </div>
        ))}
      </div>
        </div>
      ))}
      <div className="hd-tiles">
        <div
          className="hd-tile hd-asset-add"
          title="Pick a category, then one or many pictures / videos at once: each is named after its file, compressed and uploaded"
          onClick={() => setChooser('')}
          style={full ? { opacity: 0.5, pointerEvents: 'none' } : undefined}
        >
          <FaPlus className="hd-tile-ic" />
          <span className="hd-tile-text">
            <span className="hd-tile-label">{loading ? 'Loading…' : 'Add asset'}</span>
            <span className="hd-tile-sub">PNG · JPG · WebP · MP4 video</span>
          </span>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept={MEDIA_ACCEPT}
          multiple
          hidden
          onChange={(e) => { pickFiles(e.target.files); e.target.value = ''; }}
        />
      </div>

      {coloring && (() => {
        const a = assets.find((x) => x.id === coloring);
        return a ? <AssetColor asset={a} onClose={() => setColoring(null)} /> : null;
      })()}

      {chooser !== null && (
        <div className="hd-modal-backdrop" onClick={() => setChooser(null)}>
          <div className="hd-modal-card" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className="hd-modal-hdr">
              <span className="hd-modal-title">Add asset — category</span>
              <button className="hd-modal-close" onClick={() => setChooser(null)}>&times;</button>
            </div>
            <div className="hd-modal-sub">Which group do these pictures belong to? Each category keeps its own set of designs.</div>
            {categories.length > 0 && (
              <div className="hd-asset-cat-pick">
                {categories.map((cat) => (
                  <button key={cat} type="button" className="hd-data-link-btn" onClick={() => addTo(cat)}>
                    <FaFolder style={{ marginRight: 6 }} />{cat}
                    <span className="hd-group-hint" style={{ marginLeft: 6 }}>{assets.filter((a) => assetCategory(a) === cat).length}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="hd-tile-sub" style={{ margin: '14px 0 6px' }}>{categories.length ? 'Or a new category' : 'New category'}</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                autoFocus
                className="hd-asset-input"
                style={{ flex: 1 }}
                value={chooser}
                maxLength={MAX_CATEGORY_LENGTH}
                placeholder="e.g. Sponsors, Lower thirds, Team cards"
                onChange={(e) => setChooser(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') addTo(chooser); if (e.key === 'Escape') setChooser(null); }}
              />
              <button type="button" className="hd-data-link-btn" disabled={!cleanCategory(chooser)} onClick={() => addTo(chooser)} style={{ borderColor: '#E11D2E' }}>
                NEXT
              </button>
            </div>
          </div>
        </div>
      )}

      {pending && (
        <div className="hd-modal-backdrop" onClick={() => !uploading && closePending()}>
          <div className="hd-modal-card" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
            <div className="hd-modal-hdr">
              <span className="hd-modal-title">Add assets to {cleanCategory(targetCat) || DEFAULT_ASSET_CATEGORY}</span>
              <button className="hd-modal-close" onClick={closePending} disabled={uploading}>&times;</button>
            </div>
            <div className="hd-modal-sub">{`Each file keeps its own name and uploads on its own once all are compressed (rename any tile later). Pictures are shrunk to at most 1920 px and saved as compressed WebP before upload. Videos are cut to their first ${MAX_VIDEO_SECONDS} s and compressed to at most 1920×1080 H.264 (no sound) here, before upload; they play muted and looped.`}</div>
            <label className="hd-tile-sub" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <FaFolder /> Category
              <input
                className="hd-asset-input"
                list="hd-asset-cats"
                value={targetCat}
                maxLength={MAX_CATEGORY_LENGTH}
                disabled={uploading}
                onChange={(e) => setTargetCat(e.target.value)}
              />
              <datalist id="hd-asset-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
            </label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
              {pending.map((r) => (
                <div key={r.key} className="hd-asset-row">
                  {r.preview
                    ? (r.compressed?.kind === 'video'
                      ? <video className="hd-asset-thumb" src={r.preview} muted autoPlay loop playsInline />
                      : <img className="hd-asset-thumb" src={r.preview} alt="" />)
                    : <span className="hd-asset-thumb" />}
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <input
                      className="hd-asset-input"
                      value={r.label}
                      maxLength={80}
                      placeholder="Label"
                      disabled={uploading}
                      onChange={(e) => setPending((p) => p && p.map((x) => (x.key === r.key ? { ...x, label: e.target.value } : x)))}
                    />
                    <span className="hd-tile-sub">
                      {r.error
                        ? <span style={{ color: '#F4636F' }}>{r.error}</span>
                        : r.compressed?.kind === 'video'
                          ? `Video ${r.compressed.width}×${r.compressed.height} · ${fmtDuration(r.compressed.duration)}${r.compressed.trimmed ? ` (cut to the first ${MAX_VIDEO_SECONDS} s)` : ''} · ${formatBytes(r.compressed.originalBytes)} → ${formatBytes(r.compressed.blob.size)}${r.progress !== undefined ? ` · uploading ${Math.round(r.progress * 100)} %` : ''}`
                          : r.compressed
                            ? `${r.compressed.width}×${r.compressed.height} · ${formatBytes(r.compressed.originalBytes)} → ${formatBytes(r.compressed.blob.size)}`
                            : `Compressing ${r.name}…${r.progress !== undefined ? ` ${Math.round(r.progress * 100)} %` : ''}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="hd-tile-copy"
                    title="Leave this one out"
                    disabled={uploading}
                    onClick={() => setPending((p) => {
                      const next = p ? p.filter((x) => x.key !== r.key) : null;
                      if (r.preview) URL.revokeObjectURL(r.preview);
                      return next && next.length ? next : null;
                    })}
                  >
                    <FaTrash />
                  </button>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <button className="hd-data-link-btn" onClick={closePending} disabled={uploading}>CANCEL</button>
              <button
                className="hd-data-link-btn"
                onClick={() => uploadPending()}
                disabled={uploading || !pending.some((r) => r.compressed) || pending.some((r) => !r.compressed && !r.error)}
                style={{ borderColor: '#E11D2E' }}
              >
                {uploading ? 'UPLOADING…' : `ADD ${pending.filter((r) => r.compressed).length}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AssetsGroup;
