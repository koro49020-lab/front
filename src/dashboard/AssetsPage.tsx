// Navbar "ASSETS" page: every tournament's HUD assets and overlay background,
// under the tournament's name, with the same add / rename / delete /
// category tools as HUD → Assets (the AssetsGroup component itself). One
// GET /tournaments/assets/all when the page opens; saves are the usual
// PUT /tournaments/:id/assets and PUT /tournaments/:id (background) on each
// change. Pictures and videos load from Cloudinary, not from the backend.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FaChevronDown, FaChevronRight, FaSearch } from 'react-icons/fa';
import api from '../login/api.tsx';
import Navbar from './Navbar';
import AssetsGroup from './AssetsGroup';
import OverlayBackgroundPicker from './OverlayBackgroundPicker';
import SceneBackground from './SceneBackground.tsx';
import { type HudAsset, assetCategory, backgroundLink, backgroundFromAsset } from './hudAssets.ts';
import type { InfoBackground } from './overlayInfo.ts';
import SharedAssets from './SharedAssets';

/** Admins get the "Other accounts" tab (the server checks isAdmin again). */
const storedIsAdmin = () => {
  try { return !!JSON.parse(localStorage.getItem('user') || 'null')?.isAdmin; } catch { return false; }
};

export interface TournamentAssets {
  tournamentId: string;
  tournamentName: string;
  assets: HudAsset[];
  overlayBackground?: InfoBackground | null;
}

/** A tournament with no background and no assets is hidden (until revealed). */
export const hasContent = (t: TournamentAssets) => t.assets.length > 0 || !!t.overlayBackground;

/**
 * Which tournaments to show: only those with a background or assets (or
 * picked in "Add to another tournament", `revealed`), then one tournament
 * ('' = all) and a search over asset name, category and tournament name. A
 * tournament whose name matches the search stays whole, others only if an
 * asset matches.
 */
export function filterAssets(
  list: TournamentAssets[], tournamentId: string, query: string, revealed: ReadonlySet<string> = new Set(),
): TournamentAssets[] {
  const q = query.trim().toLowerCase();
  return list
    .filter((t) => hasContent(t) || revealed.has(t.tournamentId))
    .filter((t) => !tournamentId || t.tournamentId === tournamentId)
    .filter((t) => !q || t.tournamentName.toLowerCase().includes(q)
      || t.assets.some((a) => a.label.toLowerCase().includes(q) || assetCategory(a).toLowerCase().includes(q)));
}

