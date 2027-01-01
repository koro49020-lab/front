// THEME13 HIGHLIGHT SCHEDULE — break screen over the producer's video
// (reference: the user's "new png.PNG", a BGIS break screen).
//
// The whole 1920×1080 canvas is TRANSPARENT: no background, no frame. Only two
// pieces are drawn, so the video behind shows everywhere else:
//
//                                                   SCHEDULE
//                                                  ┌──────────┐
//                  (transparent)                   │ RONDO    │  white box
//                                                  └MATCH 1 ◣─┘  accent strip
//                                                   … up to 6 cards
//   SHOW STARTS IN  21:44
//
// Right column: SCHEDULE (up to 6 match cards around the next match; a played
// card shows the WWCD team's logo) or PARTICIPATING TEAMS (every team once, in
// slot order, 6 to a page in the same card style, paging every N seconds).
// The bottom text + countdown and the column switch come from the controller
// BELOW the 1080 frame (scheduleTimer.ts, local to this browser — OBS: make
// the source 1920×1200, crop the bottom 120 px, and use Interact). With no
// manual timer, it counts down to the next match's scheduled time.
//
// PublicThemeRenderer owns the socket; matches / matchDatas come as props, so
// this view adds no data tier and no bandwidth. Motion is CSS keyframes on
// keyed remounts (no per-frame JS).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { computeMatchStandings, isMatchPlayed } from '../../shared/hooks/officialStandings';
import { FloatingScheduleControls } from '../../shared/scheduleBox';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { FONT_HEAD, hexA, mix } from '../kit';
import { usePal, demoTeams, num } from '../screen';
import {
  useScheduleTimer, timerLeft, shownLeft, timerActions, clock, LABEL_PRESETS, type ColumnMode,
} from '../scheduleTimer';

interface Match { _id: string; matchNo?: number; _matchNo?: number; map?: string; time?: string; matchName?: string }
interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string; tournamentName?: string };
  round?: { roundName?: string; day?: string | number } | null;
  matches?: Match[];
  matchDatas?: any[];
  selectedScheduleMatches?: string[];
  matchData?: any;
}

/* ---------------- layout (1920×1080) ---------------- */
const COL_X = 1560;
const COL_W = 300;
const HEAD_Y = 58;
const CARDS_Y = 100;
const BOX_H = 66;
const STRIP_H = 38;
const PITCH = 130; // card to card
const PER_PAGE = 6;
const DEF_LOGO = '/def_logo.png';
const INK = '#15101c';

const KEYFRAMES = `
@keyframes t13HsIn { from { opacity: 0; transform: translateX(70px) } to { opacity: 1; transform: none } }
@keyframes t13HsWipe { from { clip-path: inset(0 100% 0 0) } to { clip-path: inset(0 0 0 0) } }
@keyframes t13HsUp { from { opacity: 0; transform: translateY(40px) } to { opacity: 1; transform: none } }
@keyframes t13HsPulse { 0%, 100% { box-shadow: 0 0 0 4px var(--t13-acc), 0 6px 18px rgba(0,0,0,.35) } 50% { box-shadow: 0 0 0 4px var(--t13-acc), 0 0 26px var(--t13-acc) } }
`;

const matchNo = (m: Match, i: number) => num(m.matchNo ?? m._matchNo) || i + 1;
const tagOf = (t: any) => String(t?.teamTag || t?.teamName || '').toUpperCase();
/** A font size that fits `text` on one line of `width` px (condensed caps ≈ 0.5 em a letter). */
const fitSize = (text: string, max: number, width: number) => Math.max(14, Math.min(max, Math.floor(width / (Math.max(1, text.length) * 0.5))));

