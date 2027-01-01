/* ============================================================================
   THEME13 · Live Stats — BGIS-style team list (reference: the user's
   stats12.PNG), with a #1 card of the leading team's 4 player photos on top.
   ----------------------------------------------------------------------------
     TOP CARD   chamfered shape (top-right corner cut), radial accent glow
                behind the 4 photos (grey when dead; no lines between them), a big
                faint upright "1", band with a slanted tab (upright #1) · logo · tag · points.
                Like a row: ELIMINATED sweep on a wipe, RECALLED banner,
                bullet while firing, orange glow while observed.
     HEADER     #  | TEAM | FIN. | TOT. PTS. | STATUS | RECALL (Rondo)
     ROWS       accent rank + team cells, WHITE number + status cells,
                4 tall bars a team (alive / knocked / eliminated), bolts.
                Rank → bullet while the team is firing (API on).
                Orange glow on the team the in-game observer is watching
                (local relay /local/feed/observing-player, no cloud traffic).
     LEGEND     ■ ALIVE  ■ KNOCKED  ■ ELIMINATED  ⚡ RECALL

   FIN.      = this game's kills. TOT. PTS. = previous total + this game's
   kills; the order is the same (useSortedTeams 'liveUntilDead'), re-sorted on
   every kill. Manual events (round API off): no knocks, no health, no firing.
   LiveData (../on-screen/LiveData.tsx) is this same table in mode 'data':
   no TOT. PTS. column, the #1 card shows FIN. instead of PTS, and the order
   is this match's own standings (useSortedTeams 'live': placement points,
   then kills).
   ========================================================================== */

import React, { memo, useCallback, useEffect, useMemo, useRef, useState, createContext, useContext } from 'react';
import { useSortedTeams, isPlayerDead, isRondoMap, Player, SortedTeam } from '../../shared/hooks/unsortteams';
import { useRecallEvents, useRecallsUsed, useRecallBanner, RecallEvent, RecallsUsed } from '../../shared/hooks/recallEvents';
import { useObservedTeamId } from '../../shared/hooks/observedPlayer';
import RecalledOverlay from '../../shared/components/RecalledOverlay';
import SmashPointBar from '../../shared/components/SmashPointBar';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { playerPhoto } from '../../shared/playerPhoto';
import { characterForPlayer } from '../../shared/defaultCharacter';
import { EASE_STEP, DUR_REORDER } from '../shell';
import { FONT, FONT_HEAD, WHITE, apiOn, palette, mix, hexA, Theme13Palette } from '../kit';
import type { TableProps } from '../table';

/* ── geometry (1920×1080 canvas) ── */
const PANEL_W = 360; // slim, the same as Theme10
const PANEL_RIGHT = 16;
const TOP = 14; // near the top, like Theme10
const CARD_H = 196;
const BAND_H = 42;
const CHAMFER = 34; // the card's cut top-right corner
const HEADER_H = 28;
const LEGEND_H = 30;
const BOTTOM_ROOM = 56; // Smash Point bar + margin
const ROW_GAP = 1;
const COL = { rank: 38, logo: 40, fin: 44, tot: 62, status: 52, recall: 48 };

const KNOCK_C = '#F2C230';
const DEAD_C = '#D0142C';
const OBSERVE_C = '#FF8A1F';
const INK_TEXT = '#140f1f';

const teamPoints = (t: any): number =>
  Number(t?.totalPoints ?? t?.points ?? Number(t?.placePoints ?? 0) + Number(t?.totalKills ?? 0)) || 0;
const recallKey = (p: any): string => String(p?.uId ?? p?._id ?? p?.playerName ?? '');
const tagOf = (t: any): string => String(t?.teamTag ?? t?.teamName ?? '').toUpperCase();
const teamKeyOf = (t: any): string => String(t?._id ?? t?.teamId ?? '');
const isFiring = (t: any, api: boolean) => api && (!!t?.hasFiring || (t?.players || []).some((p: any) => p?.isFiring));

