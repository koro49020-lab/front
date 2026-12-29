// Notification bell (navbar): team changes and new-team requests sent from
// the public team page, waiting for this account's approval.
//
// Two kinds (backend publicTeams.controller.js):
//   - edit   — changes to an existing team (name, tag, logo, flag, players)
//   - create — a team asking to be added (NEW TEAM)
// Each shows who sent it (their name + team) and what it does, with plain
// labels: "NEW TEAM", "+2 PLAYERS", "LOGO"… Approve / Reject one, tick several
// and decide them together, or approve everything waiting.
//
// The header holds this account's team-update link (copy / make a new one).
// One request when the page opens (cached for a minute across page changes,
// see fetchBell), then live: the server pushes
// teamEditRequested / teamEditDecided to this account's socket room; a new
// request also pops a short toast.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FaBell, FaCheck, FaTimes, FaLink, FaSyncAlt } from 'react-icons/fa';
import api from '../login/api.tsx';
import { socket } from './socket.tsx';
import { removeCache, teamsListCacheKey } from './cache';
import { useTeamEditLink } from './teamEditCodes';

interface EditPlayer { ref?: string; playerName: string; playerId: string; photo?: string; photos?: string[] }
interface TeamShape { teamFullName?: string; teamTag?: string; logo?: string; teamFlag?: string; players?: EditPlayer[] }
interface TeamEdit {
  kind: 'edit' | 'create';
  id: string;
  teamId: string | null;
  teamName: string;
  teamTag: string;
  logo: string;
  teamFlag?: string;
  slot: number | null;
  groupName: string | null;
  source?: 'code' | 'link';
  code?: string | null;
  submitterName?: string;
  submitterTeamName: string;
  changes?: TeamShape;
  before?: TeamShape;
  team?: TeamShape;
  similar?: { id: string; teamFullName: string; teamTag: string; logo: string; matchedBy: string[] }[];
  summary?: string[];
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}
interface Toast { id: number; title: string; text: string }

const CSS = `
.teb { position: relative; }
.teb-btn { position: relative; display: flex; align-items: center; justify-content: center; width: 36px; height: 34px; background: transparent; border: 1px solid #24262B; color: #93959C; cursor: pointer; }
.teb-btn:hover, .teb-btn.on { border-color: #E11D2E; color: #F4F2EE; }
.teb-count { position: absolute; top: -6px; right: -6px; min-width: 17px; height: 17px; padding: 0 4px; border-radius: 9px; background: #E11D2E; color: #fff; font: 700 10px/17px 'JetBrains Mono', monospace; text-align: center; }
.teb-panel { position: absolute; right: 0; top: 42px; width: min(540px, calc(100vw - 24px)); max-height: 78vh; display: flex; flex-direction: column; background: #131418; border: 1px solid #24262B; box-shadow: 0 18px 40px rgba(0,0,0,.5); z-index: 60; }
.teb-scroll { overflow-y: auto; }
.teb-hdr { display: flex; justify-content: space-between; align-items: center; padding: 12px 14px; border-bottom: 1px solid #24262B; font: 700 11px 'JetBrains Mono', monospace; letter-spacing: .1em; color: #F4F2EE; text-transform: uppercase; }
.teb-link { display: flex; align-items: center; gap: 6px; padding: 10px 14px; border-bottom: 1px solid #24262B; font-size: 12px; color: #93959C; flex-wrap: wrap; }
.teb-link code { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #C9CAD0; font: 11px 'JetBrains Mono', monospace; }
.teb-bar { display: flex; align-items: center; gap: 8px; padding: 8px 14px; border-bottom: 1px solid #24262B; background: #0F1013; flex-wrap: wrap; font-size: 12px; color: #93959C; }
.teb-bar label { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
.teb-empty { padding: 22px 14px; color: #93959C; font-size: 13px; text-align: center; line-height: 1.5; }
.teb-item { display: grid; grid-template-columns: 20px 1fr; gap: 8px; padding: 12px 14px; border-bottom: 1px solid #1D1F24; font-size: 12.5px; color: #C9CAD0; }
.teb-item.done { opacity: .55; grid-template-columns: 1fr; }
.teb-item.create { box-shadow: inset 3px 0 0 #4ADE80; }
.teb-item.edit { box-shadow: inset 3px 0 0 #60A5FA; }
.teb-top { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; flex-wrap: wrap; }
.teb-top img.l { width: 22px; height: 22px; object-fit: contain; background: #0B0C0E; border: 1px solid #24262B; }
.teb-chip { font: 700 10px 'JetBrains Mono', monospace; padding: 2px 6px; border: 1px solid #24262B; color: #93959C; }
.teb-chip.red { color: #E11D2E; border-color: rgba(225,29,46,.4); }
.teb-chip.green { color: #4ADE80; border-color: rgba(74,222,128,.45); }
.teb-chip.blue { color: #60A5FA; border-color: rgba(96,165,250,.45); }
.teb-chip.amber { color: #FBBF24; border-color: rgba(251,191,36,.45); }
.teb-name { font-weight: 700; color: #F4F2EE; }
.teb-by { color: #93959C; font-size: 11.5px; margin-bottom: 8px; }
.teb-diff { list-style: none; margin: 0 0 10px; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.teb-diff li { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.teb-k { font: 700 10px 'JetBrains Mono', monospace; color: #55565C; text-transform: uppercase; min-width: 64px; }
.teb-old { color: #93959C; text-decoration: line-through; }
.teb-new { color: #4ADE80; }
.teb-hl { background: rgba(251,191,36,.08); border-left: 2px solid #FBBF24; padding: 3px 6px; }
.teb-hl .teb-k { color: #FBBF24; }
.teb-diff img { width: 24px; height: 24px; object-fit: contain; background: #0B0C0E; border: 1px solid #24262B; }
.teb-acts { display: flex; gap: 8px; flex-wrap: wrap; }
.teb-act { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; font: 700 11px 'JetBrains Mono', monospace; cursor: pointer; border: 1px solid #24262B; background: transparent; color: #F4F2EE; }
.teb-act.ok { border-color: #4ADE80; color: #4ADE80; }
.teb-act.no:hover { border-color: #E11D2E; color: #E11D2E; }
.teb-act:disabled { opacity: .5; cursor: wait; }
.teb-err { color: #FCA5A5; font-size: 12px; padding: 8px 14px; white-space: pre-line; }
.teb-warn { color: #FBBF24; font-size: 11.5px; margin-bottom: 8px; }
.teb-toasts { position: fixed; right: 16px; bottom: 16px; z-index: 9999; display: flex; flex-direction: column; gap: 8px; }
.teb-toast { background: #131418; border: 1px solid #4ADE80; color: #F4F2EE; padding: 10px 14px; font-size: 13px; max-width: 360px; box-shadow: 0 10px 30px rgba(0,0,0,.5); cursor: pointer; }
.teb-toast b { color: #4ADE80; }
`;

