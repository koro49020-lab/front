// Public team page (no login): /team-update/<key>, the organiser's one
// team-update link. No tournament or group is needed.
//
//   1. Who are you — the sender's own name and team (required; shown to the
//      organiser with every change, so someone is responsible for it).
//   2. Find your team — by name and/or tag among the organiser's teams; the
//      flag and the logo picture refine the ranking. Each result shows what
//      matched (name, tag, flag, logo look-alike) and the roster.
//   3. Edit the team found, or — when none is yours — fill in a new team.
//
// Nothing goes live until the organiser approves it from the notification
// bell (backend publicTeams.controller.js). Players already on a team can't
// be removed here. Pictures go through the same image studio as the
// organiser's form (background removal, hue/saturation, crop).
//
// /team-update?code=… and the old 10-character event codes still work: the
// "Use an event code" box at the bottom opens a team the old way.

import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import FlagPicker from '../components/FlagPicker';
import api from '../login/api.tsx';
import { uploadToCloudinary, UPLOAD_PRESETS } from '../utils/cloudinaryUpload.tsx';
import type { ImageKind } from '../utils/imagePrep';

const ImageStudio = lazy(() => import('../dashboard/imageStudio/ImageStudio'));

/** Where a finished picture goes. */
type Slot = { kind: 'logo' } | { kind: 'flag' } | { kind: 'photo'; i: number } | { kind: 'pose'; i: number };

/** ref = the roster row's id (an existing player), so a changed game ID is still the same player. origName/origId = as they were. */
interface PlayerRow { ref?: string; playerName: string; playerId: string; playerIdHint?: string; photo: string; photos: string[]; locked: boolean; origName?: string; origId?: string }
interface PublicTeam { teamFullName: string; teamTag: string; logo: string; teamFlag: string; players: Omit<PlayerRow, 'locked' | 'origName' | 'origId'>[] }
interface Hit { id: string; teamFullName: string; teamTag: string; logo: string; teamFlag: string; players: string[]; matchedBy: string[]; score: number; logoMatch?: boolean }

/** What the editor is working on. */
type Target =
  | { mode: 'link-edit'; teamId: string }
  | { mode: 'create' }
  | { mode: 'code'; code: string; meta: { tournamentName: string; groupName: string | null; slot: number | null } };