interface Colors { alive: string; row: string; rowAlt: string; head: string; line: string }
interface Ctx { pal: Theme13Palette; c: Colors; api: boolean; recall: RecallsUsed; observedId: string; data: boolean }
const StatsCtx = createContext<Ctx>({
  pal: palette(null), c: { alive: '#000', row: '#000', rowAlt: '#000', head: '#000', line: '#ccc' }, api: false, recall: { on: false, used: {} }, observedId: '', data: false,
});

const KEYFRAMES = `
@keyframes t13-ls-row { from { opacity: 0; transform: translateX(36px); } to { opacity: 1; transform: none; } }
@keyframes t13-ls-tick { 0% { transform: translateY(70%); opacity: 0; } 100% { transform: none; opacity: 1; } }
@keyframes t13-ls-panel { from { clip-path: inset(0 0 0 100%); } to { clip-path: inset(0 0 0 0); } }
@keyframes t13-ls-photo { from { opacity: 0; transform: translateY(24px); } to { opacity: 1; transform: none; } }
@keyframes t13-ls-glow { 0%, 100% { opacity: .75; } 50% { opacity: 1; } }
@keyframes t13-ls-bullet { 0%, 100% { transform: translateX(-2px); } 50% { transform: translateX(3px); } }
@keyframes t13-ls-streak { 0%, 60% { transform: translateX(-140%) skewX(-24deg); } 100% { transform: translateX(460%) skewX(-24deg); } }
.t13-ls-row { animation: t13-ls-row 380ms cubic-bezier(.16,1,.3,1) both; }
.t13-ls-tick { display: inline-block; animation: t13-ls-tick 240ms cubic-bezier(.16,1,.3,1) both; }
.t13-ls-panel { animation: t13-ls-panel 520ms cubic-bezier(.16,1,.3,1) both; }
.t13-ls-photo { animation: t13-ls-photo 460ms cubic-bezier(.16,1,.3,1) both; }
.t13-ls-glow { animation: t13-ls-glow 1.6s ease-in-out infinite; }
.t13-ls-bullet { animation: t13-ls-bullet 420ms ease-in-out infinite; }
`;

/* ── one tall bar per player: alive (accent), knocked (yellow), eliminated (red) ── */
const StatusBar = memo(
  ({ player, api, height, width, alive }: { player: Player; api: boolean; height: number; width: number; alive: string }) => {
    const dead = isPlayerDead(player);
    const knocked = api && player.liveState === 4;
    const ratio = dead ? 1 : api ? Math.max(0.08, Math.min(1, (player.health ?? 100) / (player.healthMax || 100))) : 1;
    const color = dead ? DEAD_C : knocked ? KNOCK_C : alive;
    return (
      <div data-bar={dead ? 'dead' : knocked ? 'knocked' : 'alive'} style={{ position: 'relative', width, height, background: 'rgba(20,15,31,.08)' }}>
        <div style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: `${(knocked ? 1 : ratio) * 100}%`, background: color, transition: 'height 300ms ease, background-color 300ms ease' }} />
      </div>
    );
  },
  (a, b) =>
    a.player.health === b.player.health && a.player.healthMax === b.player.healthMax && a.player.liveState === b.player.liveState &&
    a.player.bHasDied === b.player.bHasDied && a.api === b.api && a.height === b.height && a.width === b.width && a.alive === b.alive
);
StatusBar.displayName = 'StatusBar';

const Bolt = ({ available, height }: { available: boolean; height: number }) => (
  <svg width={height * 0.5} height={height} viewBox="0 0 16 32" style={{ display: 'block', flex: 'none' }} aria-hidden>
    <path d="M7 0 H16 L11.5 12 H16 L4 32 L6.5 17 H0.5 Z" fill={available ? WHITE : 'rgba(255,255,255,0.1)'} stroke={available ? WHITE : 'rgba(255,255,255,0.35)'} strokeWidth={1.2} />
  </svg>
);

