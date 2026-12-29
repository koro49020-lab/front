// The live source as ONE compact row for the bottom Test bar (MARK's TestDock):
//   Tournament ▾  Round ▾  Match ▾ (Follow selected | Match 1 · Erangel …)  ● connected · live
// h-8, about 520 px wide at most.
//
// Same behaviour as LiveSourceBar (which stays, unchanged, for the old shell):
// changing the tournament clears the round and the pinned match, changing the round
// clears the pinned match, read-only blocks the saved defaults but not the preview
// pin. Same three cached requests (requestCache), and only while this is mounted —
// the connected <LiveSourcePicker /> renders nothing (so fetches nothing) unless the
// Test bar is on Live. No new request, no request-flow change.

import React from 'react';
import type { LayoutDefaults } from '../../api.ts';
import { matchLabel, useMatchList, useRoundList, useTournamentList } from '../LiveSourceBar.tsx';
import { useDataSource, useDesignerReadOnly } from '../shell/DesignerContext.tsx';
import { cx } from '../ui.tsx';

export interface LiveSourcePickerViewProps {
  defaults: LayoutDefaults;
  onDefaults(patch: Partial<LayoutDefaults>): void;
  /** Preview-only pinned match; null = follow the operator's selected match. */
  matchId: string | null;
  onMatch(id: string | null): void;
  /** Engine phase, shown as the connection state. */
  phase?: string;
  readOnly?: boolean;
  /** Pro: also show what the PUBLISHED overlay follows (defaults.matchMode). */
  showMatchMode?: boolean;
}

const FOLLOW = '__follow__';

const PHASE_TEXT: Record<string, [string, 'ok' | 'wait' | 'bad']> = {
  IDLE: ['not connected', 'wait'],
  CONNECTING: ['connecting…', 'wait'],
  HYDRATING: ['loading…', 'wait'],
  CONNECTED: ['connected · live', 'ok'],
  DEGRADED: ['live via cloud', 'ok'],
  RECONNECTING: ['reconnecting…', 'wait'],
  REHYDRATING: ['catching up…', 'wait'],
  RELAY_OFFLINE: ['relay offline — start the desktop app', 'bad'],
  UPSTREAM_OFFLINE: ['server unreachable', 'bad'],
  STALE: ['no updates lately', 'bad'],
  DESTROYED: ['disconnected', 'bad'],
};

const sel = 'h-6 min-w-0 truncate rounded border border-red-400/30 bg-neutral-950 px-1 text-[11px] text-slate-100 outline-none focus:border-amber-400/60 disabled:opacity-60';

/** Pure view (testable without the shell). */
export function LiveSourcePickerView({ defaults, onDefaults, matchId, onMatch, phase, readOnly, showMatchMode }: LiveSourcePickerViewProps) {
  const tid = defaults.tournamentId;
  const rid = defaults.roundId;
  const tQuery = useTournamentList();
  const rQuery = useRoundList(tid);
  const mQuery = useMatchList(tid, rid);
  const tournaments = tQuery.data || [];
  const rounds = (tid && rQuery.data) || [];
  const matches = (tid && rid && mQuery.data) || [];
  const ready = !!(tid && rid);
  const failed = !!((tQuery.error && !tQuery.data) || (rQuery.error && !rQuery.data) || (mQuery.error && !mQuery.data));
  const ph = phase ? PHASE_TEXT[phase] : undefined;
  const hint = !ready
    ? 'Pick a tournament and round to connect, or switch to Sample.'
    : matchId
      ? 'Preview pinned to this match (published overlays follow the selected match unless the URL pins one).'
      : 'Follows the match selected in the dashboard, like the published overlay.';

  return (
    <div className="flex h-8 max-w-[520px] min-w-0 items-center gap-1.5 text-[11px] text-slate-300" data-testid="live-source-picker" title={hint}>
      <select
        aria-label="Tournament"
        className={cx(sel, 'w-40')}
        value={tid || ''}
        disabled={readOnly}
        onChange={(e) => { if (readOnly) return; onMatch(null); onDefaults({ tournamentId: e.target.value || null, roundId: null }); }}
      >
        <option value="">{tQuery.loading && !tQuery.data ? 'Loading…' : tournaments.length ? 'Tournament…' : 'No tournaments'}</option>
        {tournaments.map((t) => <option key={t._id} value={t._id}>{t.tournamentName || t._id}</option>)}
      </select>
      <select
        aria-label="Round"
        className={cx(sel, 'w-28')}
        value={rid || ''}
        disabled={readOnly || !tid}
        onChange={(e) => { if (readOnly) return; onMatch(null); onDefaults({ roundId: e.target.value || null }); }}
      >
        <option value="">{!tid ? 'Round…' : rQuery.loading && !rQuery.data ? 'Loading…' : rounds.length ? 'Round…' : 'No rounds'}</option>
        {rounds.map((r) => <option key={r._id} value={r._id}>{r.roundName || (r.roundNumber != null ? `Round ${r.roundNumber}` : r._id)}</option>)}
      </select>
      <select
        aria-label="Match"
        className={cx(sel, 'w-32')}
        value={matchId || FOLLOW}
        disabled={!ready}
        onChange={(e) => onMatch(!e.target.value || e.target.value === FOLLOW ? null : e.target.value)}
      >
        <option value={FOLLOW}>Follow selected</option>
        {matches.map((m) => <option key={m._id} value={m._id}>{matchLabel(m)}</option>)}
      </select>
      {showMatchMode && (
        <select
          aria-label="Published overlay follows"
          title="What the published overlay follows by default (URL ?mode= overrides)"
          className={cx(sel, 'w-24')}
          value={defaults.matchMode || 'selectedMatch'}
          disabled={readOnly}
          onChange={(e) => { if (!readOnly) onDefaults({ matchMode: e.target.value as LayoutDefaults['matchMode'] }); }}
        >
          <option value="selectedMatch">OBS: selected</option>
          <option value="liveMatch">OBS: live match</option>
        </select>
      )}
      {failed
        ? <span className="truncate text-red-300" title="Could not load the list — check your connection and login.">list failed</span>
        : !ready
          ? <span className="truncate text-amber-200">pick tournament + round</span>
          : phase && (
            <span
              className={cx('truncate', ph?.[1] === 'ok' ? 'text-emerald-300' : ph?.[1] === 'bad' ? 'text-red-300' : 'text-amber-200')}
              title={phase}
              data-testid="live-phase"
            >
              ● {ph?.[0] || phase.toLowerCase()}
            </span>
          )}
    </div>
  );
}

/** Connected version for TestDock: reads the editor's data source; nothing unless on Live. */
export function LiveSourcePicker({ showMatchMode }: { showMatchMode?: boolean } = {}) {
  const ds = useDataSource();
  const readOnly = useDesignerReadOnly();
  if (ds.mode !== 'live' || !ds.defaults) return null;
  return (
    <LiveSourcePickerView
      defaults={ds.defaults}
      onDefaults={ds.setDefaults}
      matchId={ds.previewMatchId}
      onMatch={ds.setPreviewMatchId}
      phase={ds.phase}
      readOnly={readOnly}
      showMatchMode={showMatchMode}
    />
  );
}