const WHO_KEY = 'teamUpdate:who';

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700;800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;700&display=swap');
.tu-page { min-height: 100vh; background: #0B0C0E; color: #F4F2EE; font-family: 'Inter', sans-serif; padding: 40px 16px 64px; }
.tu-wrap { max-width: 820px; margin: 0 auto; }
.tu-eyebrow { font-family: 'JetBrains Mono', monospace; font-size: 11px; letter-spacing: .14em; color: #E11D2E; text-transform: uppercase; }
.tu-h1 { font-family: 'Space Grotesk', sans-serif; font-size: 28px; font-weight: 800; text-transform: uppercase; margin: 8px 0 6px; }
.tu-h2 { font-family: 'Space Grotesk', sans-serif; font-size: 16px; font-weight: 800; text-transform: uppercase; margin: 0 0 12px; display: flex; align-items: center; gap: 10px; }
.tu-step { display: inline-flex; width: 22px; height: 22px; align-items: center; justify-content: center; background: #E11D2E; color: #fff; font: 700 11px 'JetBrains Mono', monospace; }
.tu-step.done { background: #4ADE80; color: #0B0C0E; }
.tu-sub { color: #93959C; font-size: 14px; margin-bottom: 24px; line-height: 1.5; }
.tu-hint { color: #93959C; font-size: 12.5px; margin: -4px 0 12px; line-height: 1.5; }
.tu-card { background: #131418; border: 1px solid #24262B; padding: 20px; margin-bottom: 16px; }
.tu-label { display: block; font-family: 'JetBrains Mono', monospace; font-size: 10px; letter-spacing: .1em; color: #93959C; text-transform: uppercase; margin-bottom: 6px; }
.tu-input { width: 100%; box-sizing: border-box; padding: 10px 12px; background: #0B0C0E; border: 1px solid #24262B; color: #F4F2EE; font-size: 14px; outline: none; }
.tu-input:focus { border-color: #E11D2E; }
.tu-input.changed { border-color: #FBBF24; }
.tu-was { grid-column: 1 / -1; display: flex; align-items: center; gap: 8px; color: #FBBF24; font-size: 12px; }
.tu-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.tu-row4 { display: grid; grid-template-columns: 2fr 1fr auto auto; gap: 10px; align-items: end; }
.tu-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 18px; background: #E11D2E; border: 1px solid #E11D2E; color: #fff; font-family: 'JetBrains Mono', monospace; font-size: 12px; font-weight: 700; letter-spacing: .08em; cursor: pointer; }
.tu-btn:disabled { opacity: .5; cursor: not-allowed; }
.tu-btn.ghost { background: transparent; color: #F4F2EE; border-color: #24262B; }
.tu-btn.ghost:hover { border-color: #E11D2E; }
.tu-err { color: #FCA5A5; font-size: 13px; margin-top: 10px; }
.tu-ok { border-color: rgba(74,222,128,.5); color: #4ADE80; }
.tu-img { display: flex; align-items: center; gap: 12px; }
.tu-img img { width: 56px; height: 56px; object-fit: contain; background: #0B0C0E; border: 1px solid #24262B; }
.tu-player { border: 1px solid #24262B; padding: 12px; margin-bottom: 10px; display: grid; grid-template-columns: 1fr 140px; gap: 10px; }
.tu-player.new { border-color: rgba(74,222,128,.45); }
.tu-new { font: 700 10px 'JetBrains Mono', monospace; color: #4ADE80; letter-spacing: .08em; }
.tu-photos { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.tu-photo { position: relative; }
.tu-photo img { width: 40px; height: 40px; border-radius: 50%; object-fit: cover; border: 1px solid #24262B; display: block; }
.tu-photo.main img { border-color: #E11D2E; }
.tu-photo button { position: absolute; top: -4px; right: -4px; width: 16px; height: 16px; border-radius: 50%; border: none; background: #E11D2E; color: #fff; font-size: 10px; line-height: 1; cursor: pointer; padding: 0; }
.tu-file { display: inline-flex; align-items: center; gap: 6px; padding: 7px 10px; border: 1px dashed #24262B; color: #93959C; font-size: 12px; cursor: pointer; white-space: nowrap; }
.tu-file:hover { border-color: #E11D2E; color: #F4F2EE; }
.tu-file input { display: none; }
button.tu-file { background: none; font-family: inherit; }
.tu-meta { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
.tu-chip { font-family: 'JetBrains Mono', monospace; font-size: 11px; padding: 4px 8px; border: 1px solid #24262B; color: #93959C; }
.tu-chip.hit { color: #4ADE80; border-color: rgba(74,222,128,.45); }
.tu-hits { display: flex; flex-direction: column; gap: 10px; margin-top: 14px; }
.tu-hit { display: grid; grid-template-columns: 56px 1fr auto; gap: 12px; align-items: center; border: 1px solid #24262B; padding: 12px; }
.tu-hit:hover { border-color: #3A3D44; }
.tu-hit img.logo { width: 56px; height: 56px; object-fit: contain; background: #0B0C0E; border: 1px solid #24262B; }
.tu-hit-name { font-weight: 700; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.tu-hit-name img { width: 22px; height: 15px; object-fit: cover; border: 1px solid #24262B; }
.tu-hit-players { color: #93959C; font-size: 12px; margin-top: 4px; }
.tu-hit-why { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
.tu-who { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; font-size: 13px; color: #C9CAD0; }
.tu-flagbox { display: flex; align-items: center; gap: 6px; }
.tu-flagbox img { width: 30px; height: 20px; object-fit: cover; border: 1px solid #24262B; }
@media (max-width: 620px) { .tu-row, .tu-player, .tu-row4 { grid-template-columns: 1fr; } .tu-hit { grid-template-columns: 44px 1fr; } .tu-hit > :last-child { grid-column: 1 / -1; } }
`;

const FileButton: React.FC<{ label: string; onFile: (f: File) => void; title?: string }> = ({ label, onFile, title }) => (
  <label className="tu-file" title={title || 'Pick a picture: remove the background, change the colours, crop and resize before it is sent'}>
    {label}
    <input type="file" accept="image/png,image/jpeg,image/webp,image/avif" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
  </label>
);

// ── Logo look-alike check (in the browser; no upload) ─────────────────────
// A 64-bit difference hash: 9×8 greyscale, each pixel compared with its right
// neighbour. Transparent areas are laid on white so a cut-out logo and the
// same logo on a white square compare equal.
function loadImage(src: string, cors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (cors) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });
}
async function dHash(src: string, cors: boolean): Promise<string | null> {
  try {
    const img = await loadImage(src, cors);
    const c = document.createElement('canvas');
    c.width = 9; c.height = 8;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return null;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 9, 8);
    g.drawImage(img, 0, 0, 9, 8);
    const d = g.getImageData(0, 0, 9, 8).data;
    let bits = '';
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const i = (y * 9 + x) * 4;
        const j = i + 4;
        bits += (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) > (d[j] * 0.299 + d[j + 1] * 0.587 + d[j + 2] * 0.114) ? '1' : '0';
      }
    }
    return bits;
  } catch { return null; } // picture blocked (no CORS) or broken: no logo hint
}
const hamming = (a: string, b: string) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
const LOGO_SAME = 12; // of 64 bits

const keyFromInput = (v: string) => {
  const m = v.trim().match(/team-update\/([A-Za-z0-9_-]{12})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{12}$/.test(v.trim()) ? v.trim() : null;
};

const MATCH_LABEL: Record<string, string> = { name: 'Name matches', 'name~': 'Name is close', tag: 'Tag matches', 'tag~': 'Tag is close', flag: 'Flag matches' };

const TeamUpdate: React.FC = () => {
  const params = useParams<{ key?: string }>();
  const [linkKey, setLinkKey] = useState<string | null>(params.key || null);
  const [linkInput, setLinkInput] = useState('');
  const [organiser, setOrganiser] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);

  // Step 1: who is sending.
  const savedWho = useMemo(() => { try { return JSON.parse(localStorage.getItem(WHO_KEY) || 'null') || {}; } catch { return {}; } }, []);
  const [whoName, setWhoName] = useState<string>(savedWho.name || '');
  const [whoTeam, setWhoTeam] = useState<string>(savedWho.team || '');
  const [whoDone, setWhoDone] = useState(false);

  // Step 2: search.
  const [qName, setQName] = useState('');
  const [qTag, setQTag] = useState('');
  const [qFlag, setQFlag] = useState<string | null>(null); // country code
  const [qFlagOpen, setQFlagOpen] = useState(false);
  const [qLogoHash, setQLogoHash] = useState<string | null>(null);
  const [qLogoPreview, setQLogoPreview] = useState<string | null>(null);
  const [hits, setHits] = useState<Hit[] | null>(null);

  // Step 3: the editor.
  const [target, setTarget] = useState<Target | null>(null);
  const [original, setOriginal] = useState<PublicTeam | null>(null);
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [logo, setLogo] = useState('');
  const [flag, setFlag] = useState('');
  const [flagPickerOpen, setFlagPickerOpen] = useState(false);
  const closeFlagPicker = useCallback(() => setFlagPickerOpen(false), []);
  const flagFileRef = useRef<HTMLInputElement>(null);
  const [players, setPlayers] = useState<PlayerRow[]>([]);

  const [code, setCode] = useState(() => new URLSearchParams(window.location.search).get('code') || '');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [studio, setStudio] = useState<{ file: File; slot: Slot; key: number } | null>(null);
  const edit = (file: File, slot: Slot) => setStudio({ file, slot, key: Date.now() });

  // The link's organiser (also checks the link is valid).
  useEffect(() => {
    if (!linkKey) return;
    let live = true;
    setLinkError(null);
    api.get(`/public/team-link/${linkKey}`)
      .then(r => { if (live) setOrganiser(String(r.data?.organiser || '')); })
      .catch(err => { if (live) { setOrganiser(null); setLinkError(err?.response?.data?.message || 'Could not open this link. Check your connection.'); } });
    return () => { live = false; };
  }, [linkKey]);

  const whoValid = whoName.trim().length >= 2 && whoTeam.trim().length >= 2;
  const confirmWho = () => {
    if (!whoValid) { setError('Enter your name and your team name (2+ characters each).'); return; }
    setError(null);
    try { localStorage.setItem(WHO_KEY, JSON.stringify({ name: whoName.trim(), team: whoTeam.trim() })); } catch { /* storage off */ }
    if (!qName) setQName(whoTeam.trim());
    setWhoDone(true);
  };

  const pickSearchLogo = async (f: File) => {
    const url = URL.createObjectURL(f);
    setQLogoPreview(prev => { if (prev) URL.revokeObjectURL(prev); return url; });
    setQLogoHash(await dHash(url, false));
  };

  // Logo look-alikes: hash each result's logo (Cloudinary allows CORS).
  const rankWithLogo = useCallback(async (list: Hit[], hash: string | null): Promise<Hit[]> => {
    if (!hash) return list;
    const marked = await Promise.all(list.map(async h => {
      const other = h.logo ? await dHash(h.logo, true) : null;
      return { ...h, logoMatch: !!other && hamming(hash, other) <= LOGO_SAME };
    }));
    return marked.sort((a, b) => (Number(!!b.logoMatch) * 30 + b.score) - (Number(!!a.logoMatch) * 30 + a.score));
  }, []);

  const search = async () => {
    setError(null);
    if (qName.trim().length < 2 && !qTag.trim()) { setError('Type your team name (2+ letters) or your tag.'); return; }
    setBusy('search');
    try {
      const { data } = await api.post(`/public/team-link/${linkKey}/search`, { name: qName.trim(), tag: qTag.trim(), flag: qFlag || undefined });
      setHits(await rankWithLogo(Array.isArray(data?.teams) ? data.teams : [], qLogoHash));
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Search failed. Check your connection.');
    } finally {
      setBusy(null);
    }
  };

  const fillEditor = (t: PublicTeam, lockExisting: boolean) => {
    setOriginal(lockExisting ? t : null);
    setName(t.teamFullName);
    setTag(t.teamTag);
    setLogo(t.logo);
    setFlag(t.teamFlag);
    setPlayers(t.players.map(p => ({ ...p, playerId: p.playerId || '', photos: p.photos || [], locked: lockExisting,
      ...(lockExisting ? { origName: p.playerName, origId: p.playerId || '' } : {}) })));
  };

  const openHit = async (h: Hit) => {
    setError(null);
    setBusy(`open:${h.id}`);
    try {
      const { data } = await api.post(`/public/team-link/${linkKey}/team`, { teamId: h.id });
      fillEditor(data.team as PublicTeam, true);
      setTarget({ mode: 'link-edit', teamId: h.id });
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not open the team.');
    } finally {
      setBusy(null);
    }
  };

  const startCreate = () => {
    setError(null);
    fillEditor({ teamFullName: qName.trim() || whoTeam.trim(), teamTag: qTag.trim(), logo: '', teamFlag: '', players: [] }, false);
    setPlayers([{ playerName: '', playerId: '', photo: '', photos: [], locked: false }]);
    setTarget({ mode: 'create' });
  };

  const openCode = async () => {
    setError(null);
    setBusy('code');
    try {
      const { data } = await api.post('/public/team-edits/lookup', { code: code.trim() });
      fillEditor(data.team as PublicTeam, true);
      setTarget({ mode: 'code', code: code.trim(), meta: { tournamentName: data.tournamentName, groupName: data.groupName, slot: data.slot } });
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not open the team. Check your connection.');
    } finally {
      setBusy(null);
    }
  };

  const setPlayer = useCallback((i: number, patch: Partial<PlayerRow> | ((p: PlayerRow) => Partial<PlayerRow>)) =>
    setPlayers(prev => prev.map((p, j) => (j === i ? { ...p, ...(typeof patch === 'function' ? patch(p) : patch) } : p))), []);

  // The studio's finished picture: uploaded, then put where it was picked for.
  const uploadFinished = useCallback(async (slot: Slot, blob: Blob, filename: string) => {
    if (slot.kind === 'logo') setLogo(await uploadToCloudinary(blob, 'teams/logos', UPLOAD_PRESETS.logo, filename));
    else if (slot.kind === 'flag') setFlag(await uploadToCloudinary(blob, 'teams/flags', UPLOAD_PRESETS.flag, filename));
    else {
      const url = await uploadToCloudinary(blob, 'players/photos', UPLOAD_PRESETS.photo, filename);
      if (slot.kind === 'photo') setPlayer(slot.i, { photo: url });
      else setPlayer(slot.i, p => ({ photos: [...p.photos.filter(u => u !== url), url].slice(0, 8) }));
    }
  }, [setPlayer]);

  const studioKind = (slot: Slot): ImageKind => (slot.kind === 'logo' ? 'logo' : slot.kind === 'flag' ? 'flag' : 'player');
  const studioTitle = (slot: Slot) => (slot.kind === 'logo' ? 'Team logo' : slot.kind === 'flag' ? 'Team flag'
    : `${players[slot.i]?.playerName || 'Player'} · ${slot.kind === 'pose' ? 'extra pose' : 'photo'}`);

  const newPlayers = players.filter(p => !p.locked && p.playerName.trim()).length;

  const send = async () => {
    if (!target) return;
    setError(null);
    if (!whoValid) { setError('Enter your name and your team name at the top first: the organiser sees who sent this.'); setWhoDone(false); return; }
    const list = players.filter(p => p.locked || p.playerName.trim() || p.playerId.trim() || p.photo);
    if (list.some(p => !p.playerName.trim() || (p.playerId.trim() && !/^\d{5,20}$/.test(p.playerId.trim())))) {
      setError('Every player needs a name. The game ID is optional, but must be digits only (5-20).');
      return;
    }
    if (target.mode === 'create' && (name.trim().length < 2 || !tag.trim())) { setError('Enter the team name and tag.'); return; }
    const body = {
      teamFullName: name.trim(),
      teamTag: tag.trim(),
      logo,
      teamFlag: flag,
      players: list.map(({ locked, origName, origId, ...p }) => ({ ...p, playerName: p.playerName.trim(), playerId: p.playerId.trim() })),
    };
    const who = { submitterName: whoName.trim(), submitterTeamName: whoTeam.trim() };
    setBusy('send');
    try {
      const { data } = target.mode === 'create'
        ? await api.post(`/public/team-link/${linkKey}/create`, { ...who, team: body })
        : target.mode === 'link-edit'
          ? await api.post(`/public/team-link/${linkKey}/edit`, { ...who, teamId: target.teamId, changes: body })
          : await api.post('/public/team-edits', { code: target.code, ...who, changes: body });
      setSent(data?.message || 'Sent for approval.');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Sending failed. Check your connection.');
    } finally {
      setBusy(null);
    }
  };

  const startOver = () => { setSent(null); setTarget(null); setOriginal(null); setError(null); };

  // ── Render ──────────────────────────────────────────────────────────────
  const whoCard = (
    <div className="tu-card">
      <h2 className="tu-h2"><span className={`tu-step${whoDone ? ' done' : ''}`}>1</span> Who is sending</h2>
      {whoDone ? (
        <div className="tu-who">
          <span>Sending as <b style={{ color: '#F4F2EE' }}>{whoName.trim()}</b> of <b style={{ color: '#F4F2EE' }}>{whoTeam.trim()}</b></span>
          <button className="tu-btn ghost" style={{ padding: '6px 12px' }} onClick={() => setWhoDone(false)}>Change</button>
        </div>
      ) : (
        <>
          <p className="tu-hint">Required. The organiser sees this with every change, so they know who is responsible for it.</p>
          <div className="tu-row">
            <div><label className="tu-label" htmlFor="tu-who-name">Your name</label>
              <input id="tu-who-name" className="tu-input" value={whoName} maxLength={60} onChange={e => setWhoName(e.target.value)} placeholder="e.g. your in-game or real name" /></div>
            <div><label className="tu-label" htmlFor="tu-who-team">Your team</label>
              <input id="tu-who-team" className="tu-input" value={whoTeam} maxLength={80} onChange={e => setWhoTeam(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') confirmWho(); }} placeholder="the team you play for" /></div>
          </div>
          <div style={{ marginTop: 14 }}><button className="tu-btn" disabled={!whoValid} onClick={confirmWho}>Continue</button></div>
        </>
      )}
    </div>
  );

  const searchCard = (
    <div className="tu-card">
      <h2 className="tu-h2"><span className="tu-step">2</span> Find your team</h2>
      <p className="tu-hint">Search by name or tag. Add your flag and logo to put the right team on top.</p>
      <div className="tu-row4">
        <div><label className="tu-label">Team name</label>
          <input className="tu-input" value={qName} maxLength={80} onChange={e => setQName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void search(); }} /></div>
        <div><label className="tu-label">Tag</label>
          <input className="tu-input" value={qTag} maxLength={20} onChange={e => setQTag(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void search(); }} /></div>
        <div><label className="tu-label">Flag</label>
          <div className="tu-flagbox">
            {qFlag && <img src={`https://flagcdn.com/w80/${qFlag}.png`} alt={qFlag.toUpperCase()} />}
            <button type="button" className="tu-file" onClick={() => setQFlagOpen(true)}>{qFlag ? 'Change' : 'Pick'}</button>
            {qFlag && <button type="button" className="tu-file" onClick={() => setQFlag(null)} aria-label="Clear flag">×</button>}
          </div>
          <FlagPicker open={qFlagOpen} codeOnly onClose={() => setQFlagOpen(false)} onPicked={(_url, country) => { setQFlag(country.code); setQFlagOpen(false); }} />
        </div>
        <div><label className="tu-label">Logo</label>
          <div className="tu-flagbox">
            {qLogoPreview && <img src={qLogoPreview} alt="" style={{ objectFit: 'contain' }} />}
            <FileButton label={qLogoPreview ? 'Change' : 'Pick'} onFile={f => void pickSearchLogo(f)} title="Only compared in your browser to spot your logo; not uploaded" />
          </div>
        </div>
      </div>
      <div style={{ marginTop: 14, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className="tu-btn" disabled={busy === 'search'} onClick={() => void search()}>{busy === 'search' ? 'Searching…' : 'Search'}</button>
      </div>

      {hits && (
        <div className="tu-hits">
          {hits.length === 0 && <div className="tu-hint" style={{ margin: 0 }}>No team found with that name or tag.</div>}
          {hits.map(h => (
            <div className="tu-hit" key={h.id}>
              {h.logo ? <img className="logo" src={h.logo} alt="" loading="lazy" /> : <span className="logo" />}
              <div>
                <div className="tu-hit-name">{h.teamFullName} <span className="tu-chip">{h.teamTag}</span>{h.teamFlag && <img src={h.teamFlag} alt="" />}</div>
                <div className="tu-hit-players">{h.players.length ? `Players: ${h.players.join(', ')}` : 'No players yet'}</div>
                <div className="tu-hit-why">
                  {h.matchedBy.map(m => <span key={m} className={`tu-chip${m.endsWith('~') ? '' : ' hit'}`}>{MATCH_LABEL[m] || m}</span>)}
                  {h.logoMatch && <span className="tu-chip hit">Logo looks the same</span>}
                </div>
              </div>
              <button className="tu-btn" disabled={!!busy} onClick={() => void openHit(h)}>{busy === `open:${h.id}` ? 'Opening…' : 'This is my team'}</button>
            </div>
          ))}
          <div className="tu-card" style={{ margin: 0, borderStyle: 'dashed' }}>
            <div style={{ marginBottom: 10, color: '#C9CAD0', fontSize: 13 }}>{hits.length ? 'None of these is your team?' : 'Your team is not here yet?'}</div>
            <button className="tu-btn ghost" onClick={startCreate}>+ Create my team</button>
          </div>
        </div>
      )}
    </div>
  );

  const editorCard = target && (
    <>
      <div className="tu-card">
        <h2 className="tu-h2"><span className="tu-step">3</span> {target.mode === 'create' ? 'New team' : 'Edit your team'}</h2>
        <div className="tu-meta">
          {target.mode === 'create' && <span className="tu-chip hit">NEW TEAM — added only after the organiser approves</span>}
          {target.mode === 'code' && <span className="tu-chip">{target.meta.tournamentName}</span>}
          {target.mode === 'code' && target.meta.groupName && <span className="tu-chip">{target.meta.groupName}</span>}
          {target.mode === 'code' && target.meta.slot != null && <span className="tu-chip">Slot {target.meta.slot}</span>}
          {target.mode === 'link-edit' && original && <span className="tu-chip">Editing {original.teamFullName} [{original.teamTag}]</span>}
        </div>
        <div className="tu-row">
          <div><label className="tu-label">Team name</label><input className="tu-input" value={name} maxLength={80} onChange={e => setName(e.target.value)} /></div>
          <div><label className="tu-label">Team tag</label><input className="tu-input" value={tag} maxLength={20} onChange={e => setTag(e.target.value)} /></div>
        </div>
        <div className="tu-row" style={{ marginTop: 14 }}>
          <div>
            <label className="tu-label">Logo</label>
            <div className="tu-img">
              {logo && <img src={logo} alt="" />}
              <FileButton label={logo ? 'Change logo' : 'Upload logo'} onFile={f => edit(f, { kind: 'logo' })} />
            </div>
          </div>
          <div>
            <label className="tu-label">Flag</label>
            <div className="tu-img">
              {flag && <img src={flag} alt="" />}
              <button type="button" className="tu-file" onClick={() => setFlagPickerOpen(true)} title="Search a country flag, or upload your own picture">
                {flag ? 'Change flag' : 'Pick flag'}
              </button>
              <input ref={flagFileRef} type="file" accept="image/png,image/jpeg,image/webp,image/avif" style={{ display: 'none' }}
                onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) edit(f, { kind: 'flag' }); }} />
              <FlagPicker open={flagPickerOpen} onClose={closeFlagPicker} onPicked={url => setFlag(url)} onUploadOwn={() => flagFileRef.current?.click()} />
            </div>
          </div>
        </div>
      </div>

      <div className="tu-card">
        <label className="tu-label">Players {newPlayers > 0 && <span className="tu-new"> · {newPlayers} NEW</span>}</label>
        {players.map((p, i) => (
          <div className={`tu-player${p.locked ? '' : ' new'}`} key={i}>
            <input className="tu-input" value={p.playerName} placeholder={p.locked ? 'Player name' : 'New player name'} maxLength={60} onChange={e => setPlayer(i, { playerName: e.target.value })} />
            <input className={`tu-input${p.locked && (p.playerId || '') !== (p.origId || '') ? ' changed' : ''}`} value={p.playerId} placeholder={p.playerIdHint ? `Game ID ${p.playerIdHint} (type to change)` : 'Game ID (optional)'}
              title={p.locked ? 'Correct the game ID if it is wrong; the organiser sees the old and new ID' : ''}
              onChange={e => setPlayer(i, { playerId: e.target.value.replace(/\D/g, '') })} />
            {p.locked && (p.playerName.trim() !== (p.origName || '') || (p.playerId || '') !== (p.origId || '')) && (
              <div className="tu-was">
                Was: {p.origName}{p.origId ? ` · ID ${p.origId}` : ' · no ID'}
                <button type="button" className="tu-file" style={{ padding: '2px 8px' }} onClick={() => setPlayer(i, { playerName: p.origName || '', playerId: p.origId || '' })}>Undo</button>
              </div>
            )}
            <div className="tu-photos">
              {!p.locked && <span className="tu-new">NEW PLAYER</span>}
              {p.photo && <span className="tu-photo main" title="Main photo"><img src={p.photo} alt="" /></span>}
              {p.photos.map(u => (
                <span className="tu-photo" key={u} title="Extra pose">
                  <img src={u} alt="" />
                  <button type="button" aria-label="Remove pose" onClick={() => setPlayer(i, { photos: p.photos.filter(x => x !== u) })}>×</button>
                </span>
              ))}
              <FileButton label={p.photo ? 'Change main photo' : 'Add photo'} onFile={f => edit(f, { kind: 'photo', i })} />
              {p.photo && p.photos.length < 8 && <FileButton label="+ Another pose" onFile={f => edit(f, { kind: 'pose', i })} />}
              {!p.locked && (
                <button type="button" className="tu-btn ghost" style={{ padding: '6px 10px' }} onClick={() => setPlayers(prev => prev.filter((_, j) => j !== i))}>Remove</button>
              )}
            </div>
          </div>
        ))}
        <button type="button" className="tu-btn ghost" disabled={players.length >= 100}
          onClick={() => setPlayers(prev => [...prev, { playerName: '', playerId: '', photo: '', photos: [], locked: false }])}>
          + Add player
        </button>
        {target.mode !== 'create' && <p className="tu-hint" style={{ margin: '10px 0 0' }}>Players already on the team can be renamed, get a corrected game ID or new photos, but not removed here.</p>}
      </div>

      <div className="tu-card">
        <div className="tu-who" style={{ marginBottom: 12 }}>
          <span>Sending as <b style={{ color: '#F4F2EE' }}>{whoName.trim() || '—'}</b> of <b style={{ color: '#F4F2EE' }}>{whoTeam.trim() || '—'}</b></span>
          <button className="tu-btn ghost" style={{ padding: '6px 12px' }} onClick={() => setWhoDone(false)}>Change</button>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="tu-btn" disabled={!!busy || !whoValid} onClick={() => void send()}>
            {busy === 'send' ? 'Sending…' : target.mode === 'create' ? 'Send new team for approval' : 'Send changes for approval'}
          </button>
          <button className="tu-btn ghost" onClick={() => { setTarget(null); setError(null); }}>Back</button>
        </div>
        {error && <div className="tu-err">{error}</div>}
      </div>
    </>
  );

  return (
    <div className="tu-page">
      <style>{CSS}</style>
      <div className="tu-wrap">
        <div className="tu-eyebrow">Team update{organiser ? ` · ${organiser}` : ''}</div>
        <h1 className="tu-h1">Update your team</h1>
        <p className="tu-sub">
          Find your team and send changes, or add your team if it isn't there yet. The organiser checks everything before it goes live.
          Changing another team's information is not allowed and is logged with your name.
        </p>

        {sent ? (
          <div className="tu-card tu-ok">
            {sent}
            <div style={{ marginTop: 14 }}><button className="tu-btn ghost" onClick={startOver}>Send another change</button></div>
          </div>
        ) : (
          <>
            {!linkKey || linkError ? (
              <div className="tu-card">
                <label className="tu-label" htmlFor="tu-link">Team update link</label>
                <p className="tu-hint">Paste the link your organiser gave you.</p>
                <input id="tu-link" className="tu-input" value={linkInput} onChange={e => setLinkInput(e.target.value)} placeholder="https://…/team-update/…" />
                <div style={{ marginTop: 12 }}>
                  <button className="tu-btn" disabled={!keyFromInput(linkInput)} onClick={() => { const k = keyFromInput(linkInput); if (k) { setLinkKey(k); window.history.replaceState(null, '', `/team-update/${k}`); } }}>Open</button>
                </div>
                {linkError && <div className="tu-err">{linkError}</div>}
              </div>
            ) : null}

            {(linkKey && !linkError) || target?.mode === 'code' ? whoCard : null}
            {linkKey && !linkError && whoDone && !target && searchCard}
            {target && whoDone && editorCard}
            {target?.mode === 'code' && !whoDone && <div className="tu-hint">Fill in who is sending to continue.</div>}
            {!target && error && <div className="tu-err">{error}</div>}

            {!target && (
              <details style={{ marginTop: 24 }} open={!linkKey && !!code}>
                <summary className="tu-hint" style={{ cursor: 'pointer' }}>Have an older 10-character event code?</summary>
                <div className="tu-card" style={{ marginTop: 10 }}>
                  <input className="tu-input" value={code} autoComplete="off" spellCheck={false} maxLength={10}
                    onChange={e => setCode(e.target.value)} placeholder="10 characters" style={{ fontFamily: "'JetBrains Mono', monospace", letterSpacing: '.12em' }} />
                  <div style={{ marginTop: 12 }}>
                    <button className="tu-btn ghost" disabled={code.trim().length !== 10 || busy === 'code'} onClick={() => void openCode()}>
                      {busy === 'code' ? 'Opening…' : 'Open with code'}
                    </button>
                  </div>
                </div>
              </details>
            )}
          </>
        )}
      </div>
      {studio && (
        <Suspense fallback={<div className="tu-card" style={{ position: 'fixed', inset: 'auto 16px 16px auto', zIndex: 50 }}>Opening the image editor…</div>}>
          <ImageStudio
            key={studio.key}
            title={studioTitle(studio.slot)}
            initialFiles={[studio.file]}
            kind={studioKind(studio.slot)}
            uploadOne={(_target, _kind, blob, filename) => uploadFinished(studio.slot, blob, filename)}
            onClose={() => setStudio(null)}
          />
        </Suspense>
      )}
    </div>
  );
};

export default TeamUpdate;
