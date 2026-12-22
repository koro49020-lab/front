// Team-update link (one per account, useTeamEditLink) and the older per-team
// event codes of a tournament (backend publicTeams.controller.js).
// Owner only. The Groups page shows a copy button per team; the code itself is
// never shown on screen. Each team uses its code on the public team page
// (/team-update) to send changes for the owner to approve.

import { useCallback, useEffect, useState } from 'react';
import api from '../login/api.tsx';

export function useTeamEditCodes(tournamentId: string | undefined, groupsKey: string) {
  const [codes, setCodes] = useState<Map<string, string>>(new Map());
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!tournamentId) return;
    try {
      const { data } = await api.get(`/team-edit-codes/${tournamentId}`);
      const m = new Map<string, string>();
      for (const c of data?.codes || []) m.set(String(c.teamId), String(c.code));
      setCodes(m);
      setError(null);
    } catch (err: any) {
      setError(err?.response?.status === 404 ? 'Event codes need the latest backend.' : 'Could not load event codes.');
    }
  }, [tournamentId]);

  // Again whenever the groups' teams change: new teams get their codes.
  useEffect(() => { void load(); }, [load, groupsKey]);

  const regenerate = useCallback(async (teamId: string) => {
    if (!tournamentId) return;
    const { data } = await api.post(`/team-edit-codes/${tournamentId}/${teamId}/regenerate`);
    setCodes(prev => new Map(prev).set(String(data.teamId), String(data.code)));
  }, [tournamentId]);

  return { codes, error, regenerate };
}

/** The public page a team uses with its code. */
export const teamUpdateUrl = () => `${window.location.origin}/team-update`;

/** The account's team-update link (/team-update/<key>), loaded when `enabled`. */
export function useTeamEditLink(enabled: boolean) {
  const [key, setKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || key) return;
    let live = true;
    api.get('/team-edit-link')
      .then(({ data }) => { if (live) { setKey(String(data?.key || '')); setError(null); } })
      .catch((err: any) => { if (live) setError(err?.response?.status === 404 ? 'The team update link needs the latest backend.' : 'Could not load your team update link.'); });
    return () => { live = false; };
  }, [enabled, key]);

  const regenerate = useCallback(async () => {
    try {
      const { data } = await api.post('/team-edit-link/regenerate');
      setKey(String(data?.key || ''));
    } catch {
      setError('Could not make a new link.');
    }
  }, []);

  return { key, url: key ? `${teamUpdateUrl()}/${key}` : null, error, regenerate };
}
