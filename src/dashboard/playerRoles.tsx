// Player roles (IGL, Assaulter, …) for roster players.
//
//   usePlayerRoles()   the signed-in account's role list, loaded ONCE per page
//                      (module cache, shared by every picker) — GET
//                      /users/me/player-roles. Saving updates every picker.
//   RoleSelect         the per-player picker on the team form.
//   PlayerRolesModal   add / rename / remove / reorder the list.
//
// A player's role is stored as plain text on the team (backend
// utils/playerRoles.js), so editing the list never rewrites rosters; a player
// whose role is no longer in the list keeps it and the picker still shows it.

import React, { useCallback, useEffect, useState } from 'react';
import { FaArrowDown, FaArrowUp, FaPlus, FaTimes, FaTrash } from 'react-icons/fa';
import api from '../login/api.tsx';

export const DEFAULT_ROLES = ['IGL', 'Assaulter', 'Fragger', 'Support', 'Sniper', 'Coach', 'Sub'];
const MAX_ROLE_LEN = 32;

let cached: string[] | null = null;
let inflight: Promise<string[]> | null = null;
const listeners = new Set<(r: string[]) => void>();

function loadRoles(): Promise<string[]> {
  if (cached) return Promise.resolve(cached);
  if (!inflight) {
    inflight = api.get('/users/me/player-roles')
      .then((r) => { cached = Array.isArray(r.data?.roles) ? r.data.roles : DEFAULT_ROLES; return cached!; })
      .catch(() => DEFAULT_ROLES) // offline / old backend: the defaults still work
      .finally(() => { inflight = null; });
  }
  return inflight;
}

function publish(roles: string[]) {
  cached = roles;
  listeners.forEach((fn) => fn(roles));
}

export function usePlayerRoles(): { roles: string[]; save: (next: string[]) => Promise<string[]> } {
  const [roles, setRoles] = useState<string[]>(cached || DEFAULT_ROLES);
  useEffect(() => {
    let live = true;
    listeners.add(setRoles);
    loadRoles().then((r) => { if (live) setRoles(r); });
    return () => { live = false; listeners.delete(setRoles); };
  }, []);
  const save = useCallback(async (next: string[]) => {
    const r = await api.put('/users/me/player-roles', { roles: next });
    const saved: string[] = Array.isArray(r.data?.roles) ? r.data.roles : next;
    publish(saved);
    return saved;
  }, []);
  return { roles, save };
}

/** Same rules as the backend's cleanRole. */
export const cleanRole = (v: string) => v.replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_ROLE_LEN);

export const RoleSelect: React.FC<{
  value?: string;
  onChange: (role: string) => void;
  className?: string;
  style?: React.CSSProperties;
}> = ({ value, onChange, className, style }) => {
  const { roles } = usePlayerRoles();
  const current = value || '';
  const options = current && !roles.includes(current) ? [...roles, current] : roles;
  return (
    <select className={className} style={style} value={current} aria-label="Player role"
      onChange={(e) => onChange(e.target.value)}>
      <option value="">No role</option>
      {options.map((r) => <option key={r} value={r}>{r}</option>)}
    </select>
  );
};

export const PlayerRolesModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { roles, save } = usePlayerRoles();
  const [draft, setDraft] = useState<string[]>(roles);
  const [newRole, setNewRole] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setDraft(roles); }, [roles]);

  const add = () => {
    const r = cleanRole(newRole);
    if (!r) return;
    if (draft.some((d) => d.toLowerCase() === r.toLowerCase())) { setError(`"${r}" is already in the list`); return; }
    setDraft([...draft, r]);
    setNewRole('');
    setError('');
  };
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= draft.length) return;
    const c = [...draft];
    [c[i], c[j]] = [c[j], c[i]];
    setDraft(c);
  };
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await save(draft.map(cleanRole).filter(Boolean));
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Could not save the roles');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tm-modal-overlay" onClick={onClose}>
      <div className="tm-modal-box" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="tm-modal-hdr">
          <span className="tm-orb" style={{ color: '#F4F2EE', fontSize: 15, fontWeight: 700, textTransform: 'uppercase' }}>Player roles</span>
          <button onClick={onClose} aria-label="Close" style={{ width: 30, height: 30, background: 'transparent', border: '1px solid #24262B', color: '#93959C', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FaTimes size={13} />
          </button>
        </div>
        <div className="tm-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p style={{ color: '#93959C', fontSize: 13, margin: 0 }}>
            The roles you can give players on your teams. Renaming or removing one here does not change players who already have it.
          </p>
          {draft.map((r, i) => (
            <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input className="tm-input" value={r} maxLength={MAX_ROLE_LEN} aria-label={`Role ${i + 1}`}
                onChange={(e) => { const c = [...draft]; c[i] = e.target.value; setDraft(c); }} />
              <button type="button" className="tm-icon-btn" aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0}><FaArrowUp size={10} /></button>
              <button type="button" className="tm-icon-btn" aria-label="Move down" onClick={() => move(i, 1)} disabled={i === draft.length - 1}><FaArrowDown size={10} /></button>
              <button type="button" className="tm-icon-btn danger" aria-label={`Remove ${r}`} onClick={() => setDraft(draft.filter((_, k) => k !== i))}><FaTrash size={10} /></button>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 6 }}>
            <input className="tm-input" placeholder="New role, e.g. Entry Fragger" value={newRole} maxLength={MAX_ROLE_LEN}
              onChange={(e) => setNewRole(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
            <button type="button" className="tm-btn-outline" onClick={add} style={{ whiteSpace: 'nowrap' }}><FaPlus size={10} /> Add</button>
          </div>
          {error && <p style={{ color: '#E11D2E', fontSize: 13, margin: 0 }}>{error}</p>}
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 6 }}>
            <button type="button" className="tm-btn-outline" onClick={() => setDraft(DEFAULT_ROLES)}>Reset to defaults</button>
            <button type="button" className="tm-btn-primary" onClick={submit} disabled={busy}>{busy ? 'Saving…' : 'Save roles'}</button>
          </div>
        </div>
      </div>
    </div>
  );
};
