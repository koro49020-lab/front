// ASSETS page → "Other accounts" (admins only; the backend checks isAdmin on
// GET /tournaments/assets/shared). Every other account's tournament assets
// and backgrounds, under the owner's name and the tournament's name. Read-only
// for the owner's list: an admin can look, COPY LINK / OPEN, or ADD an asset
// to one of their OWN tournaments (or use a background there). The copy is a
// new entry pointing at the same Cloudinary file, so nothing is re-uploaded
// and deleting it later never touches the owner's asset.
import React, { useEffect, useMemo, useState } from 'react';
import { FaChevronDown, FaChevronRight, FaSearch } from 'react-icons/fa';
import api from '../login/api.tsx';
import AssetThumb from './AssetThumb';
import SceneBackground from './SceneBackground.tsx';
import {
  type HudAsset, MAX_ASSETS, assetCategory, backgroundFromAsset, assetKind, assetLink, backgroundLink, formatBytes, newAssetId, saveAssets,
} from './hudAssets.ts';
import type { InfoBackground } from './overlayInfo.ts';
import type { TournamentAssets } from './AssetsPage';

export interface SharedTournamentAssets extends TournamentAssets {
  ownerId: string;
  ownerName: string;
  ownerRole: 'admin' | 'sub-admin' | 'user';
}

/** Search over asset name, category, tournament name and owner name; '' owner = everyone. */
export function filterShared(list: SharedTournamentAssets[], ownerId: string, query: string): SharedTournamentAssets[] {
  const q = query.trim().toLowerCase();
  return list
    .filter((t) => !ownerId || t.ownerId === ownerId)
    .map((t) => {
      if (!q || t.tournamentName.toLowerCase().includes(q) || t.ownerName.toLowerCase().includes(q)) return t;
      const assets = t.assets.filter((a) => a.label.toLowerCase().includes(q) || assetCategory(a).toLowerCase().includes(q));
      return assets.length ? { ...t, assets, overlayBackground: null } : null;
    })
    .filter((t): t is SharedTournamentAssets => !!t);
}

/** The copy that goes into the admin's own tournament: same file, new id. */
export const copyOf = (a: HudAsset): HudAsset => ({ ...a, id: newAssetId() });

const CSS = `
.sa-owner { margin: 26px 0 10px; display: flex; align-items: baseline; gap: 10px; }
.sa-owner-name { font-family: 'Space Grotesk', sans-serif; font-size: 20px; font-weight: 700; }
.sa-role { font-family: 'JetBrains Mono', monospace; font-size: 10px; letter-spacing: .16em; padding: 2px 6px; border: 1px solid rgba(255,255,255,.18); color: #93959C; text-transform: uppercase; }
.sa-role.admin { color: #E11D2E; border-color: #E11D2E; }
.sa-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px; margin-top: 12px; }
.sa-tile { background: #14161C; border: 1px solid rgba(255,255,255,.08); display: flex; flex-direction: column; }
.sa-thumb { width: 100%; aspect-ratio: 16 / 10; object-fit: contain; display: block;
  background: repeating-conic-gradient(#1c1f26 0% 25%, #16181e 0% 50%) 0 0 / 14px 14px; }
.sa-meta { padding: 8px 10px 4px; min-width: 0; }
.sa-label { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sa-sub { font-family: 'JetBrains Mono', monospace; font-size: 10px; color: #93959C; margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sa-actions { display: flex; flex-wrap: wrap; gap: 4px; padding: 6px 10px 10px; }
.sa-actions .as-btn { padding: 4px 7px; font-size: 10px; }
.as-btn.sa-add { border-color: #E11D2E; color: #E11D2E; }
.as-btn:disabled { opacity: .45; cursor: default; }
.as-btn.sa-bg.on { background: #4ADE80; border-color: #4ADE80; color: #0B0C10; opacity: 1; }
.sa-note { font-size: 10px; padding: 0 10px 8px; }
.sa-target { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #93959C; }
`;

const errText = (e: any) => e?.response?.data?.message || e?.response?.data?.error || e?.message || 'Something went wrong';
type Note = { ok: boolean; text: string };

