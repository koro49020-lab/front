// THEME10 HIGHLIGHT SCHEDULE — full 1920×1080 break screen (reference: the
// PMGC "GRAND FINALS" break layout). The middle stays transparent for the
// producer's video / picture in OBS. No outer padding: the panels run to the
// canvas edges.
//
// OBS: make the Browser Source 1920×1200. The screen is the top 1920×1080
// (drawn 1:1, no scaling); the controller bar (timer, text, PREVIEW) sits in
// the 120 px below it. Crop 120 px off the bottom (or set the source bounds
// to 1920×1080 with crop) and use Interact to work the bar.
//
//   ┌ LOGO / ROUND ──┐
//   │ DAY n MATCH a/b│
//   │ #1 [4 photos]  │              (transparent)
//   │ [logo] TAG     │
//   │ RANK TEAM PTS  │
//   │ #1 … #8        │
//   ├────────────────┼────────┬────────┬────────┬────────┬─────
//   │     01:17      │ RONDO  │ERANGEL │ERANGEL │MIRAMAR │ …
//   │ [ STARTS IN ]  │[logo]  │[logo]  │MATCH 15│MATCH 16│
//   └────────────────┴MATCH 13┴MATCH 14┴────────┴────────┴─────
//
// NOTE: PublicThemeRenderer owns the single socket; matches / matchDatas come
// as props (overall standings are built from matchDatas, so this view needs
// no extra data tier). matchDatas are paired to matches by matchId.
//
// Timer + the text box under it ("STARTS IN" / "BREAK" / "HIGHLIGHTS" / any
// text) come from the controller below the 1080 frame (scheduleTimer.ts,
// local to this browser — OBS: Interact). With no timer set, it counts down to
// the next match's scheduled time (match.time) when that is readable.
//
// Team logos are the shared TeamLogo, so the SWITCH FLAGS logo↔flag switch
// works everywhere here as in the other Theme10 views. Played match cards
// follow the controller's HIGHLIGHT switch: STATS = WWCD team logo + tag,
// MVP = the match MVP photo + name.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { buildOverallStandings, computeMatchStandings, isMatchPlayed } from '../../shared/hooks/officialStandings';
import { buildFraggerPool, computeFraggerScores, compareFraggerScore } from '../../shared/hooks/fraggerScore';
import { FloatingScheduleControls } from '../../shared/scheduleBox';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { usePalette, type Palette } from '../shell';
import { siteImg, cdnImg } from '../../shared/cdnImage';
import {
  Stage, Slab, Photo, useSteps, useAfter, demoTeams, num, FONT, MIN_TEXT, Squeeze, fit, TEXT_SHADOW, DEF_LOGO, roundLabel,
} from '../kit';
import {
  useScheduleTimer, timerLeft, timerActions, clock, LABEL_PRESETS,
} from '../scheduleTimer';
import { TeamShowcase, participatingTeams } from './TeamShowcase';

interface Match { _id: string; matchNo?: number; _matchNo?: number; map?: string; time?: string; matchName?: string }
interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string; tournamentName?: string };
  round?: { roundName?: string; day?: string | number } | null;
  matches?: Match[];
  matchDatas?: any[];
  selectedScheduleMatches?: string[];
}

/* ---------------- layout (1920×1080) ---------------- */
const M = 0; // no outer padding: the screen runs edge to edge
const GAP = 0; // pieces touch: one joined-up screen
const LEFT_W = 372;
const HEAD_H = 196;
const TOP1_H = 200;
const THEAD_H = 36;
const ROW_H = 55;
const ROWS = 8;
const PANEL_H = HEAD_H + TOP1_H + THEAD_H + ROWS * ROW_H; // 872
const BOTTOM_Y = M + PANEL_H + GAP; // 872, the bottom row starts right under the table
const BOTTOM_H = 1080 - M - BOTTOM_Y; // 208, flush with the bottom edge
const CARDS_X = M + LEFT_W + GAP;
const CARDS_W = 1920 - M - CARDS_X;
const MAX_CARDS = 6;
const PAGE_MS = 25_000; // top-8 table page flip
const STEP = 110; // ms between pieces opening