const Img: React.FC<{ src?: string }> = ({ src }) => (src ? <img src={src} alt="" loading="lazy" /> : <span className="teb-old">none</span>);

// Same identity rule as the server: roster row ref, else UID, else the name.
const pKey = (p: EditPlayer) => (p.ref ? `ref:${p.ref}` : p.playerId ? `id:${p.playerId}` : `n:${(p.playerName || '').trim().toLowerCase()}`);

/** Plain labels for what a request does. */
function chips(e: TeamEdit): { text: string; tone: string }[] {
  if (e.kind === 'create') {
    const n = e.team?.players?.length || 0;
    return [{ text: 'NEW TEAM', tone: 'green' }, { text: `${n} PLAYER${n === 1 ? '' : 'S'}`, tone: 'green' }];
  }
  return (e.summary || []).map(s => ({ text: s.toUpperCase(), tone: s.startsWith('+') ? 'green' : /uid/i.test(s) ? 'amber' : 'blue' }));
}

/** Field-by-field what an edit changes. */
function diffLines(e: TeamEdit): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  if (e.kind === 'create') {
    const t = e.team || {};
    out.push(<li key="n"><span className="teb-k">Team</span><span className="teb-new">{t.teamFullName} [{t.teamTag}]</span>{t.logo && <Img src={t.logo} />}{t.teamFlag && <Img src={t.teamFlag} />}</li>);
    for (const [i, p] of (t.players || []).entries()) {
      out.push(<li key={`p${i}`}><span className="teb-k">+ Player</span><span className="teb-new">{p.playerName}{p.playerId ? ` (${p.playerId})` : ''}</span>{p.photo && <Img src={p.photo} />}</li>);
    }
    return out;
  }
  const c = e.changes || {};
  const b = e.before || {};
  if (c.teamFullName !== undefined) out.push(<li key="n"><span className="teb-k">Name</span><span className="teb-old">{b.teamFullName}</span>→<span className="teb-new">{c.teamFullName}</span></li>);
  if (c.teamTag !== undefined) out.push(<li key="t"><span className="teb-k">Tag</span><span className="teb-old">{b.teamTag}</span>→<span className="teb-new">{c.teamTag}</span></li>);
  if (c.logo !== undefined) out.push(<li key="l"><span className="teb-k">Logo</span><Img src={b.logo} />→<Img src={c.logo} /></li>);
  if (c.teamFlag !== undefined) out.push(<li key="f"><span className="teb-k">Flag</span><Img src={b.teamFlag} />→<Img src={c.teamFlag} /></li>);
  if (Array.isArray(c.players)) {
    const old = new Map((b.players || []).map(p => [pKey(p), p]));
    for (const p of c.players) {
      const k = pKey(p);
      const o = old.get(k) || (p.playerId ? old.get(`n:${(p.playerName || '').trim().toLowerCase()}`) : undefined);
      if (!o) { out.push(<li key={`a${k}`}><span className="teb-k">+ Player</span><span className="teb-new">{p.playerName}{p.playerId ? ` (${p.playerId})` : ''}</span><Img src={p.photo} /></li>); continue; }
      if (o.playerName !== p.playerName) out.push(<li key={`r${k}`} className="teb-hl"><span className="teb-k">Player</span><span className="teb-old">{o.playerName}</span>→<span className="teb-new">{p.playerName}</span></li>);
      if ((o.playerId || '') !== (p.playerId || '')) out.push(<li key={`i${k}`} className="teb-hl"><span className="teb-k">UID</span><b>{p.playerName}</b>: <span className="teb-old">{o.playerId || 'none'}</span>→<span className="teb-new">{p.playerId || 'none'}</span></li>);
      if ((o.photo || '') !== (p.photo || '')) out.push(<li key={`p${k}`}><span className="teb-k">Photo</span>{p.playerName}: <Img src={o.photo} />→<Img src={p.photo} /></li>);
      const before = new Set(o.photos || []);
      const after = new Set(p.photos || []);
      const added = (p.photos || []).filter(u => !before.has(u));
      const removed = (o.photos || []).filter(u => !after.has(u));
      if (added.length || removed.length) {
        out.push(<li key={`x${k}`}><span className="teb-k">Poses</span>{p.playerName}:{added.map(u => <span key={u} className="teb-new">+<Img src={u} /></span>)}{removed.map(u => <span key={u} className="teb-old">−<Img src={u} /></span>)}</li>);
      }
    }
  }
  return out;
}

