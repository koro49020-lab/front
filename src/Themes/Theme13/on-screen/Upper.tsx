/* ============================================================================
   THEME13 · Upper — top 5 alive teams side by side across the top (rows from
   the user's upper.PNG), styled like Theme13 LiveStats (accent shades, white
   number/status cells, AGENCYB).
   ----------------------------------------------------------------------------
   One card per leading alive team (this match's order, 'live'), left → right:
     PHOTOS all 4 players' photos on an accent glow, like LiveStats' #1 card
            (a default character fills a missing photo; grey when dead, red
            tint while knocked)
     ROW    slanted accent rank tab (bullet while firing) · logo + TAG on the
            dark accent shade · white PTS cell · white STATUS cell with 4 tall
            bars (alive accent shade / knocked yellow / eliminated red)
     STRIP  dark strip under the row, accent top line, that CHANGES every 6 s:
              API on  → WWCD ——— 38.08%  ⇄  frag · smoke · molly · stun
              API off → KILLS n · ALIVE n/4 (no API-only numbers, no switch)
   Orange glow on the team the in-game observer is watching; blue wash while
   outside the zone. Rows glide when the order changes; a wiped team slides out.
   Data: useSortedTeams 'live', wwcdChance (share of the alive field, so the
   shown numbers read like the reference), useLocalTeamThrowables (by slot).
   ========================================================================== */

import React, { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MatchData, useSortedTeams, isPlayerDead, Player } from '../../shared/hooks/unsortteams';
import { useLocalTeamThrowables, ThrowableKind } from '../../shared/hooks/useLocalTeamThrowables';
import { useObservedTeamId } from '../../shared/hooks/observedPlayer';
import { wwcdChance } from '../../shared/hooks/liveDerived';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { FONT, FONT_HEAD, WHITE, apiOn, palette, mix, hexA, Theme13Palette } from '../kit';
import { playerPhoto } from '../../shared/playerPhoto';
import { characterForPlayer } from '../../shared/defaultCharacter';

interface UpperProps {
  tournament: { _id?: string; tournamentName?: string; primaryColor?: string; secondaryColor?: string };
  round?: { apiEnable?: boolean } | null;
  match?: any;
  matchData?: MatchData | null;
}

/* ── geometry (1920×1080 canvas) ── */
const MAX_TEAMS = 5;
const TOP = 14;
const COL = { rank: 46, logo: 50, tag: 104, pts: 66, status: 92 };
const ROW_W = COL.rank + COL.logo + COL.tag + COL.pts + COL.status; // 358
const ROW_H = 56;
const PHOTO_H = 150;
const STRIP_W = ROW_W;
const STRIP_H = 30;
const GAP = 14; // between cards
const SWITCH_MS = 6000;
const LEAVE_MS = 420;
const MOVE_MS = 460;
const BAR_W = 10;
const BAR_H = 36;

const KNOCK_C = '#F2C230';
const DEAD_C = '#D0142C';
const OBSERVE_C = '#FF8A1F';
const INK_TEXT = '#140f1f';

const tagOf = (t: any): string => String(t?.teamTag ?? t?.teamName ?? '').toUpperCase();
const isFiring = (t: any, api: boolean) => api && (!!t?.hasFiring || (t?.players || []).some((p: any) => p?.isFiring));