/** Every team of the round once (latest data first), in slot order. */
export function participatingTeams(matchDatas: any[]): any[] {
  const byId = new Map<string, any>();
  for (let k = matchDatas.length - 1; k >= 0; k--) {
    for (const t of matchDatas[k]?.teams || []) {
      const id = String(t?.teamId ?? t?._id ?? t?.teamTag ?? '');
      if (id && !byId.has(id)) byId.set(id, t);
    }
  }
  return [...byId.values()].sort((a, b) => (Number(a.slot) || 999) - (Number(b.slot) || 999) || String(a.teamName ?? '').localeCompare(String(b.teamName ?? '')));
}

/* ---------------- one card: white box + accent strip ---------------- */
const Card = ({ i, acc, accDark, top, strip, logo, isNext, dim, runKey }: {
  i: number; acc: string; accDark: string; top: React.ReactNode; strip: string; logo?: any; isNext?: boolean; dim?: boolean; runKey: string;
}) => (
  <div style={{ position: 'absolute', left: COL_X, top: CARDS_Y + i * PITCH, width: COL_W, height: BOX_H + STRIP_H, animation: `t13HsIn 520ms cubic-bezier(.2,.8,.2,1) ${120 + i * 90}ms both` }}>
    <div
      style={{
        position: 'absolute', left: 0, top: 0, width: COL_W, height: BOX_H, boxSizing: 'border-box',
        display: 'flex', alignItems: 'center', gap: 12, padding: '0 14px 0 18px',
        background: dim ? '#d9d8df' : '#fff', color: INK, overflow: 'hidden',
        boxShadow: '0 6px 18px rgba(0,0,0,.35)',
        ['--t13-acc' as any]: acc,
        animation: isNext ? 't13HsPulse 2.4s ease-in-out infinite' : undefined,
      }}
    >
      {top}
      {logo && (
        <TeamLogo logo={logo.teamLogo} flag={logo.teamFlag} fallback={DEF_LOGO} alt="" style={{ width: 50, height: 50, objectFit: 'contain', flex: 'none', marginLeft: 'auto' }} />
      )}
    </div>
    {/* the wipe (clip-path animation) sits on the wrapper, so it can't replace the strip's slanted end */}
    <div style={{ position: 'absolute', left: 0, top: BOX_H, width: Math.round(COL_W * 0.66), height: STRIP_H, animation: `t13HsWipe 420ms ease-out ${340 + i * 90}ms both` }}>
      <div
        style={{
          width: '100%', height: '100%', boxSizing: 'border-box',
          display: 'flex', alignItems: 'center', padding: '0 14px', whiteSpace: 'nowrap', overflow: 'hidden',
          background: `linear-gradient(90deg, ${accDark} 0%, ${acc} 100%)`, color: '#fff', fontSize: 26, letterSpacing: 0.5,
          clipPath: 'polygon(0 0, 100% 0, 88% 100%, 0 100%)',
        }}
      >
        {strip}
      </div>
    </div>
  </div>
);

const BigText = ({ text, width }: { text: string; width: number }) => (
  <span style={{ fontSize: fitSize(text, 52, width), lineHeight: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'clip', letterSpacing: 0.5 }}>{text}</span>
);

/* ---------------- bottom: text + countdown ---------------- */
const Countdown = ({ acc, light, runKey }: { acc: string; light: string; runKey: string }) => {
  const { timer, now } = useScheduleTimer(true);
  const shown = clock(shownLeft(timer, now));
  const label = (timer.label || '').toUpperCase();
  if (!label && !shown) return null;
  return (
    <div key={runKey} style={{ position: 'absolute', left: 56, bottom: 64, display: 'flex', alignItems: 'baseline', gap: 28, whiteSpace: 'nowrap', animation: 't13HsUp 600ms cubic-bezier(.2,.8,.2,1) 200ms both' }}>
      {label && (
        <span
          style={{
            fontSize: 74, lineHeight: 1, letterSpacing: 1,
            background: `linear-gradient(180deg, ${light} 0%, ${acc} 100%)`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
            filter: 'drop-shadow(0 4px 0 rgba(0,0,0,.55)) drop-shadow(0 6px 16px rgba(0,0,0,.45))',
          }}
        >
          {label}
        </span>
      )}
      {shown && (
        <span style={{ fontSize: 136, lineHeight: 0.8, color: '#fff', fontVariantNumeric: 'tabular-nums', textShadow: '0 5px 0 rgba(0,0,0,.45), 0 8px 24px rgba(0,0,0,.5)' }}>{shown}</span>
      )}
    </div>
  );
};