const selKey = (e: TeamEdit) => `${e.kind}:${e.id}`;

// Module cache (same pattern as playerRoles.tsx): the bell lives in the Navbar,
// which remounts on every page change, so without this each navigation was a
// GET /team-edits. A mount reuses the last answer for BELL_TTL_MS; socket
// pushes (teamEditRequested / teamEditDecided) and the user's own approve /
// reject force a fresh load. Keyed by the signed-in token so an account switch
// never shows the previous account's list.
const BELL_TTL_MS = 60_000;
interface BellData { edits: TeamEdit[]; pending: number }
let bellCache: { key: string; at: number; data: BellData } | null = null;
let bellInflight: { key: string; p: Promise<BellData> } | null = null;

const bellKey = () => { try { return String(JSON.parse(localStorage.getItem('user') || 'null')?.token || ''); } catch { return ''; } };

function fetchBell(force: boolean): Promise<BellData> {
  const key = bellKey();
  if (!force && bellCache && bellCache.key === key && Date.now() - bellCache.at < BELL_TTL_MS) return Promise.resolve(bellCache.data);
  if (!force && bellInflight && bellInflight.key === key) return bellInflight.p;
  const p = api.get('/team-edits').then(({ data }) => {
    const list: TeamEdit[] = Array.isArray(data?.edits) ? data.edits.map((e: any) => ({ kind: 'edit', ...e })) : [];
    const out: BellData = { edits: list, pending: Number(data?.pendingCount) || 0 };
    if (bellKey() === key) bellCache = { key, at: Date.now(), data: out };
    return out;
  }).finally(() => { if (bellInflight?.p === p) bellInflight = null; });
  bellInflight = { key, p };
  return p;
}