const STYLES = `
@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;700&display=swap');
.as-root, .as-root * { box-sizing: border-box; }
.as-root { min-height: 100vh; background: #0B0C10; color: #F2F3F5; font-family: 'Inter', ui-sans-serif, system-ui, sans-serif; }
.as-page { max-width: 1280px; margin: 0 auto; padding: 28px 24px 60px; }
.as-eyebrow { display: inline-flex; align-items: center; gap: 8px; font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #93959C; letter-spacing: 0.22em; text-transform: uppercase; }
.as-dot { width: 6px; height: 6px; background: #E11D2E; }
.as-title { font-family: 'Space Grotesk', sans-serif; font-size: 30px; font-weight: 700; margin: 8px 0 4px; }
.as-sub { color: #93959C; font-size: 13px; margin: 0 0 20px; }
.as-bar { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 22px; }
.as-search { flex: 1; min-width: 220px; display: flex; align-items: center; gap: 8px; background: #14161C; border: 1px solid rgba(255,255,255,0.1); padding: 0 12px; }
.as-search input { flex: 1; background: transparent; border: 0; outline: 0; color: inherit; padding: 10px 0; font-size: 13px; }
.as-select { background: #14161C; border: 1px solid rgba(255,255,255,0.1); color: inherit; padding: 9px 12px; font-size: 13px; min-width: 220px; }
.as-section { margin-bottom: 18px; background: #111317; border: 1px solid rgba(255,255,255,0.08); }
.as-section-hdr { display: flex; align-items: center; gap: 10px; padding: 12px 16px; cursor: pointer; user-select: none; }
.as-section-hdr:hover .as-section-name { color: #E11D2E; }
.as-section-name { font-family: 'Space Grotesk', sans-serif; font-size: 18px; font-weight: 700; }
.as-count { font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #93959C; }
.as-body { padding: 4px 16px 16px; border-top: 1px solid rgba(255,255,255,0.06); }
.as-bg { display: flex; gap: 14px; align-items: flex-start; flex-wrap: wrap; margin: 12px 0 18px; }
.as-bg-label { font-family: 'Space Grotesk', sans-serif; font-size: 13px; font-weight: 700; text-transform: uppercase; }
.as-bg-preview { width: 192px; aspect-ratio: 16 / 9; position: relative; overflow: hidden; border: 1px solid #24262B;
  background: repeating-conic-gradient(#1c1f26 0% 25%, #16181e 0% 50%) 0 0 / 16px 16px; }
.as-bg-none { display: flex; align-items: center; justify-content: center; height: 100%; color: #55565C; font-size: 11px; }
.as-btn { background: transparent; color: #F2F3F5; border: 1px solid rgba(255,255,255,0.14); padding: 6px 10px; font-size: 11px; font-family: 'JetBrains Mono', monospace; cursor: pointer; }
.as-btn:hover { border-color: #E11D2E; color: #E11D2E; }
.as-bg-picker { flex: 1; min-width: 280px; max-width: 560px; }
.as-msg { font-size: 11px; margin-top: 6px; }
.as-empty { color: #93959C; font-size: 13px; padding: 40px 0; text-align: center; }
.as-tabs { display: flex; gap: 0; margin: 4px 0 18px; border-bottom: 1px solid rgba(255,255,255,0.1); }
.as-tab { background: transparent; border: 0; border-bottom: 2px solid transparent; color: #93959C; padding: 10px 16px; margin-bottom: -1px;
  font-family: 'JetBrains Mono', monospace; font-size: 12px; letter-spacing: .12em; cursor: pointer; }
.as-tab:hover { color: #F2F3F5; }
.as-tab.on { color: #F2F3F5; border-bottom-color: #E11D2E; }
`;

const errText = (e: any) => e?.response?.data?.message || e?.response?.data?.error || e?.message || 'Something went wrong';

const BackgroundRow: React.FC<{
  t: TournamentAssets;
  onSaved: (bg: InfoBackground | null) => void;
}> = ({ t, onSaved }) => {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const bg = t.overlayBackground || null;

  const copyLink = async () => {
    if (!bg) return;
    try {
      await navigator.clipboard.writeText(backgroundLink(bg));
      setMsg({ ok: true, text: 'Link copied. Paste it into an OBS Browser Source (1920×1080).' });
    } catch {
      setMsg({ ok: false, text: 'The clipboard is blocked: use OPEN and copy the address instead.' });
    }
  };

  const save = async (next: InfoBackground | null) => {
    setMsg(null);
    try {
      await api.put(`/tournaments/${t.tournamentId}`, { overlayBackground: next });
      onSaved(next);
      setMsg({ ok: true, text: next ? 'Background saved.' : 'Background removed.' });
    } catch (e) {
      setMsg({ ok: false, text: `Not saved: ${errText(e)}` });
    }
  };

  return (
    <div className="as-bg">
      <div>
        <div className="as-bg-label" style={{ marginBottom: 6 }}>Background</div>
        <div className="as-bg-preview">
          {bg ? <SceneBackground background={bg} /> : <div className="as-bg-none">No background</div>}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6, maxWidth: 260 }}>
          <button className="as-btn" onClick={() => setOpen((o) => !o)}>{open ? 'CLOSE' : bg ? 'CHANGE' : 'ADD'}</button>
          {bg && <button className="as-btn" onClick={copyLink}>COPY LINK</button>}
          {bg && <button className="as-btn" onClick={() => window.open(backgroundLink(bg), '_blank')}>OPEN</button>}
          {bg && <button className="as-btn" onClick={() => save(null)}>REMOVE</button>}
        </div>
        {bg && <div className="as-msg" style={{ color: '#93959C' }}>{bg.kind === 'video' ? 'Video' : 'Picture'} · {bg.w}×{bg.h}</div>}
        {msg && <div className="as-msg" style={{ color: msg.ok ? '#4ADE80' : '#F4636F' }}>{msg.text}</div>}
      </div>
      {open && (
        <div className="as-bg-picker">
          <OverlayBackgroundPicker
            value={bg}
            onChange={save}
            tournamentId={t.tournamentId}
            knownAssets={t.assets}
          />
        </div>
      )}
    </div>
  );
};