/* ---------------- controller (below the 1080 frame) ---------------- */
const btn = (primary: string, on = true): React.CSSProperties => ({
  padding: '7px 10px', border: 0, borderRadius: 6, cursor: 'pointer', font: '700 12px system-ui, sans-serif',
  color: '#fff', background: on ? primary : 'rgba(255,255,255,0.12)',
});
const sep = <span style={{ width: 1, height: 24, background: 'rgba(255,255,255,0.2)', margin: '0 4px' }} />;

export const ScheduleController = ({ primary, onPreview }: { primary: string; onPreview: () => void }) => {
  const { timer, now } = useScheduleTimer(true);
  const left = timerLeft(timer, now);
  const running = timer.endAt != null;
  const paused = timer.pausedLeft != null;
  const [min, setMin] = useState('10');
  const [sec, setSec] = useState('0');
  const [label, setLabel] = useState(timer.label);
  const typing = useRef(false);
  useEffect(() => { if (!typing.current) setLabel(timer.label); }, [timer.label]);
  const ms = (Math.max(0, Number(min) || 0) * 60 + Math.max(0, Number(sec) || 0)) * 1000;
  const stop = (e: React.KeyboardEvent) => e.stopPropagation();
  const field: React.CSSProperties = { padding: '7px 8px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.25)', background: '#0b0d12', color: '#fff', font: '700 13px system-ui, sans-serif', outline: 'none' };
  const lab: React.CSSProperties = { font: '600 12px system-ui, sans-serif', color: 'rgba(255,255,255,0.7)', display: 'inline-flex', alignItems: 'center', gap: 6 };
  const col = (c: ColumnMode) => timerActions.column(c);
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
          placeholder="text before the timer"
          style={{ ...field, width: 150 }}
        />
      </label>
      {LABEL_PRESETS.map((p) => (
        <button key={p} type="button" onClick={() => { setLabel(p); timerActions.label(p); }} style={btn(primary, timer.label === p)}>{p}</button>
      ))}
      {sep}
      <label style={lab}>MIN<input type="number" min={0} max={600} value={min} onChange={(e) => setMin(e.target.value)} onKeyDown={stop} style={{ ...field, width: 56 }} /></label>
      <label style={lab}>SEC<input type="number" min={0} max={59} value={sec} onChange={(e) => setSec(e.target.value)} onKeyDown={stop} style={{ ...field, width: 50 }} /></label>
      <button type="button" onClick={() => timerActions.start(ms)} style={btn(primary)} title="Start the countdown from MIN:SEC">START</button>
      {running && <button type="button" onClick={timerActions.pause} style={btn(primary, false)}>PAUSE</button>}
      {paused && <button type="button" onClick={timerActions.resume} style={btn(primary)}>RESUME</button>}
      <button type="button" onClick={() => timerActions.add(60_000)} style={btn(primary, false)}>+1 MIN</button>
      <button type="button" onClick={() => timerActions.add(-60_000)} style={btn(primary, false)}>−1 MIN</button>
      <button type="button" onClick={timerActions.clear} style={btn(primary, false)} title="Drop the manual timer: back to the automatic 5:00 loop">RESET</button>
      <span style={{ font: '700 13px system-ui, sans-serif', color: '#fff', minWidth: 64, textAlign: 'center' }}>
        {left != null ? `${clock(left)}${paused ? ' ⏸' : ''}` : `AUTO ${clock(shownLeft(timer, now))}`}
      </span>
      {sep}
      <button type="button" onClick={() => col('schedule')} style={btn(primary, timer.column === 'schedule')} title="The right column shows the match schedule">SCHEDULE</button>
      <button type="button" onClick={() => col('teams')} style={btn(primary, timer.column === 'teams')} title="The right column shows every participating team, 6 a page">PARTICIPATING TEAMS</button>
      <label style={lab} title="Seconds each page of teams stays up">SEC/PAGE<input type="number" min={2} max={60} value={timer.pageSec} onChange={(e) => timerActions.pageSec(Number(e.target.value))} onKeyDown={stop} style={{ ...field, width: 50 }} /></label>
      {sep}
      <button type="button" onClick={onPreview} style={btn(primary, false)} title="Replay the opening (demo data when there is no match yet)">▶ PREVIEW</button>
    </span>
  );
};