const MAPS: Record<string, string> = {
  erangel: siteImg('/theme4assets/eragnel.png'),
  miramar: siteImg('/theme4assets/mirmar.png'),
  sanhok: siteImg('/theme4assets/sanhok.png'),
  rondo: siteImg('/theme4assets/rondo.png'),
  bermuda: 'https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761360885/bermuda_axt2w0.jpg',
  alpine: 'https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761361515/alpine_wfchbf.jpg',
  nexterra: 'https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761361420/nexterra_v0ivox.jpg',
  purgatory: 'https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761361420/purgatory1_frijhy.jpg',
  kalahari: 'https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761361420/kalahari_jrhc4o.jpg',
};
const mapImage = (m?: string) => MAPS[String(m ?? '').toLowerCase()] || '';
const matchNo = (m: Match, i: number) => num(m.matchNo ?? m._matchNo) || i + 1;
const keyOf = (t: any) => String(t?.teamId ?? t?._id ?? '');
const tagOf = (t: any) => String(t?.teamTag || t?.teamName || '').toUpperCase();

const KEYFRAMES = `
@keyframes t10HsSweep { 0%, 70% { transform: translateX(-160%) skewX(-45deg) } 100% { transform: translateX(520%) skewX(-45deg) } }
@keyframes t10HsPulse { 0%, 100% { box-shadow: inset 0 0 0 4px var(--hs-edge) } 50% { box-shadow: inset 0 0 0 4px var(--hs-edge), inset 0 0 30px var(--hs-edge) } }
`;

/* ---------------- countdown to a match time ---------------- */
/** Next occurrence of "19:30" / "7:30 PM" / "7 PM" from now (ms), or null. */
export function parseMatchTime(text: string | undefined, now = new Date()): number | null {
  const m = String(text ?? '').trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ap = m[3]?.toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  const t = new Date(now);
  t.setHours(h, min, 0, 0);
  // a time more than 6 h in the past means tomorrow's slot
  if (t.getTime() < now.getTime() - 6 * 3600_000) t.setDate(t.getDate() + 1);
  return t.getTime();
}

/* ---------------- left panel ---------------- */
const Header = ({ pal, tournament, round, current, total, s }: {
  pal: Palette; tournament: Props['tournament']; round: Props['round']; current: number | null; total: number; s: [boolean, boolean, boolean];
}) => {
  const logo = tournament?.torLogo ? String(cdnImg(tournament.torLogo, 'torLogo')) : '';
  const title = String(round?.roundName || tournament?.tournamentName || '').toUpperCase();
  const dayText = roundLabel({ day: round?.day });
  const matchText = current != null ? `MATCH ${current}${total ? ` / ${total}` : ''}` : '';
  return (
    <Slab w={LEFT_W} h={HEAD_H} s={s} offset={0} bg={`linear-gradient(160deg, ${pal.accent} 0%, ${pal.block} 75%)`} style={{ left: 0, top: 0 }}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '10px 16px' }}>
        {logo && <img src={logo} alt="" decoding="async" style={{ height: 78, maxWidth: LEFT_W - 40, objectFit: 'contain', filter: 'drop-shadow(0 3px 6px rgba(0,0,0,.35))' }} />}
        {title && (
          <div style={{ width: '100%', overflow: 'hidden', display: 'flex', justifyContent: 'center' }}>
            <Squeeze origin="center" style={{ fontSize: fit(title, logo ? 44 : 60, 14), color: '#fff', textShadow: TEXT_SHADOW }}>{title}</Squeeze>
          </div>
        )}
        {(dayText || matchText) && (
          <div style={{ display: 'flex', alignItems: 'stretch', fontSize: 26, lineHeight: 1 }}>
            {dayText && <span style={{ padding: '4px 10px', color: '#fff', background: 'rgba(0,0,0,.35)' }}>{dayText}</span>}
            {matchText && <span style={{ padding: '4px 10px', color: '#111', background: '#fff' }}>{matchText}</span>}
          </div>
        )}
      </div>
    </Slab>
  );
};