const KEYFRAMES = `
@keyframes t13-up-in    { from { opacity: 0; transform: translateY(-30px); } to { opacity: 1; transform: none; } }
@keyframes t13-up-leave { to { opacity: 0; transform: translateY(-30px) scale(.94); } }
@keyframes t13-up-photo { from { opacity: 0; transform: translateY(24px); } to { opacity: 1; transform: none; } }
.t13-up-photo { animation: t13-up-photo 460ms cubic-bezier(.16,1,.3,1) both; }
@keyframes t13-up-tick  { 0% { transform: translateY(70%); opacity: 0; } 100% { transform: none; opacity: 1; } }
@keyframes t13-up-swap  { from { opacity: 0; transform: translateY(100%); } to { opacity: 1; transform: none; } }
@keyframes t13-up-glow  { 0%, 100% { opacity: .75; } 50% { opacity: 1; } }
@keyframes t13-up-bullet { 0%, 100% { transform: translateX(-2px); } 50% { transform: translateX(3px); } }
.t13-up-in    { animation: t13-up-in 420ms cubic-bezier(.16,1,.3,1) both; }
.t13-up-leave { animation: t13-up-leave ${LEAVE_MS}ms cubic-bezier(.4,0,.6,1) forwards; }
.t13-up-tick  { display: inline-block; animation: t13-up-tick 240ms cubic-bezier(.16,1,.3,1) both; }
.t13-up-swap  { animation: t13-up-swap 420ms cubic-bezier(.16,1,.3,1) both; }
.t13-up-glow  { animation: t13-up-glow 1.6s ease-in-out infinite; }
.t13-up-bullet { animation: t13-up-bullet 420ms ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .t13-up-in, .t13-up-leave, .t13-up-tick, .t13-up-swap, .t13-up-glow, .t13-up-bullet { animation: none; } }
`;

/* ── one tall bar per player (same rule as LiveStats) ── */
const StatusBar = memo(
  ({ player, api, alive }: { player: Player; api: boolean; alive: string }) => {
    const dead = isPlayerDead(player);
    const knocked = api && player.liveState === 4;
    const ratio = dead ? 1 : api ? Math.max(0.08, Math.min(1, (player.health ?? 100) / (player.healthMax || 100))) : 1;
    const color = dead ? DEAD_C : knocked ? KNOCK_C : alive;
    return (
      <div data-bar={dead ? 'dead' : knocked ? 'knocked' : 'alive'} style={{ position: 'relative', width: BAR_W, height: BAR_H, background: 'rgba(20,15,31,.08)' }}>
        <div style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: `${(knocked ? 1 : ratio) * 100}%`, background: color, transition: 'height 300ms ease, background-color 300ms ease' }} />
      </div>
    );
  },
  (a, b) =>
    a.player.health === b.player.health && a.player.healthMax === b.player.healthMax && a.player.liveState === b.player.liveState &&
    a.player.bHasDied === b.player.bHasDied && a.api === b.api && a.alive === b.alive
);
StatusBar.displayName = 'StatusBar';

const BulletIcon = ({ size, color = WHITE }: { size: number; color?: string }) => (
  <svg className="t13-up-bullet" data-firing="1" viewBox="0 0 40 16" width={size} height={size * 0.4} aria-label="firing" style={{ display: 'block', flex: 'none' }}>
    <rect x="0" y="5" width="6" height="2" fill={color} opacity="0.5" />
    <rect x="0" y="9" width="9" height="2" fill={color} opacity="0.5" />
    <path d="M12 3 H30 C35 3 39 6 40 8 C39 10 35 13 30 13 H12 Z" fill={color} />
  </svg>
);