const TeamEditBell: React.FC = () => {
  const warm = bellCache && bellCache.key === bellKey() ? bellCache.data : null;
  const [edits, setEdits] = useState<TeamEdit[]>(warm?.edits || []);
  const [pending, setPending] = useState(warm?.pending || 0);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  const signedIn = (() => { try { return !!JSON.parse(localStorage.getItem('user') || 'null')?.token; } catch { return false; } })();
  const link = useTeamEditLink(signedIn && open);

  const load = useCallback(async (force = true) => {
    if (!signedIn) return;
    try {
      const { edits: list, pending: count } = await fetchBell(force);
      setEdits(list);
      setPending(count);
      // Drop ticks for anything no longer pending.
      const live = new Set(list.filter(e => e.status === 'pending').map(selKey));
      setSelected(prev => new Set(Array.from(prev).filter(k => live.has(k))));
    } catch { /* backend without the feature yet: the bell stays empty */ }
  }, [signedIn]);

  const toast = useCallback((title: string, text: string) => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev.slice(-3), { id, title, text }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 8000);
  }, []);

  useEffect(() => {
    void load(false); // mount: cached answer if under a minute old
    const onRequested = (p: any) => {
      void load();
      const who = p?.submitterName ? ` — from ${p.submitterName}${p.submitterTeamName ? ` (${p.submitterTeamName})` : ''}` : '';
      if (p?.kind === 'create') toast('New team request', `${p.teamName} [${p.teamTag}]${who}`);
      else if (p?.teamName) {
        const what = Array.isArray(p.summary) && p.summary.length ? p.summary.join(', ') : 'changes';
        toast(`${p.teamName}${p.teamTag ? ` [${p.teamTag}]` : ''}`, `${what}${who}`);
      }
    };
    const onDecided = () => { void load(); };
    socket.on('teamEditRequested', onRequested);
    socket.on('teamEditDecided', onDecided);
    return () => {
      socket.off('teamEditRequested', onRequested);
      socket.off('teamEditDecided', onDecided);
    };
  }, [load, toast]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);

  const afterApprove = (teamIds: (string | null | undefined)[]) => {
    removeCache(teamsListCacheKey(), 'session');
    for (const id of teamIds) {
      if (!id) continue;
      removeCache(`cache:v1:teams:byId:${id}`, 'session');
      window.dispatchEvent(new CustomEvent('team-edit-approved', { detail: { teamId: id } }));
    }
  };

  // One, the ticked ones, or all — always through the bulk endpoint.
  const decide = async (action: 'approve' | 'reject', which: 'one' | 'selected' | 'all', one?: TeamEdit) => {
    const items = which === 'one' && one ? [{ kind: one.kind, id: one.id, teamId: one.teamId }]
      : which === 'selected' ? edits.filter(e => e.status === 'pending' && selected.has(selKey(e))).map(e => ({ kind: e.kind, id: e.id, teamId: e.teamId }))
        : [];
    if (which !== 'all' && !items.length) return;
    if (which === 'all' && !window.confirm(`${action === 'approve' ? 'Approve' : 'Reject'} all ${pending} waiting change${pending === 1 ? '' : 's'}?`)) return;
    setBusy(which === 'one' ? one!.id : which);
    setError(null);
    try {
      const { data } = await api.post('/team-edits/bulk', which === 'all' ? { action, all: true } : { action, items });
      const done: { teamId?: string | null }[] = data?.done || [];
      const failed: { teamName?: string; message: string }[] = data?.failed || [];
      if (action === 'approve' && done.length) afterApprove(done.map(d => d.teamId));
      if (failed.length) setError(failed.map(f => `${f.teamName || 'Change'}: ${f.message}`).join('\n'));
      setSelected(new Set());
      await load();
    } catch (err: any) {
      setError(err?.response?.status === 404
        ? 'Needs the latest backend.'
        : err?.response?.data?.message || `Could not ${action}.`);
    } finally {
      setBusy(null);
    }
  };

  const pendingItems = useMemo(() => edits.filter(e => e.status === 'pending'), [edits]);
  const allTicked = pendingItems.length > 0 && pendingItems.every(e => selected.has(selKey(e)));
  const toggle = (e: TeamEdit) => setSelected(prev => { const n = new Set(prev); const k = selKey(e); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const toggleAll = () => setSelected(allTicked ? new Set() : new Set(pendingItems.map(selKey)));

  const copyLink = () => {
    if (!link.url) return;
    void navigator.clipboard.writeText(link.url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {});
  };

  if (!signedIn) return null;
  return (
    <div className="teb" ref={box}>
      <style>{CSS}</style>
      <button className={`teb-btn${open ? ' on' : ''}`} onClick={() => setOpen(o => !o)} title="Team changes and new teams waiting for your approval" aria-label="Team change notifications">
        <FaBell size={13} />
        {pending > 0 && <span className="teb-count">{pending > 99 ? '99+' : pending}</span>}
      </button>
      {open && (
        <div className="teb-panel">
          <div className="teb-hdr"><span>Team changes</span><span style={{ color: '#93959C' }}>{pending} waiting</span></div>
          <div className="teb-link" title="Give this link to teams: they find their team (or add a new one) and send changes for you to approve">
            <FaLink size={11} />
            <code>{link.url || (link.error || 'Loading your team update link…')}</code>
            <button className="teb-act" disabled={!link.url} onClick={copyLink}>{copied ? <><FaCheck size={10} /> Copied</> : 'Copy link'}</button>
            <button className="teb-act" disabled={!link.url} title="Make a new link: the old one stops working at once"
              onClick={() => { if (window.confirm('Make a new team update link? The old link stops working at once.')) void link.regenerate(); }}>
              <FaSyncAlt size={10} />
            </button>
          </div>
          {pendingItems.length > 0 && (
            <div className="teb-bar">
              <label><input type="checkbox" checked={allTicked} onChange={toggleAll} /> Select all</label>
              <span>{selected.size} ticked</span>
              <span style={{ flex: 1 }} />
              <button className="teb-act ok" disabled={!selected.size || !!busy} onClick={() => void decide('approve', 'selected')}><FaCheck size={10} /> Approve ticked</button>
              <button className="teb-act no" disabled={!selected.size || !!busy} onClick={() => void decide('reject', 'selected')}><FaTimes size={10} /> Reject ticked</button>
              <button className="teb-act ok" disabled={!!busy} onClick={() => void decide('approve', 'all')}>{busy === 'all' ? 'Approving…' : `Approve all (${pending})`}</button>
            </div>
          )}
          {error && <div className="teb-err">{error}</div>}
          <div className="teb-scroll">
            {edits.length === 0 && <div className="teb-empty">Nothing yet. Share your team update link (above): teams find their team, or add a new one, and their changes wait here for you.</div>}
            {edits.map(e => {
              const done = e.status !== 'pending';
              const differs = e.kind === 'edit' && e.submitterTeamName.trim().toLowerCase() !== e.teamName.trim().toLowerCase();
              return (
                <div key={selKey(e)} className={`teb-item ${e.kind}${done ? ' done' : ''}`}>
                  {!done && <input type="checkbox" checked={selected.has(selKey(e))} onChange={() => toggle(e)} aria-label={`Select ${e.teamName}`} />}
                  <div>
                    <div className="teb-top">
                      {e.logo && <img className="l" src={e.logo} alt="" loading="lazy" />}
                      <span className="teb-name">{e.teamName}</span>
                      <span className="teb-chip">{e.teamTag}</span>
                      {e.slot != null && <span className="teb-chip red">SLOT {e.slot}</span>}
                      {chips(e).map(c => <span key={c.text} className={`teb-chip ${c.tone}`}>{c.text}</span>)}
                      {done && <span className="teb-chip">{e.status.toUpperCase()}</span>}
                    </div>
                    <div className="teb-by">
                      From <b style={{ color: '#F4F2EE' }}>{e.submitterName || '(no name)'}</b> of <b style={{ color: '#F4F2EE' }}>{e.submitterTeamName}</b>
                      {e.groupName ? ` · ${e.groupName}` : ''}{e.source === 'code' && e.code ? ` · code ${e.code}` : ''} · {new Date(e.createdAt).toLocaleString()}
                      {differs && <span style={{ color: '#FBBF24' }}> · sender's team differs from this team</span>}
                    </div>
                    {e.kind === 'create' && !done && (e.similar || []).length > 0 && (
                      <div className="teb-warn">
                        Similar team already on your account: {(e.similar || []).map(s => `${s.teamFullName} [${s.teamTag}]`).join(', ')} — approving makes a second team.
                      </div>
                    )}
                    <ul className="teb-diff">{diffLines(e)}</ul>
                    {!done && (
                      <div className="teb-acts">
                        <button className="teb-act ok" disabled={!!busy} onClick={() => void decide('approve', 'one', e)}>
                          <FaCheck size={10} /> {busy === e.id ? 'Working…' : e.kind === 'create' ? 'Approve & add team' : 'Approve'}
                        </button>
                        <button className="teb-act no" disabled={!!busy} onClick={() => void decide('reject', 'one', e)}><FaTimes size={10} /> Reject</button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {toasts.length > 0 && (
        <div className="teb-toasts">
          {toasts.map(t => (
            <div key={t.id} className="teb-toast" onClick={() => { setOpen(true); setToasts(prev => prev.filter(x => x.id !== t.id)); }}>
              <b>{t.title}:</b> {t.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default TeamEditBell;