/* ---------------- the screen ---------------- */
const HighlightSchedule: React.FC<Props> = ({ tournament, matches: propMatches, matchDatas: propDatas, selectedScheduleMatches }) => {
  const pal = usePal(tournament);
  const acc = pal.gold;
  const accDark = pal.violet;
  const light = mix(acc, '#FFFFFF', 0.55);
  const { timer: ctl } = useScheduleTimer(); // column switch (no ticking here)
  const canvasRef = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const merged = useMemo(() => {
    const all = propMatches || [];
    const datas = propDatas || [];
    const byId = new Map(datas.filter((d) => d?.matchId != null).map((d) => [String(d.matchId), d]));
    return all
      .map((m, i) => ({ m, md: byId.get(String(m._id)) ?? (datas[i]?.matchId == null ? datas[i] : undefined) }))
      .sort((a, b) => matchNo(a.m, 0) - matchNo(b.m, 0));
  }, [propMatches, propDatas]);

  const demoList = useMemo(() => {
    const maps = ['Rondo', 'Erangel', 'Erangel', 'Erangel', 'Miramar', 'Miramar'];
    return maps.map((map, i) => ({
      m: { _id: `demo${i}`, matchNo: i + 1, map } as Match,
      md: i < 2 ? { matchNo: i + 1, teams: demoTeams(16).map((t, k) => ({ ...t, slot: k + 1, placePoints: k === i ? 10 : 0 })) } : { teams: demoTeams(16).map((t, k) => ({ ...t, slot: k + 1 })) },
    }));
  }, []);

  const useDemo = !merged.length && demo;
  const source = useDemo ? demoList : merged;
  const played = (md: any, i: number) => (useDemo ? i < 2 : !!md && (md.teams?.length ?? 0) > 0 && isMatchPlayed(md));

  const cards = useMemo(() => {
    const picked = !useDemo && selectedScheduleMatches?.length ? source.filter((x) => selectedScheduleMatches.includes(String(x.m._id))) : source;
    return picked.map(({ m, md }, i) => {
      const no = matchNo(m, i);
      if (!played(md, source.indexOf(picked[i]))) return { m, no, played: false, wwcd: null as any };
      const ranked = computeMatchStandings({ teams: md.teams });
      return { m, no, played: true, wwcd: ranked.find((t: any) => t.wwcd) ?? ranked[0] ?? null };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, useDemo, selectedScheduleMatches]);

  const nextIdx = cards.findIndex((c) => !c.played);
  // a window of 6 around the next match (the last ones when all are played)
  const anchor = nextIdx < 0 ? cards.length : nextIdx;
  const start = Math.max(0, Math.min(anchor - 2, cards.length - PER_PAGE));
  const shown = cards.slice(start, start + PER_PAGE);

  // participating teams, 6 a page, paging every pageSec
  const teams = useMemo(() => participatingTeams(source.map((x) => x.md).filter(Boolean)), [source]);
  const pages = Math.max(1, Math.ceil(teams.length / PER_PAGE));
  const [page, setPage] = useState(0);
  const teamsOn = ctl.column === 'teams';
  useEffect(() => {
    setPage(0);
    if (!teamsOn || pages < 2) return undefined;
    const id = window.setInterval(() => setPage((p) => (p + 1) % pages), ctl.pageSec * 1000);
    return () => window.clearInterval(id);
  }, [teamsOn, pages, ctl.pageSec, run]);
  const pageNo = Math.min(page, pages - 1);
  const pageTeams = teams.slice(pageNo * PER_PAGE, pageNo * PER_PAGE + PER_PAGE);

  const colKey = `${run}-${ctl.column}-${teamsOn ? pageNo : 0}`;
  const heading = teamsOn ? 'PARTICIPATING TEAMS' : 'SCHEDULE';

  return (
    <div ref={canvasRef} style={{ position: 'relative', width: 1920, height: 1080, overflow: 'visible', background: 'transparent', fontFamily: FONT_HEAD, fontWeight: 800, color: '#fff', lineHeight: 1 }}>
      <style>{KEYFRAMES}</style>
      <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
        {/* column heading */}
        <div key={`h-${run}-${ctl.column}`} style={{ position: 'absolute', left: COL_X, top: HEAD_Y - 30, width: COL_W, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', animation: 't13HsIn 420ms ease-out both' }}>
          <span style={{ fontSize: teamsOn ? 26 : 30, letterSpacing: 1.5, whiteSpace: 'nowrap', color: light, textShadow: '0 2px 6px rgba(0,0,0,.6)' }}>{heading}</span>
          {teamsOn && pages > 1 && (
            <span style={{ fontSize: 20, padding: '3px 8px', whiteSpace: 'nowrap', background: hexA('#000000', 0.55), color: '#fff', fontVariantNumeric: 'tabular-nums' }}>{pageNo + 1} / {pages}</span>
          )}
        </div>

        {teamsOn
          ? pageTeams.map((t, i) => {
            const tag = tagOf(t);
            return (
              <Card
                key={`${colKey}-${String(t.teamId ?? t._id ?? i)}`}
                runKey={colKey}
                i={i}
                acc={acc}
                accDark={accDark}
                top={(
                  <>
                    <TeamLogo logo={t.teamLogo} flag={t.teamFlag} fallback={DEF_LOGO} alt="" style={{ width: 50, height: 50, objectFit: 'contain', flex: 'none' }} />
                    <BigText text={tag} width={COL_W - 96} />
                  </>
                )}
                strip={num(t.slot) ? `SLOT ${String(num(t.slot)).padStart(2, '0')}` : String(t.teamName || tag).toUpperCase()}
              />
            );
          })
          : shown.map((c, i) => {
            const map = String(c.m.map || 'TBD').toUpperCase();
            return (
              <Card
                key={`${colKey}-${c.m._id}`}
                runKey={colKey}
                i={i}
                acc={acc}
                accDark={accDark}
                top={<BigText text={map} width={COL_W - (c.played ? 100 : 36)} />}
                strip={`MATCH ${c.no}`}
                logo={c.played ? c.wwcd : undefined}
                isNext={start + i === nextIdx}
                dim={c.played}
              />
            );
          })}

        {teamsOn && !teams.length && (
          <span style={{ position: 'absolute', left: COL_X, top: CARDS_Y + 20, width: COL_W, fontSize: 28, textShadow: '0 2px 6px rgba(0,0,0,.6)' }}>NO TEAMS YET</span>
        )}
        {!teamsOn && !shown.length && (
          <span style={{ position: 'absolute', left: COL_X, top: CARDS_Y + 20, width: COL_W, fontSize: 28, textShadow: '0 2px 6px rgba(0,0,0,.6)' }}>NO MATCHES SCHEDULED</span>
        )}

        <Countdown acc={acc} light={light} runKey={`${run}`} />
      </div>
      <FloatingScheduleControls anchorRef={canvasRef} primary={acc} showSize={false} caption="SCHEDULE">
        <ScheduleController primary={acc} onPreview={() => { if (!merged.length) setDemo(true); setRun((r) => r + 1); }} />
      </FloatingScheduleControls>
    </div>
  );
};

export default HighlightSchedule;