const Leader = ({ pal, leader, players, s }: { pal: Palette; leader: any; players: any[]; s: [boolean, boolean, boolean] }) => {
  const strip = 50;
  const tag = tagOf(leader);
  return (
    <Slab w={LEFT_W} h={TOP1_H} s={s} offset={0} bg={`linear-gradient(180deg, ${pal.block} 0%, ${pal.dark} 100%)`} style={{ left: 0, top: HEAD_H }}>
      <span style={{ position: 'absolute', left: 12, top: 10, fontSize: 64, lineHeight: 1, color: '#fff', fontStyle: 'italic', textShadow: TEXT_SHADOW, zIndex: 2 }}>#1</span>
      {players.slice(0, 4).map((p: any, i: number) => (
        <Photo
          key={p._id ?? i}
          url={p.picUrl}
          on={s[2]}
          delay={i * 90}
          fade={false}
          style={{ position: 'absolute', left: 70 + i * 74, bottom: strip, width: 110, height: TOP1_H - strip - 6 }}
        />
      ))}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: strip, display: 'flex', alignItems: 'center', gap: 12, padding: '0 14px', background: 'rgba(0,0,0,.55)' }}>
        <TeamLogo logo={leader.teamLogo} flag={leader.teamFlag} fallback={DEF_LOGO} alt="" style={{ width: 40, height: 40, objectFit: 'contain', flex: 'none' }} />
        <span style={{ width: 2, height: 30, background: 'rgba(255,255,255,.6)', flex: 'none' }} />
        <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
          <Squeeze style={{ fontSize: fit(tag, 36, 10), color: '#fff' }}>{tag}</Squeeze>
        </div>
        <span style={{ fontSize: 34, color: '#fff', fontVariantNumeric: 'tabular-nums', flex: 'none' }}>{num(leader.totalScore)}</span>
      </div>
    </Slab>
  );
};

const COLS = { rank: 64, logo: 64, pts: 96 };

const TableHead = ({ pal, on, page }: { pal: Palette; on: boolean; /** "1/2" while the table pages, else empty */ page: string }) => (
  <div style={{ position: 'absolute', left: 0, top: HEAD_H + TOP1_H, width: LEFT_W, height: THEAD_H, display: 'flex', alignItems: 'center', background: pal.block, color: '#fff', fontSize: MIN_TEXT + 2, opacity: on ? 1 : 0, transition: 'opacity 300ms ease' }}>
    <span style={{ width: COLS.rank, textAlign: 'center' }}>RANK</span>
    <span style={{ flex: 1, paddingLeft: 24 }}>TEAM</span>
    {page && <span style={{ fontSize: MIN_TEXT, padding: '2px 6px', background: 'rgba(0,0,0,.35)' }}>{page}</span>}
    <span style={{ width: COLS.pts + 20, textAlign: 'center' }}>TOTAL PTS</span>
  </div>
);

const Row = ({ pal, team, i, n, on }: { pal: Palette; team: any; i: number; /** overall position (fallback rank) */ n: number; on: boolean }) => {
  const tag = tagOf(team);
  return (
    <div
      style={{
        position: 'absolute', left: 0, top: HEAD_H + TOP1_H + THEAD_H + i * ROW_H, width: LEFT_W, height: ROW_H,
        display: 'flex', alignItems: 'center', color: '#fff', background: i % 2 ? '#101015' : '#15151b',
        borderBottom: '1px solid rgba(255,255,255,.08)',
        opacity: on ? 1 : 0, transform: on ? 'none' : 'translateX(-24px)', transition: `opacity 300ms ease ${i * 50}ms, transform 360ms ease ${i * 50}ms`,
      }}
    >
      <span style={{ width: COLS.rank, textAlign: 'center', fontSize: 32, fontStyle: 'italic' }}>#{num(team.rank) || n}</span>
      <TeamLogo logo={team.teamLogo} flag={team.teamFlag} fallback={DEF_LOGO} alt="" style={{ width: 40, height: 40, objectFit: 'contain', margin: `0 ${(COLS.logo - 40) / 2}px`, flex: 'none' }} />
      <span style={{ width: 2, height: 28, background: pal.onBlack, opacity: 0.8, flex: 'none' }} />
      <div style={{ flex: 1, minWidth: 0, overflow: 'hidden', paddingLeft: 12 }}>
        <Squeeze style={{ fontSize: fit(tag, 32, 9), color: '#fff' }}>{tag}</Squeeze>
      </div>
      <span style={{ width: COLS.pts, textAlign: 'center', fontSize: 32, fontVariantNumeric: 'tabular-nums' }}>{num(team.totalScore)}</span>
    </div>
  );
};