/** The firing bullet (same shape as Theme10's): it takes the rank's place while the team shoots. */
const BulletIcon = ({ size, color = WHITE }: { size: number; color?: string }) => (
  <svg className="t13-ls-bullet" data-firing="1" viewBox="0 0 40 16" width={size} height={size * 0.4} aria-label="firing" style={{ display: 'block', flex: 'none' }}>
    <rect x="0" y="5" width="6" height="2" fill={color} opacity="0.5" />
    <rect x="0" y="9" width="9" height="2" fill={color} opacity="0.5" />
    <path d="M12 3 H30 C35 3 39 6 40 8 C39 10 35 13 30 13 H12 Z" fill={color} />
  </svg>
);

/** The orange glow of the observed team (a pulsing inner edge + soft wash, drawn over its box). */
const ObservedGlow = ({ clip }: { clip?: string }) => (
  <div
    data-observed="1"
    className="t13-ls-glow"
    style={{
      position: 'absolute', inset: 0, zIndex: 6, pointerEvents: 'none', clipPath: clip,
      boxShadow: `inset 0 0 0 2px ${OBSERVE_C}, inset 0 0 18px ${hexA(OBSERVE_C, 0.85)}`,
      background: `linear-gradient(90deg, ${hexA(OBSERVE_C, 0.32)} 0%, ${hexA(OBSERVE_C, 0)} 60%)`,
    }}
  />
);

/** ELIMINATED fires once on every wipe (a Rondo recall can bring a team back). */
function useWipeSweep(dead: boolean) {
  const wasDead = useRef(dead);
  const [sweepKey, setSweepKey] = useState(0);
  const [sweep, setSweep] = useState(false);
  const done = useCallback(() => setSweep(false), []);
  useEffect(() => {
    if (dead && !wasDead.current) { setSweepKey((k) => k + 1); setSweep(true); }
    if (!dead && wasDead.current) setSweep(false);
    wasDead.current = dead;
  }, [dead]);
  return { sweep, sweepKey, done };
}

/* ── ELIMINATED sweep on a wipe (2.5 s in, 3.3 s gone, like the shared table) ── */
const EliminatedSweep = memo(({ size, onDone }: { size: number; onDone: () => void }) => {
  const { pal } = useContext(StatsCtx);
  const [phase, setPhase] = useState<'in' | 'out'>('in');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setOpen(true));
    const t1 = setTimeout(() => setPhase('out'), 2500);
    const t2 = setTimeout(onDone, 3300);
    return () => { cancelAnimationFrame(raf); clearTimeout(t1); clearTimeout(t2); };
  }, [onDone]);
  const shown = phase === 'in' && open;
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 20, overflow: 'hidden', pointerEvents: 'none' }}>
      <div
        style={{
          position: 'absolute', top: 0, left: 0, height: '100%', width: shown ? '100%' : '0%',
          background: `linear-gradient(90deg, ${DEAD_C} 0%, ${mix(pal.gold, '#000000', 0.4)} 100%)`,
          transition: phase === 'in' ? 'width 1s cubic-bezier(.22,1,.36,1)' : 'width .5s cubic-bezier(.55,0,1,.45)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: size, letterSpacing: '0.14em', color: WHITE, opacity: shown ? 1 : 0, transition: 'opacity .25s ease .4s', whiteSpace: 'nowrap' }}>
          ELIMINATED
        </span>
      </div>
    </div>
  );
});
EliminatedSweep.displayName = 'EliminatedSweep';

/* ── top card: the #1 team's 4 players ── */
const CARD_CLIP = `polygon(0 0, calc(100% - ${CHAMFER}px) 0, 100% ${CHAMFER}px, 100% 100%, 0 100%)`;

