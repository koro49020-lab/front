// DisplayHud "OBS scenes": plan which overlay goes into which OBS scene with
// which theme, kept per tournament on the server, and download the OBS Lua
// script that builds those scenes and browser sources (see obsScript.ts).

import React, { useEffect, useMemo, useRef, useState } from 'react';
import api from '../login/api';
import { buildObsLuaScript, buildScriptPlan, ObsScene, ObsSceneItem } from './obsScript';

export interface ObsPickGroup {
  id: string;
  label: string;
  views: { key: string; label: string; themes?: string[] }[];
  /** Observer panels look the same in every theme. */
  themeless?: boolean;
}

interface Props {
  tournamentId: string;
  tournamentName: string;
  groups: ObsPickGroup[];
  themes: string[];
  defaultTheme: string;
  permanentOn: boolean;
  linkOf: (item: ObsSceneItem) => string | null;
  onClose: () => void;
}

type SaveState = 'loading' | 'idle' | 'saving' | 'saved' | 'error';
const SAVE_DELAY_MS = 700;

const nextName = (scenes: ObsScene[], base: string) => {
  const taken = new Set(scenes.map((s) => s.name.toLowerCase()));
  for (let n = 1; ; n++) {
    const name = `${base} ${n}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
};

const ObsScenesModal: React.FC<Props> = ({ tournamentId, tournamentName, groups, themes, defaultTheme, permanentOn, linkOf, onClose }) => {
  const [scenes, setScenes] = useState<ObsScene[]>([]);
  const [save, setSave] = useState<SaveState>('loading');
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set()); // `${groupId}:${viewKey}`
  const [pickTheme, setPickTheme] = useState(defaultTheme);
  const [pickScene, setPickScene] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);
  const loaded = useRef(false);
  const timer = useRef<number | null>(null);

  // Load this tournament's plan.
  useEffect(() => {
    let alive = true;
    loaded.current = false;
    setSave('loading');
    api.get(`/tournaments/${tournamentId}/obs-scenes`)
      .then((r) => {
        if (!alive) return;
        const list: ObsScene[] = Array.isArray(r.data?.scenes) ? r.data.scenes : [];
        setScenes(list.length ? list : [{ name: 'Game 1', items: [] }]);
        setSave('idle');
        loaded.current = true;
      })
      .catch((err) => {
        if (!alive) return;
        setError(`Could not load the saved scenes: ${err?.response?.data?.message || err?.message || 'error'}`);
        setSave('error');
      });
    return () => { alive = false; };
  }, [tournamentId]);

  // Every change is saved shortly after, so the plan is never lost.
  useEffect(() => {
    if (!loaded.current) return;
    if (timer.current) window.clearTimeout(timer.current);
    setSave('saving');
    timer.current = window.setTimeout(() => {
      api.put(`/tournaments/${tournamentId}/obs-scenes`, { scenes })
        .then(() => { setSave('saved'); setError(null); })
        .catch((err) => {
          setSave('error');
          setError(`Not saved: ${err?.response?.data?.message || err?.message || 'error'}`);
        });
    }, SAVE_DELAY_MS);
    return () => { if (timer.current) window.clearTimeout(timer.current); };
  }, [scenes, tournamentId]);

  useEffect(() => {
    if (!scenes.some((s) => s.name === pickScene)) setPickScene(scenes[0]?.name || '');
  }, [scenes, pickScene]);

  const labelOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const g of groups) for (const v of g.views) m.set(`${g.id}:${v.key}`, v.label);
    return m;
  }, [groups]);
  const themelessGroups = useMemo(() => new Set(groups.filter((g) => g.themeless).map((g) => g.id)), [groups]);

  const viewWorksIn = (v: { themes?: string[] }, theme: string) => !v.themes || v.themes.includes(theme);

  const togglePick = (id: string) => setPicked((p) => {
    const n = new Set(p);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  const addPicked = () => {
    if (!pickScene || picked.size === 0) return;
    setScenes((list) => list.map((s) => {
      if (s.name !== pickScene) return s;
      const items = [...s.items];
      for (const id of Array.from(picked)) {
        const [groupId, viewKey] = id.split(':');
        const theme = themelessGroups.has(groupId) ? '' : pickTheme;
        if (items.some((it) => it.groupId === groupId && it.viewKey === viewKey && it.theme === theme)) continue;
        items.push({ groupId, viewKey, theme, label: labelOf.get(id) || viewKey });
      }
      return { ...s, items };
    }));
    setPicked(new Set());
  };

  const addScene = (base: string) => {
    const name = nextName(scenes, base);
    setScenes([...scenes, { name, items: [] }]);
    setPickScene(name);
  };

  const renameScene = (i: number, name: string) => setScenes((list) => list.map((s, j) => (j === i ? { ...s, name } : s)));
  const removeScene = (i: number) => setScenes((list) => list.filter((_, j) => j !== i));
  const setItemTheme = (si: number, ii: number, theme: string) =>
    setScenes((list) => list.map((s, j) => (j !== si ? s : { ...s, items: s.items.map((it, k) => (k === ii ? { ...it, theme } : it)) })));
  const removeItem = (si: number, ii: number) =>
    setScenes((list) => list.map((s, j) => (j !== si ? s : { ...s, items: s.items.filter((_, k) => k !== ii) })));

  const nameClash = useMemo(() => {
    const seen = new Set<string>();
    for (const s of scenes) {
      const k = s.name.trim().toLowerCase();
      if (!k || seen.has(k)) return true;
      seen.add(k);
    }
    return false;
  }, [scenes]);

  const scriptPlan = useMemo(() => buildScriptPlan(scenes, linkOf), [scenes, linkOf]);
  const overlayCount = scriptPlan.scenes.reduce((n, s) => n + s.sources.length, 0);

  const download = () => {
    const lua = buildObsLuaScript(scriptPlan.scenes, { title: tournamentName || 'Tournament' });
    const blob = new Blob([lua], { type: 'text/x-lua' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const safe = (tournamentName || 'tournament').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'tournament';
    a.download = `scoresync-obs-${safe}.lua`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  const planLink = `${window.location.origin}/displayhud?obsScenes=${tournamentId}`;
  const copyPlanLink = async () => {
    try {
      await navigator.clipboard.writeText(planLink);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 1500);
    } catch { /* clipboard blocked: the link is shown below */ }
  };

  const saveLabel = save === 'loading' ? 'Loading…' : save === 'saving' ? 'Saving…' : save === 'saved' ? 'Saved' : save === 'error' ? 'Not saved' : '';

  return (
    <div className="hd-modal-backdrop" onClick={onClose}>
      <div className="hd-modal-card" style={{ maxWidth: 980 }} onClick={(e) => e.stopPropagation()}>
        <div className="hd-modal-hdr">
          <span className="hd-modal-title">OBS scenes — {tournamentName || 'tournament'}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 11, color: save === 'error' ? '#E11D2E' : '#93959C' }}>{saveLabel}</span>
            <button className="hd-modal-close" onClick={onClose}>&times;</button>
          </span>
        </div>
        <div className="hd-modal-sub">
          Pick overlays, choose their scene and theme, then download the script. In OBS: Tools → Scripts → + → this file → “Apply ScoreSync scenes”.
          Run it again after any change: sources already showing the same overlay are updated, never duplicated. This plan is saved for this tournament.
          {!permanentOn && (
            <> <strong style={{ color: '#F4A8AE' }}>Permanent links are off</strong>, so the script uses this round’s links: turn them on to never re-run it when the round changes.</>
          )}
        </div>
        {error && <div className="hd-modal-json-error">{error}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 1fr) minmax(300px, 1.3fr)', gap: 20 }}>
          <div>
            <div className="hd-modal-section-title">1. Pick overlays</div>
            <div className="hd-rot-pool" style={{ maxHeight: 360, overflowY: 'auto' }}>
              {groups.map((g) => {
                const views = g.views.filter((v) => g.themeless || viewWorksIn(v, pickTheme));
                if (!views.length) return null;
                return (
                  <div key={g.id}>
                    <div className="hd-rot-pool-group">{g.label}</div>
                    {views.map((v) => {
                      const id = `${g.id}:${v.key}`;
                      const on = picked.has(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          className="hd-rot-chip"
                          style={on ? { borderColor: '#E11D2E', color: '#F4F2EE', background: 'rgba(225,29,46,0.15)' } : undefined}
                          onClick={() => togglePick(id)}
                        >
                          {on ? '✓ ' : ''}{v.label}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
            <div className="hd-modal-section-title" style={{ marginTop: 12 }}>2. Theme and scene</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <select className="hd-info-select" value={pickTheme} onChange={(e) => setPickTheme(e.target.value)}>
                {themes.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <select className="hd-info-select" value={pickScene} onChange={(e) => setPickScene(e.target.value)}>
                {scenes.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
              </select>
              <button type="button" className="hd-modal-copy-btn" disabled={!picked.size || !pickScene} onClick={addPicked}>
                Add {picked.size || ''} to scene
              </button>
            </div>
          </div>

          <div>
            <div className="hd-modal-section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ flex: 1 }}>Scenes</span>
              <button type="button" className="hd-modal-json-btn" onClick={() => addScene('Game')}>+ Game scene</button>
              <button type="button" className="hd-modal-json-btn" onClick={() => addScene('Info')}>+ Info scene</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 420, overflowY: 'auto' }}>
              {scenes.map((s, si) => (
                <div key={si} style={{ border: '1px solid #24262B', background: '#0B0C0E', padding: 10 }}>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
                    <input
                      className="hd-modal-url-input"
                      value={s.name}
                      maxLength={80}
                      onChange={(e) => renameScene(si, e.target.value)}
                      aria-label="Scene name"
                    />
                    <button type="button" className="hd-modal-json-btn" onClick={() => removeScene(si)} title="Remove this scene from the plan (OBS keeps it)">Remove</button>
                  </div>
                  {s.items.length === 0 && <div className="hd-rot-empty">No overlays yet: pick some on the left.</div>}
                  {s.items.map((it, ii) => (
                    <div className="hd-rot-row" key={`${it.groupId}:${it.viewKey}:${ii}`}>
                      <span className="hd-rot-row-name">{it.label}</span>
                      {themelessGroups.has(it.groupId) ? (
                        <span style={{ fontSize: 11, color: '#55565C' }}>any theme</span>
                      ) : (
                        <select className="hd-info-select" value={it.theme} onChange={(e) => setItemTheme(si, ii, e.target.value)}>
                          {themes.map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                      )}
                      <button type="button" className="hd-modal-close" onClick={() => removeItem(si, ii)} title="Remove">&times;</button>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>

        {nameClash && <div className="hd-modal-json-error">Every scene needs its own name.</div>}
        {scriptPlan.missing.length > 0 && (
          <div className="hd-modal-json-error">
            No link yet for {scriptPlan.missing.length} overlay{scriptPlan.missing.length > 1 ? 's' : ''} (pick a round and match, or turn permanent links on): {scriptPlan.missing.slice(0, 4).join(', ')}{scriptPlan.missing.length > 4 ? '…' : ''}
          </div>
        )}

        <div className="hd-rot-actions" style={{ marginTop: 16, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="hd-modal-copy-btn" disabled={!overlayCount || nameClash} onClick={download}>
            Download OBS script ({scriptPlan.scenes.length} scenes, {overlayCount} overlays)
          </button>
          <button type="button" className={`hd-modal-json-btn ${linkCopied ? 'copied' : ''}`} onClick={copyPlanLink} title={planLink}>
            {linkCopied ? 'Link copied' : 'Copy link to this plan'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ObsScenesModal;