const SharedAssets: React.FC<{
  /** The admin's own tournaments (from /tournaments/assets/all), where copies go. */
  mine: TournamentAssets[];
  onAssetsSaved: (tournamentId: string, assets: HudAsset[]) => void;
  onBackgroundSaved: (tournamentId: string, bg: InfoBackground) => void;
}> = ({ mine, onAssetsSaved, onBackgroundSaved }) => {
  const [list, setList] = useState<SharedTournamentAssets[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [target, setTarget] = useState('');
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, Note>>({});

  useEffect(() => {
    let alive = true;
    api.get('/tournaments/assets/shared')
      .then((r) => { if (alive) setList(Array.isArray(r.data?.tournaments) ? r.data.tournaments : []); })
      .catch((e) => { if (alive) setError(e?.response?.status === 403 ? 'Only admins can see other accounts\u2019 assets.' : errText(e)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!target && mine.length) setTarget(mine[0].tournamentId);
  }, [mine, target]);

  const owners = useMemo(() => {
    const m = new Map<string, { id: string; name: string; role: string; count: number }>();
    for (const t of list) {
      const o = m.get(t.ownerId) || { id: t.ownerId, name: t.ownerName, role: t.ownerRole, count: 0 };
      o.count += t.assets.length + (t.overlayBackground ? 1 : 0);
      m.set(t.ownerId, o);
    }
    return Array.from(m.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [list]);
  const shown = useMemo(() => filterShared(list, ownerId, query), [list, ownerId, query]);
  const byOwner = useMemo(() => {
    const m = new Map<string, SharedTournamentAssets[]>();
    for (const t of shown) m.set(t.ownerId, [...(m.get(t.ownerId) || []), t]);
    return Array.from(m.entries()).sort((a, b) => a[1][0].ownerName.localeCompare(b[1][0].ownerName));
  }, [shown]);

  const targetT = mine.find((t) => t.tournamentId === target) || null;
  const note = (key: string, n: Note) => setNotes((s) => ({ ...s, [key]: n }));

  const copy = async (key: string, link: string) => {
    try { await navigator.clipboard.writeText(link); note(key, { ok: true, text: 'Link copied.' }); }
    catch { note(key, { ok: false, text: 'Clipboard blocked: use OPEN.' }); }
  };

  const addAsset = async (key: string, a: HudAsset) => {
    if (!targetT) { note(key, { ok: false, text: 'Create a tournament of your own first.' }); return; }
    if (targetT.assets.some((x) => x.url === a.url)) { note(key, { ok: true, text: `Already in ${targetT.tournamentName}.` }); return; }
    if (targetT.assets.length >= MAX_ASSETS) { note(key, { ok: false, text: `${targetT.tournamentName} is full (${MAX_ASSETS}).` }); return; }
    setBusy(key);
    try {
      const saved = await saveAssets(targetT.tournamentId, [...targetT.assets, copyOf(a)]);
      onAssetsSaved(targetT.tournamentId, saved);
      note(key, { ok: true, text: `Added to ${targetT.tournamentName}.` });
    } catch (e) {
      note(key, { ok: false, text: `Not added: ${errText(e)}` });
    } finally { setBusy(null); }
  };

  const applyBackground = async (key: string, bg: InfoBackground) => {
    if (!targetT) { note(key, { ok: false, text: 'Create a tournament of your own first.' }); return; }
    setBusy(key);
    try {
      await api.put(`/tournaments/${targetT.tournamentId}`, { overlayBackground: bg });
      onBackgroundSaved(targetT.tournamentId, bg);
      note(key, { ok: true, text: `Now the background of ${targetT.tournamentName}.` });
    } catch (e) {
      note(key, { ok: false, text: `Not saved: ${errText(e)}` });
    } finally { setBusy(null); }
  };

  const toggle = (id: string) => setClosed((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const total = list.reduce((s, t) => s + t.assets.length, 0);

  return (
    <>
      <style>{CSS}</style>
      <p className="as-sub">
        {loading ? 'Loading…' : `${total} asset${total === 1 ? '' : 's'} from ${owners.length} other account${owners.length === 1 ? '' : 's'}. Look at them, copy their links, or add one to your own tournament. The owners\u2019 lists are not changed.`}
      </p>
      <div className="as-bar">
        <label className="as-search">
          <FaSearch size={12} color="#93959C" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, category, tournament or account" />
        </label>
        <select className="as-select" value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
          <option value="">All accounts</option>
          {owners.map((o) => <option key={o.id} value={o.id}>{o.name} ({o.role}) · {o.count}</option>)}
        </select>
        <label className="sa-target">
          ADD TO
          <select className="as-select" value={target} onChange={(e) => setTarget(e.target.value)} disabled={!mine.length}>
            {!mine.length && <option value="">No tournament of your own</option>}
            {mine.map((t) => <option key={t.tournamentId} value={t.tournamentId}>{t.tournamentName || 'Untitled tournament'} ({t.assets.length})</option>)}
          </select>
        </label>
      </div>

      {error && <div className="as-empty">{error}</div>}
      {!loading && !error && shown.length === 0 && (
        <div className="as-empty">{list.length === 0 ? 'No other account has assets yet.' : 'No assets match.'}</div>
      )}

      {byOwner.map(([oid, ts]) => (
        <div key={oid}>
          <div className="sa-owner">
            <span className="sa-owner-name">{ts[0].ownerName}</span>
            <span className={`sa-role ${ts[0].ownerRole === 'admin' ? 'admin' : ''}`}>{ts[0].ownerRole}</span>
          </div>
          {ts.map((t) => {
            const open = !closed.has(t.tournamentId);
            const bg = t.overlayBackground || null;
            const bgKey = `${t.tournamentId}:bg`;
            return (
              <section key={t.tournamentId} className="as-section">
                <div className="as-section-hdr" onClick={() => toggle(t.tournamentId)}>
                  {open ? <FaChevronDown size={11} color="#93959C" /> : <FaChevronRight size={11} color="#93959C" />}
                  <span className="as-section-name">{t.tournamentName || 'Untitled tournament'}</span>
                  <span className="as-count">
                    {t.assets.length} ASSET{t.assets.length === 1 ? '' : 'S'}{bg ? ` · ${bg.kind === 'video' ? 'VIDEO' : 'PICTURE'} BACKGROUND` : ''}
                  </span>
                </div>
                {open && (
                  <div className="as-body">
                    <div className="sa-grid">
                      {bg && (
                        <div className="sa-tile">
                          <div className="sa-thumb" style={{ position: 'relative', overflow: 'hidden' }}><SceneBackground background={bg} /></div>
                          <div className="sa-meta">
                            <div className="sa-label">Background</div>
                            <div className="sa-sub">{bg.kind === 'video' ? 'VIDEO' : 'PICTURE'} · {bg.w}×{bg.h}</div>
                          </div>
                          <div className="sa-actions">
                            <button className="as-btn" onClick={() => copy(bgKey, backgroundLink(bg))}>COPY LINK</button>
                            <button className="as-btn" onClick={() => window.open(backgroundLink(bg), '_blank')}>OPEN</button>
                            <button className="as-btn sa-add" disabled={busy === bgKey || !targetT || targetT.overlayBackground?.url === bg.url} onClick={() => applyBackground(bgKey, bg)}>{targetT?.overlayBackground?.url === bg.url ? '\u2713 YOUR BACKGROUND' : 'USE AS BACKGROUND'}</button>
                          </div>
                          {notes[bgKey] && <div className="sa-note" style={{ color: notes[bgKey].ok ? '#4ADE80' : '#F4636F' }}>{notes[bgKey].text}</div>}
                        </div>
                      )}
                      {t.assets.map((a) => {
                        const key = `${t.tournamentId}:${a.id}`;
                        return (
                          <div key={key} className="sa-tile">
                            <AssetThumb asset={a} size={240} className="sa-thumb" />
                            <div className="sa-meta">
                              <div className="sa-label" title={a.label}>{a.label}</div>
                              <div className="sa-sub">{assetCategory(a)} · {assetKind(a) === 'video' ? 'VIDEO' : `${a.w}×${a.h}`}{a.bytes ? ` · ${formatBytes(a.bytes)}` : ''}</div>
                            </div>
                            <div className="sa-actions">
                              <button className="as-btn" onClick={() => copy(key, assetLink(a))}>COPY LINK</button>
                              <button className="as-btn" onClick={() => window.open(assetLink(a), '_blank')}>OPEN</button>
                              <button className="as-btn sa-add" disabled={busy === key || !targetT} onClick={() => addAsset(key, a)}>ADD</button>
                              {(() => {
                                const on = !!targetT && targetT.overlayBackground?.url === a.url;
                                return (
                                  <button
                                    className={`as-btn sa-bg${on ? ' on' : ''}`}
                                    aria-pressed={on}
                                    disabled={busy === key || !targetT || on}
                                    title={on ? `Already the background of ${targetT?.tournamentName}` : 'Tick to make this the background of the tournament picked in ADD TO'}
                                    onClick={() => applyBackground(key, backgroundFromAsset(a, targetT?.overlayBackground) as InfoBackground)}
                                  >
                                    {on ? '\u2713 BG' : '\u2610 BG'}
                                  </button>
                                );
                              })()}
                            </div>
                            {notes[key] && <div className="sa-note" style={{ color: notes[key].ok ? '#4ADE80' : '#F4636F' }}>{notes[key].text}</div>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ))}
    </>
  );
};

export default SharedAssets;