/* ── throwable icons (details in ink) ── */
type IconProps = { color: string; size?: number };
const INK = '#0B0709';
const FragIcon: React.FC<IconProps> = ({ color, size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    <circle cx="6.5" cy="5" r="2.2" fill="none" stroke={color} strokeWidth="1.6" />
    <rect x="9" y="4" width="6" height="4" rx="0.8" fill={color} />
    <path d="M14.5 4.2 L19.5 2 L20.6 3.6 L15.4 7.4 Z" fill={color} />
    <ellipse cx="12" cy="15.2" rx="6.6" ry="7.2" fill={color} />
    <path d="M5.6 13 H18.4 M5.6 17.4 H18.4 M9.6 8.4 V22 M14.4 8.4 V22" stroke={INK} strokeWidth="1.1" opacity="0.5" />
  </svg>
);
const SmokeIcon: React.FC<IconProps> = ({ color, size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    <circle cx="16.5" cy="6.5" r="3" fill={color} opacity="0.6" />
    <circle cx="20" cy="3.6" r="2.2" fill={color} opacity="0.45" />
    <circle cx="13.2" cy="3.4" r="2" fill={color} opacity="0.4" />
    <rect x="5.5" y="8.5" width="9" height="13.5" rx="1.6" fill={color} />
    <rect x="6.5" y="6.4" width="7" height="2.4" rx="0.6" fill={color} />
    <rect x="5.5" y="12" width="9" height="1.4" fill={INK} opacity="0.5" />
    <rect x="5.5" y="17.6" width="9" height="1.4" fill={INK} opacity="0.5" />
  </svg>
);
const MolotovIcon: React.FC<IconProps> = ({ color, size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    <path d="M12 0.4 C15 3.2 15.6 5 13.8 7.2 H10.2 C8.4 5 9.6 2.6 12 0.4 Z" fill={color} />
    <path d="M12 2.6 C13.4 4.2 13.5 5.4 12.6 6.8 H11.4 C10.6 5.4 11 4 12 2.6 Z" fill="#ffe14d" />
    <rect x="10.4" y="7" width="3.2" height="4" fill={color} opacity="0.75" />
    <path d="M7.5 13.2 Q7.5 11 9.7 11 H14.3 Q16.5 11 16.5 13.2 V21.2 Q16.5 22.6 15.1 22.6 H8.9 Q7.5 22.6 7.5 21.2 Z" fill={color} />
    <path d="M7.5 15.6 Q12 14.4 16.5 15.6" fill="none" stroke={INK} strokeWidth="1.1" opacity="0.5" />
  </svg>
);
const StunIcon: React.FC<IconProps> = ({ color, size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    <path d="M12 0.5 V3.6 M4.4 2.6 L6.4 5 M19.6 2.6 L17.6 5 M1.6 8.4 H4.4 M22.4 8.4 H19.6" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    <rect x="7" y="7.4" width="10" height="15" rx="1.8" fill={color} />
    <rect x="9" y="5.2" width="6" height="2.6" rx="0.6" fill={color} />
    <path d="M12.8 11 L9.8 16.2 H11.8 L11 20 L14.4 14.6 H12.4 L13.4 11 Z" fill={INK} opacity="0.75" />
  </svg>
);
// Only the spectated team's backpack is reported: numbers are from the last
// time the team was watched; never watched → dash.
const THROWABLES: { kind: ThrowableKind; label: string; color: string; Icon: React.FC<IconProps> }[] = [
  { kind: 'frag', label: 'FRAG', color: '#4ade80', Icon: FragIcon },
  { kind: 'smoke', label: 'SMOKE', color: '#e5e7eb', Icon: SmokeIcon },
  { kind: 'molotov', label: 'MOLLY', color: '#fb923c', Icon: MolotovIcon },
  { kind: 'stun', label: 'STUN', color: '#facc15', Icon: StunIcon },
];

/* ── strip faces ── */
const faceBase: React.CSSProperties = { position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', fontFamily: FONT_HEAD, fontWeight: 800, lineHeight: 1, color: WHITE };

const WwcdFace = ({ share, accent }: { share: number; accent: string }) => (
  <div className="t13-up-swap" data-face="wwcd" style={{ ...faceBase, padding: '0 12px 0 14px', gap: 10 }}>
    <span style={{ fontSize: 20, letterSpacing: '0.04em' }}>WWCD</span>
    <span style={{ flex: 1, height: 2, background: `linear-gradient(90deg, ${accent}, ${hexA(WHITE, 0.8)})` }} />
    <span style={{ fontSize: 21, fontVariantNumeric: 'tabular-nums', minWidth: 66, textAlign: 'right' }}>{share.toFixed(2)}%</span>
  </div>
);

const ItemsFace = ({ carried }: { carried: Record<ThrowableKind, number> | null }) => (
  <div className="t13-up-swap" data-face="items" style={{ ...faceBase, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', padding: '0 6px' }}>
    {THROWABLES.map(({ kind, label, color, Icon }) => {
      const count = carried ? carried[kind] ?? 0 : null;
      const empty = count === null || count === 0;
      return (
        <div key={kind} title={label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
          <span style={{ display: 'flex', opacity: empty ? 0.3 : 1, filter: empty ? 'grayscale(1)' : 'none' }}>
            <Icon color={color} size={22} />
          </span>
          <span style={{ fontSize: 21, color: empty ? 'rgba(255,255,255,0.35)' : WHITE, fontVariantNumeric: 'tabular-nums' }}>{count === null ? '–' : count}</span>
        </div>
      );
    })}
  </div>
);

const ManualFace = ({ kills, alive, total }: { kills: number; alive: number; total: number }) => (
  <div data-face="manual" style={{ ...faceBase, justifyContent: 'space-around', padding: '0 10px', fontSize: 20, letterSpacing: '0.04em' }}>
    <span>KILLS <b key={kills} className="t13-up-tick" style={{ fontSize: 22 }}>{kills}</b></span>
    <span>ALIVE <b style={{ fontSize: 22 }}>{alive}/{total}</b></span>
  </div>
);

/* ── one team ── */
interface RowProps {
  team: any;
  rank: number;
  share: number;
  api: boolean;
  pal: Theme13Palette;
  carried: Record<ThrowableKind, number> | null;
  showItems: boolean;
  observed: boolean;
  order: number;
}

const TeamRow: React.FC<RowProps> = ({ team, rank, share, api, pal, carried, showItems, observed, order }) => {
  const players: Player[] = (team.players ?? []).slice(0, 4);
  const pts = (Number(team.placePoints) || 0) + (Number(team.totalKills) || 0);
  const firing = isFiring(team, api);
  const outside = !!team.hasOutsideBlueCircle;
  const accent = pal.gold;
  const light = mix(accent, '#FFFFFF', 0.45);
  const alive = mix(accent, '#000000', 0.35);
  const rowBg = mix(accent, '#000000', 0.5);
  const head = mix(accent, '#000000', 0.72);
  const darkW = COL.rank + COL.logo + COL.tag;
  const cell: React.CSSProperties = { flex: 'none', height: ROW_H, display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', fontFamily: FONT, fontWeight: 800, lineHeight: 1 };

  return (
    <div className="t13-up-in" style={{ animationDelay: `${Math.min(order, 8) * 60}ms`, width: ROW_W }}>
      {/* all 4 players */}
      <div
        data-testid="t13-upper-photos"
        style={{
          position: 'relative',
          height: PHOTO_H,
          overflow: 'hidden',
          clipPath: 'polygon(0 0, calc(100% - 26px) 0, 100% 26px, 100% 100%, 0 100%)',
          background: `linear-gradient(165deg, ${mix(accent, '#000000', 0.25)} 0%, ${mix(accent, '#000000', 0.62)} 60%, ${head} 100%)`,
        }}
      >
        <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse 70% 85% at 50% 80%, ${hexA(light, 0.5)} 0%, ${hexA(accent, 0.22)} 45%, rgba(0,0,0,0) 75%)` }} />
        <div style={{ position: 'absolute', left: 6, top: -18, fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 150, lineHeight: 1, color: hexA(WHITE, 0.1) }}>{rank}</div>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'flex-end' }}>
          {[0, 1, 2, 3].map((k) => {
            const p: any = players[k] ?? { _id: `${team._id}-x${k}`, playerName: `${tagOf(team)}#${k}` };
            const real = !!players[k];
            const gone = real && isPlayerDead(p);
            const knocked = real && !gone && api && p.liveState === 4;
            const w = ROW_W / 4;
            return (
              <div key={p._id || k} data-photo={gone ? 'dead' : knocked ? 'knocked' : 'alive'} className="t13-up-photo" style={{ position: 'relative', width: w, height: '100%', flex: 'none', animationDelay: `${Math.min(order, 8) * 60 + k * 70}ms` }}>
                <img
                  src={playerPhoto(p.picUrl) || characterForPlayer(p)}
                  alt=""
                  onError={(e) => { (e.target as HTMLImageElement).src = characterForPlayer(p); }}
                  style={{
                    position: 'absolute', left: -8, bottom: 0, width: w + 16, height: PHOTO_H - 8, objectFit: 'cover', objectPosition: 'top center',
                    filter: gone ? 'grayscale(1) brightness(.45)' : knocked ? 'sepia(1) saturate(4) hue-rotate(-40deg) brightness(.85)' : 'drop-shadow(0 0 6px rgba(0,0,0,.35))',
                    transition: 'filter 400ms ease',
                  }}
                />
              </div>
            );
          })}
        </div>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, background: accent, boxShadow: `0 -4px 12px ${hexA(accent, 0.6)}` }} />
      </div>
      <div style={{ position: 'relative', display: 'flex', height: ROW_H, background: rowBg, boxShadow: '0 8px 20px rgba(0,0,0,.4)' }}>
        {outside && (
          <div data-zone="1" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: darkW, background: 'linear-gradient(90deg, rgba(59,139,255,0) 20%, rgba(59,139,255,.45))', pointerEvents: 'none' }} />
        )}
        {/* slanted rank tab */}
        <div
          style={{
            ...cell,
            width: COL.rank + 10,
            marginRight: -10,
            zIndex: 1,
            paddingRight: 10,
            background: `linear-gradient(160deg, ${light} 0%, ${accent} 55%, ${mix(accent, '#000000', 0.3)} 100%)`,
            clipPath: 'polygon(0 0, 100% 0, 80% 100%, 0 100%)',
            color: WHITE,
            fontFamily: FONT_HEAD,
            fontSize: 34,
            textShadow: '0 2px 6px rgba(0,0,0,.35)',
          }}
        >
          {firing ? <BulletIcon size={34} /> : rank}
        </div>
        {/* logo */}
        <div style={{ ...cell, width: COL.logo, padding: 7, position: 'relative' }}>
          <TeamLogo logo={team.teamLogo} flag={team.teamFlag} fallback="/def_logo.png" alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
        </div>
        {/* tag */}
        <div style={{ ...cell, width: COL.tag, justifyContent: 'flex-start', paddingLeft: 4, position: 'relative', color: WHITE, fontFamily: FONT_HEAD, fontSize: 36, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {tagOf(team)}
        </div>
        {/* points */}
        <div style={{ ...cell, width: COL.pts, background: WHITE, color: INK_TEXT, fontSize: 38, fontVariantNumeric: 'tabular-nums', borderRight: '1px solid rgba(20,15,31,.14)', clipPath: 'polygon(12px 0, 100% 0, 100% 100%, 0 100%)', paddingLeft: 8 }}>
          <span key={pts} className="t13-up-tick">{pts}</span>
        </div>
        {/* status */}
        <div style={{ ...cell, width: COL.status, background: WHITE, gap: 6 }}>
          {players.length === 0
            ? <span style={{ color: 'rgba(20,15,31,.45)', fontSize: 20, letterSpacing: '0.1em' }}>MISS</span>
            : players.map((p) => <StatusBar key={p._id} player={p} api={api} alive={alive} />)}
        </div>
        {observed && (
          <div
            data-observed="1"
            className="t13-up-glow"
            style={{ position: 'absolute', inset: 0, zIndex: 6, pointerEvents: 'none', boxShadow: `inset 0 0 0 2px ${OBSERVE_C}, inset 0 0 18px ${hexA(OBSERVE_C, 0.85)}`, background: `linear-gradient(90deg, ${hexA(OBSERVE_C, 0.32)} 0%, ${hexA(OBSERVE_C, 0)} 60%)` }}
          />
        )}
      </div>

      {/* changing strip */}
      <div
        style={{
          position: 'relative',
          width: STRIP_W,
          height: STRIP_H,
          background: `linear-gradient(90deg, ${head} 0%, ${mix(accent, '#000000', 0.55)} 100%)`,
          borderTop: `2px solid ${accent}`,
          overflow: 'hidden',
          boxShadow: '0 6px 14px rgba(0,0,0,.35)',
        }}
      >
        {!api
          ? <ManualFace kills={team.totalKills ?? 0} alive={team.aliveCount ?? 0} total={players.length || 4} />
          : showItems
            ? <ItemsFace carried={carried} />
            : <WwcdFace share={share} accent={accent} />}
      </div>
    </div>
  );
};

/* ── Upper ── */
const Upper: React.FC<UpperProps> = ({ tournament, round, matchData }) => {
  const sortedTeams = useSortedTeams(matchData, null, 'live');
  const api = apiOn(round);
  const throwables = useLocalTeamThrowables(api);
  const observedId = useObservedTeamId(matchData?.teams);
  const pal = useMemo(() => palette(tournament), [tournament]);

  // leading alive teams, keeping their rank; WWCD as a share of the alive field
  const shown = useMemo(() => {
    const alive = sortedTeams
      .map((team: any, i: number) => ({ team, rank: i + 1 }))
      .filter((x: any) => x.team.aliveCount > 0)
      .map((x: any) => ({ ...x, raw: Math.max(0, wwcdChance(x.team, api)) }));
    const sum = alive.reduce((s: number, x: any) => s + x.raw, 0);
    return alive.slice(0, MAX_TEAMS).map((x: any) => ({ team: x.team, rank: x.rank, share: sum > 0 ? (x.raw / sum) * 100 : 0 }));
  }, [sortedTeams, api]);

  // every strip switches together (API on only)
  const [showItems, setShowItems] = useState(false);
  useEffect(() => {
    if (!api) return undefined;
    const t = window.setInterval(() => setShowItems((v) => !v), SWITCH_MS);
    return () => clearInterval(t);
  }, [api]);

  // shown rows + rows sliding out
  type Item = { key: string; data: any; leaving: boolean };
  const [items, setItems] = useState<Item[]>([]);
  const leaveTimers = useRef<Map<string, number>>(new Map());
  useEffect(() => {
    setItems((prev) => {
      const next: Item[] = shown.map((x: any) => ({ key: String(x.team._id), data: x, leaving: false }));
      const keep = new Set(next.map((n) => n.key));
      prev.forEach((p, idx) => {
        if (keep.has(p.key)) return;
        next.splice(Math.min(idx, next.length), 0, { ...p, leaving: true });
        if (!leaveTimers.current.has(p.key)) {
          leaveTimers.current.set(
            p.key,
            window.setTimeout(() => {
              leaveTimers.current.delete(p.key);
              setItems((cur) => cur.filter((c) => !(c.key === p.key && c.leaving)));
            }, LEAVE_MS)
          );
        }
      });
      return next;
    });
  }, [shown]);
  useEffect(() => () => leaveTimers.current.forEach((t) => clearTimeout(t)), []);

  // FLIP: rows glide to their new place
  const nodes = useRef<Map<string, HTMLDivElement>>(new Map());
  const lastLefts = useRef<Map<string, number>>(new Map());
  useLayoutEffect(() => {
    const lefts = new Map<string, number>();
    nodes.current.forEach((el, key) => {
      const left = el.getBoundingClientRect().left;
      lefts.set(key, left);
      const old = lastLefts.current.get(key);
      if (old !== undefined && Math.abs(old - left) > 1) {
        el.animate?.([{ transform: `translateX(${old - left}px)` }, { transform: 'translateX(0)' }], { duration: MOVE_MS, easing: 'cubic-bezier(.16,1,.3,1)' });
      }
    });
    lastLefts.current = lefts;
  });

  if (!matchData) {
    return (
      <div style={{ width: 1920, height: 1080, position: 'relative' }}>
        <div style={{ position: 'absolute', left: 0, right: 0, textAlign: 'center', top: TOP, color: WHITE, fontFamily: FONT, fontSize: 28 }}>No match data</div>
      </div>
    );
  }

  return (
    <div style={{ width: 1920, height: 1080, position: 'relative' }}>
      <style>{KEYFRAMES}</style>
      <div data-testid="t13-upper" style={{ position: 'absolute', top: TOP, left: 0, right: 0, display: 'flex', justifyContent: 'center', alignItems: 'flex-start', gap: GAP }}>
        {items.map(({ key, data, leaving }, order) => {
          const { team, rank, share } = data;
          const carried = (throwables?.get(Number(team.slot)) as Record<ThrowableKind, number> | undefined) ?? null;
          const observed = !!observedId && observedId === String(team.teamId ?? team._id ?? '');
          return (
            <div
              key={key}
              ref={(el) => {
                if (el) nodes.current.set(key, el);
                else nodes.current.delete(key);
              }}
              className={leaving ? 't13-up-leave' : undefined}
              style={{ flex: 'none', width: leaving ? 0 : ROW_W, transition: `width ${LEAVE_MS}ms cubic-bezier(.4,0,.6,1)` }}
            >
              <TeamRow team={team} rank={rank} share={share} api={api} pal={pal} carried={carried} showItems={showItems} observed={observed} order={order} />
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default Upper;