/* ---------------- timer tile ---------------- */
const TimerTile = ({ pal, nextTime, s }: { pal: Palette; nextTime?: string; s: [boolean, boolean, boolean] }) => {
  const { timer, now } = useScheduleTimer(true);
  const left = timerLeft(timer, now);
  const auto = left == null ? parseMatchTime(nextTime) : null;
  const shown = left != null ? clock(left) : auto != null ? clock(Math.max(0, auto - now)) : (nextTime ? String(nextTime).toUpperCase() : '--:--');
  const label = (timer.label || '').toUpperCase();
  return (
    <Slab w={LEFT_W} h={BOTTOM_H} s={s} offset={0} bg={`linear-gradient(160deg, ${pal.accent} -10%, ${pal.block} 60%, ${pal.dark} 100%)`} style={{ left: M, top: BOTTOM_Y }}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        <div style={{ width: LEFT_W - 24, overflow: 'hidden', display: 'flex', justifyContent: 'center' }}>
          <Squeeze origin="center" style={{ fontSize: fit(shown, 112, 5), lineHeight: 0.9, color: '#fff', fontVariantNumeric: 'tabular-nums', textShadow: '0 4px 14px rgba(0,0,0,.35)' }}>{shown}</Squeeze>
        </div>
        {label && (
          <div style={{ maxWidth: LEFT_W - 40, overflow: 'hidden', display: 'flex', justifyContent: 'center', padding: '6px 16px', background: '#fff' }}>
            <Squeeze origin="center" style={{ fontSize: fit(label, 40, 12), color: pal.onWhite, lineHeight: 1 }}>{label}</Squeeze>
          </div>
        )}
      </div>
    </Slab>
  );
};

/* ---------------- match cards ---------------- */
interface Card { m: Match; no: number; played: boolean; wwcd?: any; mvp?: any }