const AssetsPage: React.FC = () => {
  const [list, setList] = useState<TournamentAssets[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tournamentId, setTournamentId] = useState('');
  const [query, setQuery] = useState('');
  // Collapsed tournaments (all open by default).
  const [closed, setClosed] = useState<Set<string>>(new Set());
  // Empty tournaments opened with "Add to another tournament" (this visit only).
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [isAdmin] = useState(storedIsAdmin);
  // BG tick on an asset: the tournament whose background is being saved, and the last result per tournament.
  const [bgBusy, setBgBusy] = useState<string | null>(null);
  const [bgMsg, setBgMsg] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [tab, setTab] = useState<'mine' | 'others'>('mine');

  useEffect(() => {
    let alive = true;
    api.get('/tournaments/assets/all')
      .then((r) => { if (alive) setList(Array.isArray(r.data?.tournaments) ? r.data.tournaments : []); })
      .catch((e) => { if (alive) setError(errText(e) || 'Could not load assets'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const patch = useCallback((id: string, change: Partial<TournamentAssets>) => {
    setList((l) => l.map((t) => (t.tournamentId === id ? { ...t, ...change } : t)));
    // Stays on screen this visit even if its last asset / background goes.
    setRevealed((r) => (r.has(id) ? r : new Set(r).add(id)));
  }, []);

  // Ticking an asset makes it the background; ticking the ticked one removes the background.
  const toggleBackground = useCallback(async (t: TournamentAssets, a: HudAsset) => {
    const next = t.overlayBackground?.url === a.url ? null : (backgroundFromAsset(a, t.overlayBackground) as InfoBackground);
    setBgBusy(t.tournamentId);
    try {
      await api.put(`/tournaments/${t.tournamentId}`, { overlayBackground: next });
      patch(t.tournamentId, { overlayBackground: next });
      setBgMsg((m) => ({ ...m, [t.tournamentId]: { ok: true, text: next ? `"${a.label}" is now the background.` : 'Background removed.' } }));
    } catch (e) {
      setBgMsg((m) => ({ ...m, [t.tournamentId]: { ok: false, text: `Background not saved: ${errText(e)}` } }));
    } finally {
      setBgBusy(null);
    }
  }, [patch]);

  const shown = useMemo(() => filterAssets(list, tournamentId, query, revealed), [list, tournamentId, query, revealed]);
  const visible = useMemo(() => list.filter((t) => hasContent(t) || revealed.has(t.tournamentId)), [list, revealed]);
  const hidden = useMemo(() => list.filter((t) => !hasContent(t) && !revealed.has(t.tournamentId)), [list, revealed]);
  const total = list.reduce((s, t) => s + t.assets.length, 0);
  // A search that only matched the tournament's name shows all its assets.
  const filterFor = (t: TournamentAssets) => (t.tournamentName.toLowerCase().includes(query.trim().toLowerCase()) ? '' : query);

  const toggle = (id: string) => setClosed((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  return (
    <>
      <style>{STYLES}</style>
      <div className="as-root">
        <Navbar active="assets" brandText="ASSETS" />
        <div className="as-page">
          <div className="as-eyebrow"><span className="as-dot" /> All tournaments</div>
          <h1 className="as-title">Assets</h1>
          {isAdmin && (
            <div className="as-tabs">
              <button className={`as-tab ${tab === 'mine' ? 'on' : ''}`} onClick={() => setTab('mine')}>MY ASSETS</button>
              <button className={`as-tab ${tab === 'others' ? 'on' : ''}`} onClick={() => setTab('others')}>OTHER ACCOUNTS</button>
            </div>
          )}
          {isAdmin && tab === 'others' ? (
            <SharedAssets
              mine={list}
              onAssetsSaved={(id, assets) => patch(id, { assets })}
              onBackgroundSaved={(id, bg) => patch(id, { overlayBackground: bg })}
            />
          ) : (<>
          <p className="as-sub">
            {loading
              ? 'Loading…'
              : `${total} asset${total === 1 ? '' : 's'} in ${visible.length} tournament${visible.length === 1 ? '' : 's'}. Add, rename, delete or regroup them here, and set each tournament's background. Tournaments with no background and no assets are hidden.`}
          </p>

          <div className="as-bar">
            <label className="as-search">
              <FaSearch size={12} color="#93959C" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, category or tournament" />
            </label>
            <select className="as-select" value={tournamentId} onChange={(e) => setTournamentId(e.target.value)}>
              <option value="">All tournaments</option>
              {visible.map((t) => (
                <option key={t.tournamentId} value={t.tournamentId}>{t.tournamentName} ({t.assets.length})</option>
              ))}
            </select>
            {hidden.length > 0 && (
              <select
                className="as-select"
                value=""
                title="Tournaments with no background and no assets are hidden; pick one to add to it"
                onChange={(e) => {
                  const id = e.target.value;
                  if (!id) return;
                  setRevealed((r) => new Set(r).add(id));
                  setClosed((c) => { const n = new Set(c); n.delete(id); return n; });
                  setTournamentId(id);
                  setQuery('');
                }}
              >
                <option value="">+ Add to another tournament…</option>
                {hidden.map((t) => (
                  <option key={t.tournamentId} value={t.tournamentId}>{t.tournamentName}</option>
                ))}
              </select>
            )}
          </div>

          {error && <div className="as-empty">{error}</div>}
          {!loading && !error && shown.length === 0 && (
            <div className="as-empty">{list.length === 0 ? 'Create a tournament first, then add its assets here.' : visible.length === 0 ? 'No tournament has a background or assets yet. Use "+ Add to another tournament" above, or set a background in the tournament form.' : 'No assets match.'}</div>
          )}

          {shown.map((t) => {
            const open = !closed.has(t.tournamentId);
            return (
              <section key={t.tournamentId} className="as-section">
                <div className="as-section-hdr" onClick={() => toggle(t.tournamentId)}>
                  {open ? <FaChevronDown size={11} color="#93959C" /> : <FaChevronRight size={11} color="#93959C" />}
                  <span className="as-section-name">{t.tournamentName || 'Untitled tournament'}</span>
                  <span className="as-count">
                    {t.assets.length} ASSET{t.assets.length === 1 ? '' : 'S'}{t.overlayBackground ? ` · ${t.overlayBackground.kind === 'video' ? 'VIDEO' : 'PICTURE'} BACKGROUND` : ''}
                  </span>
                </div>
                {open && (
                  <div className="as-body">
                    <BackgroundRow t={t} onSaved={(bg) => patch(t.tournamentId, { overlayBackground: bg })} />
                    {t.assets.length > 0 && (
                      <div className="as-msg" style={{ color: bgMsg[t.tournamentId] ? (bgMsg[t.tournamentId].ok ? '#4ADE80' : '#F4636F') : '#93959C', margin: '0 0 6px' }}>
                        {bgMsg[t.tournamentId]?.text || 'Tick BG on any asset to make it this tournament\u2019s background.'}
                      </div>
                    )}
                    <AssetsGroup
                      tournamentId={t.tournamentId}
                      initial={t.assets}
                      filter={filterFor(t)}
                      onSaved={(assets) => patch(t.tournamentId, { assets })}
                      backgroundUrl={t.overlayBackground?.url || null}
                      onToggleBackground={(a) => toggleBackground(t, a)}
                      backgroundBusy={bgBusy === t.tournamentId}
                    />
                  </div>
                )}
              </section>
            );
          })}
          </>)}
        </div>
      </div>
    </>
  );
};

export default AssetsPage;