const TopCard = memo(({ team, recallEvents }: { team: SortedTeam; recallEvents: RecallEvent[] }) => {
  const { pal, c, api, observedId, data } = useContext(StatsCtx);
  const roster = team.players || [];
  // always 4 spots: a missing player gets a default character
  const people: any[] = [0, 1, 2, 3].map((k) => roster[k] ?? { _id: `${team._id}-x${k}`, playerName: `${tagOf(team)}#${k}` });
  const key = teamKeyOf(team);
  const dead = !!team.isAllDead;
  const { sweep, sweepKey, done } = useWipeSweep(dead);
  const cardRecalls = useMemo(() => recallEvents.filter((e) => e.teamId === key), [recallEvents, key]);
  const { current: recalled, onDone: recallDone } = useRecallBanner(cardRecalls);
  const observed = !!observedId && observedId === String(team.teamId ?? team._id ?? '');
  const firing = isFiring(team, api);
  const light = mix(pal.gold, '#FFFFFF', 0.45);
  const photoW = (PANEL_W - 40) / 4;
  const TAB_W = 62;
  return (
    <div data-testid="t13-top-card" style={{ position: 'relative', height: CARD_H, filter: 'drop-shadow(0 8px 18px rgba(0,0,0,.45))' }}>
      <div style={{ position: 'absolute', inset: 0, clipPath: CARD_CLIP, overflow: 'hidden', background: `linear-gradient(165deg, ${mix(pal.gold, '#000000', 0.25)} 0%, ${mix(pal.gold, '#000000', 0.62)} 55%, ${c.head} 100%)` }}>
        {/* glow behind the players */}
        <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse 70% 80% at 58% 70%, ${hexA(light, 0.55)} 0%, ${hexA(pal.gold, 0.25)} 40%, rgba(0,0,0,0) 72%)` }} />
        {/* big faint "1" */}
        <div style={{ position: 'absolute', left: 4, top: -34, fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 210, lineHeight: 1, color: hexA(WHITE, 0.1) }}>1</div>
        {/* a light streak across now and then */}
        <div style={{ position: 'absolute', top: -20, bottom: -20, left: 0, width: 60, background: `linear-gradient(90deg, rgba(255,255,255,0), ${hexA(WHITE, 0.22)}, rgba(255,255,255,0))`, animation: 't13-ls-streak 6s ease-in-out infinite' }} />
        {/* the players */}
        <div style={{ position: 'absolute', left: 40, right: 0, top: 8, bottom: BAND_H, display: 'flex', alignItems: 'flex-end' }}>
          {people.map((p, i) => {
            const gone = roster[i] ? isPlayerDead(p) : false;
            return (
              <div key={p._id || i} className="t13-ls-photo" style={{ position: 'relative', width: photoW, height: '100%', flex: 'none', animationDelay: `${i * 80}ms` }}>
                <img
                  src={playerPhoto(p.picUrl) || characterForPlayer(p)}
                  alt=""
                  onError={(e) => { (e.target as HTMLImageElement).src = characterForPlayer(p); }}
                  style={{ position: 'absolute', left: -8, bottom: 0, width: photoW + 16, height: '100%', objectFit: 'cover', objectPosition: 'top center', filter: gone ? 'grayscale(1) brightness(.5)' : 'drop-shadow(0 0 6px rgba(0,0,0,.35))', transition: 'filter 400ms ease' }}
                />
              </div>
            );
          })}
        </div>
        {/* band: slanted #1 tab · logo · tag · points */}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: BAND_H, display: 'flex', alignItems: 'stretch', background: `linear-gradient(90deg, ${c.head} 0%, ${mix(pal.gold, '#000000', 0.55)} 100%)`, boxShadow: `0 -2px 0 ${pal.gold}, 0 -6px 14px ${hexA(pal.gold, 0.45)}` }}>
          <div style={{ width: TAB_W, flex: 'none' }} />
          <div style={{ width: COL.logo + 6, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 5, boxSizing: 'border-box' }}>
            <TeamLogo logo={team.teamLogo} flag={team.teamFlag} fallback="/def_logo.png" alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          </div>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', paddingLeft: 6, fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 36, lineHeight: 1, color: WHITE, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{tagOf(team)}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 14px 0 26px', background: WHITE, color: INK_TEXT, fontFamily: FONT, fontWeight: 800, clipPath: 'polygon(16px 0, 100% 0, 100% 100%, 0 100%)' }}>
            <span style={{ fontSize: 36, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{data ? team.totalKills ?? 0 : teamPoints(team)}</span>
            <span style={{ fontSize: 18, letterSpacing: '0.06em' }}>{data ? 'FIN.' : 'PTS'}</span>
          </div>
        </div>
      </div>
      {/* #1 tab: a slanted block rising out of the band (bullet while firing) */}
      <div style={{ position: 'absolute', left: 0, bottom: 0, width: TAB_W, height: BAND_H + 16, zIndex: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `linear-gradient(160deg, ${light} 0%, ${pal.gold} 55%, ${mix(pal.gold, '#000000', 0.3)} 100%)`, clipPath: 'polygon(0 0, 100% 0, 80% 100%, 0 100%)', paddingRight: 10, boxSizing: 'border-box' }}>
        {firing
          ? <BulletIcon size={38} />
          : <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 42, lineHeight: 1, color: WHITE, textShadow: '0 2px 6px rgba(0,0,0,.35)' }}>#1</span>}
      </div>
      {observed && <ObservedGlow clip={CARD_CLIP} />}
      {sweep && (
        <div style={{ position: 'absolute', inset: 0, clipPath: CARD_CLIP, zIndex: 20 }}>
          <EliminatedSweep key={sweepKey} size={40} onDone={done} />
        </div>
      )}
      {recalled && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: BAND_H, zIndex: 21, overflow: 'hidden' }}>
          <RecalledOverlay key={recalled.bannerKey} playerName={recalled.playerName} rowHeight={BAND_H} onDone={recallDone} />
        </div>
      )}
    </div>
  );
});
TopCard.displayName = 'TopCard';

/* ── the cells of one row ── */
const Cells = memo(({ team, rank, rowH }: { team: any; rank: number; rowH: number }) => {
  const { api, recall, c, data } = useContext(StatsCtx);
  const dead = !!team.isAllDead;
  const players: Player[] = team.players || [];
  const num = Math.max(20, Math.round(rowH * 0.62));
  const barH = Math.min(30, Math.round(rowH * 0.64));
  const n = Math.max(1, players.length);
  const barW = Math.max(4, Math.min(9, Math.floor((COL.status - 14 - (n - 1) * 4) / n)));
  const cell: React.CSSProperties = { flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontWeight: 800, lineHeight: 1 };
  const white: React.CSSProperties = { ...cell, background: WHITE, color: dead ? 'rgba(20,15,31,.4)' : INK_TEXT, fontSize: num, fontVariantNumeric: 'tabular-nums', overflow: 'hidden', borderRight: `1px solid ${c.line}` };
  const firing = isFiring(team, api);
  const pts = teamPoints(team);
  const kills = team.totalKills ?? 0;
  const fade = dead ? 0.45 : 1;

  return (
    <div style={{ display: 'flex', alignItems: 'stretch', height: '100%', width: '100%' }}>
      <div style={{ ...cell, width: COL.rank, color: WHITE, fontSize: num, fontVariantNumeric: 'tabular-nums', opacity: dead ? 0.6 : 1 }}>
        {firing ? <BulletIcon size={COL.rank - 8} /> : rank}
      </div>
      <div style={{ ...cell, width: COL.logo, padding: 3, boxSizing: 'border-box', filter: dead ? 'grayscale(1)' : 'none', opacity: fade }}>
        <TeamLogo logo={team.teamLogo} flag={team.teamFlag} fallback="/def_logo.png" alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
      </div>
      <div style={{ ...cell, flex: 1, minWidth: 0, justifyContent: 'flex-start', paddingLeft: 5, color: WHITE, opacity: dead ? 0.55 : 1, fontSize: Math.max(20, Math.round(rowH * 0.64)), letterSpacing: '0.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {tagOf(team)}
      </div>
      <div style={{ ...white, width: COL.fin }}>
        <span key={kills} className="t13-ls-tick">{kills}</span>
      </div>
      {!data && (
        <div style={{ ...white, width: COL.tot }}>
          <span key={pts} className="t13-ls-tick">{pts}</span>
        </div>
      )}
      <div style={{ ...cell, width: COL.status, gap: 4, background: WHITE }}>
        {players.length === 0
          ? <span style={{ color: 'rgba(20,15,31,.45)', fontSize: Math.max(16, Math.round(rowH * 0.4)), letterSpacing: '0.1em' }}>MISS</span>
          : players.map((p) => <StatusBar key={p._id} player={p} api={api} height={barH} width={barW} alive={c.alive} />)}
      </div>
      {recall.on && (
        <div style={{ ...cell, width: COL.recall, gap: 2, opacity: fade }}>
          {players.map((p) => <Bolt key={p._id} available={(recall.used[recallKey(p)] || 0) < 1} height={Math.min(Math.round(barH * 0.9), Math.floor((COL.recall - 6) / Math.max(1, players.length)) * 2)} />)}
        </div>
      )}
    </div>
  );
});
Cells.displayName = 'Cells';

/* ── one positioned row ── */
const Row = memo(({ team, index, rowH, ready, recallEvents }: { team: any; index: number; rowH: number; ready: boolean; recallEvents: RecallEvent[] }) => {
  const { c, observedId, recall, data } = useContext(StatsCtx);
  // the dark cells (rank · logo · tag) end where the white FIN cell starts
  const darkW = PANEL_W - COL.fin - (data ? 0 : COL.tot) - COL.status - (recall.on ? COL.recall : 0);
  const dead = !!team.isAllDead;
  const { sweep, sweepKey, done } = useWipeSweep(dead);
  const delay = useRef(Math.min(index, 20) * 28).current;
  const teamKey = teamKeyOf(team);
  const rowRecalls = useMemo(() => recallEvents.filter((e) => e.teamId === teamKey), [recallEvents, teamKey]);
  const { current: recalled, onDone: recallDone } = useRecallBanner(rowRecalls);
  const observed = !!observedId && observedId === String(team.teamId ?? team._id ?? '');
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: index * (rowH + ROW_GAP), height: rowH, zIndex: observed ? 5 : undefined, transition: ready ? `top ${DUR_REORDER}ms ${EASE_STEP}` : 'none' }}>
      <div className="t13-ls-row" style={{ animationDelay: `${delay}ms`, position: 'relative', height: '100%', background: dead ? 'rgba(18,14,26,.94)' : index % 2 ? c.rowAlt : c.row }}>
        {team.hasOutsideBlueCircle && !dead && (
          <div data-zone="1" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: darkW, background: 'linear-gradient(90deg, rgba(59,139,255,0) 20%, rgba(59,139,255,.45))', pointerEvents: 'none' }} />
        )}
        <Cells team={team} rank={index + 1} rowH={rowH} />
        {observed && <ObservedGlow />}
        {sweep && <EliminatedSweep key={sweepKey} size={Math.min(32, Math.round(rowH * 0.6))} onDone={done} />}
        {recalled && <RecalledOverlay key={recalled.bannerKey} playerName={recalled.playerName} rowHeight={rowH} onDone={recallDone} />}
      </div>
    </div>
  );
});
Row.displayName = 'Row';

const Swatch = ({ color }: { color: string }) => <span style={{ display: 'inline-block', width: 14, height: 12, background: color, outline: '1px solid rgba(255,255,255,.85)' }} />;
const Key = ({ color, label }: { color: React.ReactNode; label: string }) => (
  <span data-key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
    {typeof color === 'string' ? <Swatch color={color} /> : color}
    {label}
  </span>
);

/* ── the table ── */
/** mode 'stats' = Live Stats (total points, total order); 'data' = Live Data (this match only, match order) */
export const LiveTable: React.FC<TableProps & { mode?: 'stats' | 'data' }> = ({ tournament, round, match, matchData, overallData, mode = 'stats' }) => {
  const data = mode === 'data';
  const teams: SortedTeam[] = useSortedTeams(matchData, overallData, data ? 'live' : 'liveUntilDead');
  const recallEvents = useRecallEvents(matchData, match as any);
  const recall = useRecallsUsed(matchData, match as any, recallEvents);
  const observedId = useObservedTeamId(matchData?.teams);
  const api = apiOn(round);
  const isRondo = isRondoMap(match?.map);
  const pal = useMemo(() => palette(tournament), [tournament]);
  const c = useMemo<Colors>(() => ({
    alive: mix(pal.gold, '#000000', 0.35),
    row: mix(pal.gold, '#000000', 0.5),
    rowAlt: mix(pal.gold, '#000000', 0.58),
    head: mix(pal.gold, '#000000', 0.72),
    line: 'rgba(20,15,31,.14)',
  }), [pal]);
  const ctx = useMemo<Ctx>(() => ({ pal, c, api, recall, observedId, data }), [pal, c, api, recall, observedId, data]);

  const [ready, setReady] = useState(false);
  useEffect(() => { const raf = requestAnimationFrame(() => setReady(true)); return () => cancelAnimationFrame(raf); }, []);

  const rowH = useMemo(() => {
    const avail = 1080 - TOP - CARD_H - HEADER_H - LEGEND_H - BOTTOM_ROOM;
    const n = Math.max(1, teams.length);
    // like Theme10: tall rows (up to 52 px) that stop growing with few teams; 28 px floor fits 25 teams
    return Math.max(28, Math.min(52, Math.floor(avail / n) - ROW_GAP));
  }, [teams.length]);

  if (!matchData) {
    return (
      <div style={{ width: 1920, height: 1080, position: 'relative' }}>
        <div style={{ position: 'absolute', right: PANEL_RIGHT, top: TOP, color: WHITE, fontFamily: FONT, fontSize: 28 }}>No match data</div>
      </div>
    );
  }

  const head: React.CSSProperties = { flex: 'none', textAlign: 'center', fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 18, letterSpacing: 0, color: WHITE, lineHeight: 1, whiteSpace: 'nowrap' };
  const listH = teams.length * (rowH + ROW_GAP);
  const leader = teams[0];

  return (
    <StatsCtx.Provider value={ctx}>
      <div style={{ width: 1920, height: 1080, position: 'relative' }}>
        <style>{KEYFRAMES}</style>
        <div className="t13-ls-panel" style={{ position: 'absolute', right: PANEL_RIGHT, top: TOP, width: PANEL_W }}>
          {leader && <TopCard key={`${matchData?._id ?? 'nomatch'}:${teamKeyOf(leader)}`} team={leader} recallEvents={recallEvents} />}
          <div style={{ boxShadow: '0 10px 30px rgba(0,0,0,.45)' }}>
            <div style={{ height: HEADER_H, display: 'flex', alignItems: 'center', background: c.head }}>
              <span style={{ ...head, width: COL.rank }}>#</span>
              <span style={{ ...head, flex: 1, textAlign: 'left', paddingLeft: COL.logo + 5 }}>TEAM</span>
              <span style={{ ...head, width: COL.fin }}>FIN.</span>
              {!data && <span style={{ ...head, width: COL.tot }}>TOT. PTS.</span>}
              <span style={{ ...head, width: COL.status }}>STATUS</span>
              {recall.on && <span style={{ ...head, width: COL.recall }}>RECALL</span>}
            </div>
            <div style={{ position: 'relative', height: listH, background: c.head }}>
              {teams.map((team, i) => (
                <Row key={`${matchData?._id ?? 'nomatch'}:${team._id}`} team={team} index={i} rowH={rowH} ready={ready} recallEvents={recallEvents} />
              ))}
            </div>
            <div data-testid="t12-legend" style={{ height: LEGEND_H, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: isRondo ? 8 : 16, background: c.head, borderTop: `2px solid ${pal.gold}`, fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 17, letterSpacing: '0.03em', color: WHITE }}>
              <Key color={c.alive} label="ALIVE" />
              {api && <Key color={KNOCK_C} label="KNOCKED" />}
              <Key color={DEAD_C} label="ELIMINATED" />
              {isRondo && <Key label="RECALL" color={<Bolt available height={16} />} />}
            </div>
          </div>
          <div style={{ marginTop: 10, width: PANEL_W }}>
            <SmashPointBar match={match as any} tournament={tournament as any} height={30} />
          </div>
        </div>
      </div>
    </StatsCtx.Provider>
  );
};

const LiveStats: React.FC<TableProps> = (props) => <LiveTable {...props} mode="stats" />;

export default LiveStats;