const MatchCard = ({ pal, c, w, x, isNext, order, run, mode }: {
  pal: Palette; c: Card; w: number; x: number; isNext: boolean; order: number; run: unknown; mode: string;
}) => {
  const s = useSteps(200 + order * STEP, run);
  const h = BOTTOM_H;
  const img = mapImage(c.m.map);
  const map = String(c.m.map || 'TBD').toUpperCase();
  const showMvp = c.played && mode !== 'stats' && !!c.mvp;
  const bg = isNext ? '#0b0d16' : c.played ? pal.dark : pal.block;
  return (
    <Slab w={w} h={h} s={s} offset={0} bg={bg} style={{ left: x, top: BOTTOM_Y }}>
      <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: FONT, lineHeight: 1, ['--hs-edge' as any]: pal.onBlack, animation: isNext ? 't10HsPulse 2.4s ease-in-out infinite' : undefined }}>
        {img && <img src={img} alt="" decoding="async" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, width: '100%', height: '62%', objectFit: 'cover', filter: c.played ? 'saturate(.7) brightness(.75)' : 'none' }} />}
        <div style={{ position: 'absolute', inset: 0, background: isNext
          ? `linear-gradient(180deg, rgba(0,0,0,.15) 0%, rgba(0,0,0,0) 45%)`
          : `linear-gradient(180deg, ${c.played ? pal.dark : pal.block} 0%, ${c.played ? pal.dark : pal.block} 36%, rgba(0,0,0,0) 62%)` }} />
        {/* map name */}
        <div style={{ position: 'absolute', left: 8, right: 8, top: 8, overflow: 'hidden', display: 'flex', justifyContent: 'center' }}>
          <Squeeze origin="center" style={{ fontSize: fit(map, 64, 7), color: '#fff', textShadow: '0 3px 8px rgba(0,0,0,.5)' }}>{map}</Squeeze>
        </div>
        {!c.played && (
          <span style={{ position: 'absolute', left: 0, right: 0, top: 76, textAlign: 'center', fontSize: 38, color: '#fff', textShadow: '0 2px 6px rgba(0,0,0,.6)' }}>MATCH {c.no}</span>
        )}
        {!c.played && c.m.time && !isNext && (
          <span style={{ position: 'absolute', left: '50%', bottom: 10, transform: 'translateX(-50%)', fontSize: MIN_TEXT + 2, color: '#111', background: '#fff', padding: '3px 10px', whiteSpace: 'nowrap' }}>
            {String(c.m.time).toUpperCase()}
          </span>
        )}
        {c.played && (
          <>
            {showMvp ? (
              <>
                <Photo url={c.mvp.picUrl} on={s[2]} fade={false} style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: 46, width: Math.min(w - 20, 130), height: h - 46 - 74 }} />
                <span style={{ position: 'absolute', left: 8, top: 74, fontSize: MIN_TEXT + 4, color: '#111', background: '#fff', padding: '2px 8px' }}>MVP · M{c.no}</span>
              </>
            ) : (
              <div style={{ position: 'absolute', left: 0, right: 0, top: 78, bottom: 46, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                <TeamLogo logo={c.wwcd?.teamLogo} flag={c.wwcd?.teamFlag} fallback={DEF_LOGO} alt="" style={{ width: 70, height: 70, objectFit: 'contain', filter: 'drop-shadow(0 4px 8px rgba(0,0,0,.5))' }} />
                <span style={{ width: 2, height: 50, background: 'rgba(255,255,255,.8)' }} />
                <div style={{ maxWidth: w - 110, overflow: 'hidden' }}>
                  <Squeeze style={{ fontSize: fit(tagOf(c.wwcd), 40, 5), color: '#fff', textShadow: TEXT_SHADOW }}>{tagOf(c.wwcd)}</Squeeze>
                </div>
              </div>
            )}
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 46, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: 'rgba(0,0,0,.7)' }}>
              {showMvp ? (
                <div style={{ maxWidth: w - 16, overflow: 'hidden', display: 'flex', justifyContent: 'center' }}>
                  <Squeeze origin="center" style={{ fontSize: fit(String(c.mvp.playerName ?? '').toUpperCase(), 28, 10), color: '#fff' }}>{String(c.mvp.playerName ?? '').toUpperCase()}</Squeeze>
                </div>
              ) : (
                <span style={{ fontSize: 30, color: '#fff' }}>MATCH {c.no}</span>
              )}
            </div>
          </>
        )}
        {isNext && (
          <div style={{ position: 'absolute', top: -30, bottom: -30, left: 0, width: 70, background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.3), rgba(255,255,255,0))', animation: 't10HsSweep 4.5s ease-in-out infinite' }} />
        )}
        {/* the cards touch: a thin seam keeps them apart */}
        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 2, background: 'rgba(0,0,0,.55)' }} />
      </div>
    </Slab>
  );
};

/* ---------------- controller (below the 1080 frame) ---------------- */
const btn = (primary: string, on = true): React.CSSProperties => ({
  padding: '7px 10px', border: 0, borderRadius: 6, cursor: 'pointer', font: '700 12px system-ui, sans-serif',
  color: '#fff', background: on ? primary : 'rgba(255,255,255,0.12)',
});

export const TimerController = ({ primary, onPreview }: { primary: string; onPreview: () => void }) => {
  const { timer, now } = useScheduleTimer(true);
  const left = timerLeft(timer, now);
  const running = timer.endAt != null;
  const paused = timer.pausedLeft != null;
  const [min, setMin] = useState('5');
  const [sec, setSec] = useState('0');
  const [label, setLabel] = useState(timer.label);
  const typing = useRef(false);
  useEffect(() => { if (!typing.current) setLabel(timer.label); }, [timer.label]);
  const ms = (Math.max(0, Number(min) || 0) * 60 + Math.max(0, Number(sec) || 0)) * 1000;
  const stop = (e: React.KeyboardEvent) => e.stopPropagation();
  const field: React.CSSProperties = { padding: '7px 8px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.25)', background: '#0b0d12', color: '#fff', font: '700 13px system-ui, sans-serif', outline: 'none' };
  const lab: React.CSSProperties = { font: '600 12px system-ui, sans-serif', color: 'rgba(255,255,255,0.7)', display: 'inline-flex', alignItems: 'center', gap: 6 };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'nowrap', whiteSpace: 'nowrap', gap: 6, padding: '0 6px' }}>
      <label style={lab}>
        TEXT
        <input
          value={label}
          maxLength={40}
          onFocus={() => { typing.current = true; }}
          onBlur={() => { typing.current = false; }}
          onChange={(e) => { setLabel(e.target.value); timerActions.label(e.target.value); }}
          onKeyDown={stop}
          placeholder="text under the timer"
          style={{ ...field, width: 120 }}
        />
      </label>
      {LABEL_PRESETS.map((p) => (
        <button key={p} type="button" onClick={() => { setLabel(p); timerActions.label(p); }} style={btn(primary, timer.label === p)}>{p}</button>
      ))}
      <span style={{ width: 1, height: 24, background: 'rgba(255,255,255,0.2)', margin: '0 4px' }} />
      <label style={lab}>MIN<input type="number" min={0} max={600} value={min} onChange={(e) => setMin(e.target.value)} onKeyDown={stop} style={{ ...field, width: 56 }} /></label>
      <label style={lab}>SEC<input type="number" min={0} max={59} value={sec} onChange={(e) => setSec(e.target.value)} onKeyDown={stop} style={{ ...field, width: 50 }} /></label>
      <button type="button" onClick={() => timerActions.start(ms)} style={btn(primary)} title="Start the countdown from MIN:SEC">START</button>
      {running && <button type="button" onClick={timerActions.pause} style={btn(primary, false)}>PAUSE</button>}
      {paused && <button type="button" onClick={timerActions.resume} style={btn(primary)}>RESUME</button>}
      <button type="button" onClick={() => timerActions.add(60_000)} style={btn(primary, false)}>+1 MIN</button>
      <button type="button" onClick={() => timerActions.add(-60_000)} style={btn(primary, false)}>−1 MIN</button>
      <button type="button" onClick={timerActions.clear} style={btn(primary, false)} title="No manual timer: count to the next match's scheduled time">RESET</button>
      <span style={{ font: '700 13px system-ui, sans-serif', color: '#fff', minWidth: 64, textAlign: 'center' }}>
        {left != null ? `${clock(left)}${paused ? ' ⏸' : ''}` : 'AUTO'}
      </span>
      <span style={{ width: 1, height: 24, background: 'rgba(255,255,255,0.2)', margin: '0 4px' }} />
      <span style={lab}>HIGHLIGHT</span>
      <button type="button" onClick={() => timerActions.highlight('mvp')} style={btn(primary, timer.highlight === 'mvp')} title="Played match cards show the match MVP">MVP</button>
      <button type="button" onClick={() => timerActions.highlight('stats')} style={btn(primary, timer.highlight === 'stats')} title="Played match cards show the WWCD team">STATS</button>
      <span style={{ width: 1, height: 24, background: 'rgba(255,255,255,0.2)', margin: '0 4px' }} />
      <button type="button" onClick={() => timerActions.showcase(!timer.showcase)} style={btn(primary, timer.showcase)} title="Swap the standings for a one-by-one showcase of every team (photos, logo, name)">
        {timer.showcase ? '● PARTICIPATING TEAMS' : 'PARTICIPATING TEAMS'}
      </button>
      <label style={lab} title="Seconds each team stays in the showcase">SEC/TEAM<input type="number" min={2} max={60} value={timer.showcaseSec} onChange={(e) => timerActions.showcaseSec(Number(e.target.value))} onKeyDown={stop} style={{ ...field, width: 50 }} /></label>
      <span style={{ width: 1, height: 24, background: 'rgba(255,255,255,0.2)', margin: '0 4px' }} />
      <button type="button" onClick={onPreview} style={btn(primary, false)} title="Replay the opening (demo data when there is no match yet)">▶ PREVIEW</button>
    </span>
  );
};

/* ---------------- the screen ---------------- */
const HighlightSchedule: React.FC<Props> = ({ tournament, round, matches: propMatches, matchDatas: propDatas, selectedScheduleMatches }) => {
  const pal = usePalette(tournament?.primaryColor, tournament?.secondaryColor);
  const { timer: ctl } = useScheduleTimer(); // PARTICIPATING TEAMS + HIGHLIGHT switches (no ticking here)
  const mode = ctl.highlight;
  const canvasRef = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const allMatches = propMatches || [];
  const datas = propDatas || [];

  const merged = useMemo(() => {
    const byId = new Map(datas.filter((d) => d?.matchId != null).map((d) => [String(d.matchId), d]));
    return allMatches
      .map((m, i) => ({ m, md: byId.get(String(m._id)) ?? (datas[i]?.matchId == null ? datas[i] : undefined) }))
      .sort((a, b) => matchNo(a.m, 0) - matchNo(b.m, 0));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propMatches, propDatas]);

  const demoList = useMemo(() => {
    const maps = ['Rondo', 'Erangel', 'Erangel', 'Erangel', 'Miramar', 'Miramar'];
    return maps.map((map, i) => ({
      m: { _id: `demo${i}`, matchNo: 13 + i, map } as Match,
      md: i < 2 ? { matchNo: 13 + i, teams: demoTeams(16).map((t, k) => ({ ...t, placePoints: k === i ? 12 : Math.max(0, t.placePoints - 1) })) } : undefined,
    }));
  }, []);

  const useDemo = !merged.length && demo;
  const source = useDemo ? demoList : merged;
  const isPlayed = (md: any) => !!md && (md.teams?.length ?? 0) > 0 && (useDemo || isMatchPlayed(md));

  // standings over every match of the round (not only the picked cards)
  const standings: any[] = useMemo(() => {
    const mds = source.map((x) => x.md).filter((md) => isPlayed(md));
    return mds.length ? (buildOverallStandings(mds as any) as any[]) : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, useDemo]);
  // the table shows 8 teams a page and flips every PAGE_MS, through to the last team
  const pages = Math.max(1, Math.ceil(standings.length / ROWS));
  const [page, setPage] = useState(0);
  useEffect(() => {
    setPage(0);
    if (pages < 2) return undefined;
    const id = window.setInterval(() => setPage((p) => (p + 1) % pages), PAGE_MS);
    return () => window.clearInterval(id);
  }, [pages, run]);
  const pageNo = Math.min(page, pages - 1);
  const top = standings.slice(pageNo * ROWS, pageNo * ROWS + ROWS);
  const leader = standings[0];

  const leaderPlayers = useMemo(() => {
    if (!leader) return [];
    const id = keyOf(leader);
    for (let i = source.length - 1; i >= 0; i--) {
      const t = (source[i].md?.teams || []).find((x: any) => keyOf(x) === id && x.players?.length);
      if (t) return t.players;
    }
    return [];
  }, [leader, source]);

  const cards: Card[] = useMemo(() => {
    const picked = !useDemo && selectedScheduleMatches?.length ? source.filter((x) => selectedScheduleMatches.includes(String(x.m._id))) : source;
    return picked.map(({ m, md }, i) => {
      if (!isPlayed(md)) return { m, no: matchNo(m, i), played: false };
      const ranked = computeMatchStandings({ teams: md.teams });
      const wwcd = ranked.find((t: any) => t.wwcd) ?? ranked[0];
      const best: any = computeFraggerScores(buildFraggerPool([md] as any)).sort(compareFraggerScore)[0];
      return { m, no: matchNo(m, i), played: true, wwcd, mvp: best ? { ...(best.latestPlayerRaw || {}), ...best } : null };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, useDemo, selectedScheduleMatches]);

  const nextIdx = cards.findIndex((c) => !c.played);
  // a window of MAX_CARDS around the next match (the last ones when all are played)
  const anchor = nextIdx < 0 ? cards.length : nextIdx;
  const start = Math.max(0, Math.min(anchor - 2, cards.length - MAX_CARDS));
  const shown = cards.slice(start, start + MAX_CARDS);
  const cardW = shown.length ? (CARDS_W - (shown.length - 1) * GAP) / shown.length : 0;
  const cardsW = cardW; // the cards always fill the row to the right edge

  // header: the next match (else the last one) of the whole round
  const nextAll = source.find((x) => !isPlayed(x.md));
  const currentNo = nextAll ? matchNo(nextAll.m, 0) : source.length ? matchNo(source[source.length - 1].m, 0) : null;
  const nextTime = nextAll?.m.time;

  const runKey = `${run}`; // PREVIEW replays everything; the HIGHLIGHT mode only replays the played cards (below)
  const sHead = useSteps(80, runKey);
  const sTop = useSteps(80 + STEP, runKey);
  const sTimer = useSteps(80 + STEP * 2, runKey);
  const teamsAll = useMemo(() => participatingTeams(source.map((x) => x.md).filter(Boolean)), [source]);
  const headOn = useAfter(80 + STEP * 3 + 300, runKey);
  // rows fade out and back in on every page flip
  const rowsOn = useAfter(150, `${runKey}-${pageNo}`) && headOn;

  return (
    <div ref={canvasRef} style={{ position: 'relative', width: 1920, height: 1080 }}>
      <Stage pal={pal}>
        <style>{KEYFRAMES}</style>
        <div style={{ position: 'absolute', left: M, top: M, width: LEFT_W, height: PANEL_H, fontFamily: FONT, lineHeight: 1, background: top.length || ctl.showcase ? '#0d0d12' : 'transparent', overflow: 'hidden' }}>
          <Header pal={pal} tournament={tournament} round={round} current={currentNo} total={useDemo ? 19 : allMatches.length} s={sHead} />
          {ctl.showcase ? (
            <TeamShowcase pal={pal} teams={teamsAll} top={HEAD_H} w={LEFT_W} h={PANEL_H - HEAD_H} sec={ctl.showcaseSec} />
          ) : (
            <>
              {leader && <Leader pal={pal} leader={leader} players={leaderPlayers} s={sTop} />}
              {top.length > 0 && <TableHead pal={pal} on={headOn} page={pages > 1 ? `${pageNo + 1}/${pages}` : ''} />}
              {top.map((t, i) => <Row key={keyOf(t) || i} pal={pal} team={t} i={i} n={pageNo * ROWS + i + 1} on={rowsOn} />)}
            </>
          )}
          {!ctl.showcase && !top.length && (
            <span style={{ position: 'absolute', left: 0, right: 0, top: HEAD_H + 40, textAlign: 'center', fontSize: 28, color: '#fff', textShadow: TEXT_SHADOW }}>NO RESULTS YET</span>
          )}
        </div>

        <TimerTile pal={pal} nextTime={nextTime} s={sTimer} />

        {shown.map((c, i) => (
          <MatchCard
            key={c.m._id}
            pal={pal}
            c={c}
            w={cardsW}
            x={CARDS_X + i * (cardsW + GAP)}
            isNext={start + i === nextIdx}
            order={i + 3}
            run={c.played ? `${runKey}-${mode}` : runKey}
            mode={mode}
          />
        ))}
        {!shown.length && (
          <span style={{ position: 'absolute', left: CARDS_X + 20, top: BOTTOM_Y + 80, fontSize: 28, color: '#fff' }}>No matches scheduled</span>
        )}
      </Stage>
      <FloatingScheduleControls anchorRef={canvasRef} primary={pal.block} showSize={false} caption="TIMER">
        <TimerController primary={pal.block} onPreview={() => { if (!merged.length) setDemo(true); setRun((r) => r + 1); }} />
      </FloatingScheduleControls>
    </div>
  );
};

export default HighlightSchedule;
