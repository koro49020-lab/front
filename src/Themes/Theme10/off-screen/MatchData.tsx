// THEME10 MATCH RANKINGS — this match's standings.
// NOTE: PublicThemeRenderer owns the single socket. Rows come from the shared
// computeMatchStandings (official tie-break); pages from useRankingPager
// (DisplayHud page buttons, 8 rows a page — rankingPageCount 'Theme10').
//
//   ┌───────────────────────┐          MATCH RANKINGS
//   │ #1 team's players in  │     [ROUND DAY n][MATCH n / N]
//   │ a 1-2-1 diamond       │  RANK  TEAM          PLACE  ELIMS  TOTAL
//   │                       │  #1   [logo] RoW      10     12     22
//   │ #1 [logo] RoW         │  #2   …
//   │ 10     12     22      │
//   │ PLACE  ELIMS  TOTAL   │
//   └───────────────────────┘
import React, { useMemo, useState } from 'react';
import { computeMatchStandings } from '../../shared/hooks/officialStandings';
import { rankingPageCount, useRankingPager } from '../../shared/hooks/rankingPager';
import { usePalette, type Palette } from '../shell';
import { TeamLogo } from '../../shared/components/TeamLogo';
import {
  Title, Photo, Stage, Slab, TeamMark, useAfter, useSteps, useCountUp, demoTeams, num,
  FONT, TEXT_SHADOW, EASE, DEF_LOGO, type RoundLike, type MatchLike,
} from '../kit';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string };
  round?: RoundLike | null;
  match?: MatchLike | null;
  matchData?: { _id?: string; teams?: any[] } | null;
  matches?: unknown[];
}

const PER_PAGE = 8;
const LEFT_W = 800;
/** The #1 panel's players: a 1-2-1 DIAMOND roster showcase — just the
 *  player pictures (no card, no name), big, over the whole panel height;
 *  see the 2027-01-01 note below. The figures overlap a
 *  little like a line-up: the bottom one stands in front, the top one behind.
 *            [ 1 ]
 *      [ 2 ]       [ 3 ]
 *            [ 4 ]            roster order, top → sides → bottom */
// 2027-01-01: twice the size (was 340×450, user: "increase the size x2") and
// faded out from the bottom; the faded lower bodies run behind the #1 line and
// the stats (those sit on top, zIndex 5). The panel clips the outer edges.
// 2027-01-01 later: every figure 40 px higher, the front (last) one raised
// most so it doesn't sink behind the #1 line; side players pulled in a bit
// (spread 220 → 200) so less of their arms is cut at the panel edge, and the
// whole set is clipped to the 800×1080 panel box (see LeaderPanel).
const FIG = { w: 680, h: 900, spread: 200 };
const FIG_MID = Math.round((LEFT_W - FIG.w) / 2);
const FIG_X = [FIG_MID - FIG.spread, FIG_MID, FIG_MID + FIG.spread];
/** Fade from the bottom, over the whole panel (not per player, so every
 *  player fades at the same height): solid down to y 640, gone at y 870 —
 *  just under the #1 TEAM TAG line (user: keep them till the tag). */
const FIG_FADE = 'linear-gradient(180deg, #000 0px, #000 640px, rgba(0,0,0,0) 870px)';
/** Per roster slot: column, box top (px), stacking, entrance beat. */
const DIAMOND: { col: number; y: number; z: number; beat: number }[] = [
  { col: 1, y: -130, z: 1, beat: 0 }, // top (back) — raised more so it shows above the others
  { col: 0, y: 50, z: 2, beat: 1 }, // middle left
  { col: 2, y: 50, z: 2, beat: 1 }, // middle right
  { col: 1, y: 90, z: 3, beat: 2 }, // bottom (front) — was 180
];
const diamondSlot = (i: number): React.CSSProperties => {
  const d = DIAMOND[i];
  return { left: FIG_X[d.col], top: d.y, width: FIG.w, height: FIG.h, zIndex: d.z };
};
/** Background: the #1 team's logo, black & white, turned 45°, behind the players. */
const BG_LOGO = 640;

/** One #1 player: the whole picture, standing on its box's bottom edge, (the fade is on the group, see FIG_FADE). */
const PlayerFigure = ({ p, on, delay, style }: { p: any; on: boolean; delay: number; style: React.CSSProperties }) => (
  <div style={{ position: 'absolute', ...style }}>
    <Photo url={p?.picUrl} on={on} delay={delay} fit='contain' fade={false} style={{ position: 'absolute', inset: 0, overflow: 'visible' }} />
  </div>
);

const TABLE = { left: 870, top: 330, w: 980, rowH: 74, headH: 44 };
const COLS = { rank: 110, place: 170, elims: 150, total: 170 };

export const BigStat = ({ value, label, pal, on }: { value: number; label: string; pal: Palette; on: boolean }) => {
  const v = useCountUp(value, on, 900);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, minWidth: 150 }}>
      <span style={{ fontSize: 104, lineHeight: 0.85, color: '#fff', textShadow: TEXT_SHADOW, fontVariantNumeric: 'tabular-nums' }}>{Math.round(v)}</span>
      <span style={{ fontSize: 26, color: '#fff', background: pal.block, padding: '4px 14px', letterSpacing: '0.05em' }}>{label}</span>
    </div>
  );
};

/** The left column: the leader's players + its numbers. */
export const LeaderPanel = ({ team, stats, pal, run }: { team: any; stats: { label: string; value: number }[]; pal: Palette; run: unknown }) => {
  const s = useSteps(150, run);
  const nums = useAfter(1100, run);
  const players: any[] = (team?.players || []).slice(0, 4);
  return (
    <Slab w={LEFT_W} h={1080} s={s} offset={0} bg={`linear-gradient(170deg, #0b0d18 0%, ${pal.dark} 70%, ${pal.block} 130%)`} style={{ left: 0, top: 0 }}>
      {/* roster order in the 1-2-1 diamond: top first, then the two sides
          together, then the bottom. Clipped to the panel's own box — the
          slanted panel's clip reaches past its right edge, so the big
          figures would spill onto the table without this. */}
      <div style={{ position: 'absolute', left: 0, top: 0, width: LEFT_W, height: 1080, overflow: 'hidden' }}>
        {/* the #1 team's logo behind the players: black & white, turned 45°, faint */}
        <TeamLogo
          logo={team?.teamLogo}
          fallback={DEF_LOGO}
          variant="torLogo"
          alt=""
          style={{
            position: 'absolute', left: (LEFT_W - BG_LOGO) / 2, top: 10, width: BG_LOGO, height: BG_LOGO, objectFit: 'contain', zIndex: 0,
            transform: 'rotate(45deg)', filter: 'grayscale(1) contrast(1.1)', opacity: s[2] ? 0.2 : 0,
            transition: `opacity 700ms ${EASE}`, pointerEvents: 'none',
          }}
        />
        <div style={{ position: 'absolute', inset: 0, WebkitMaskImage: FIG_FADE, maskImage: FIG_FADE }}>
        {players.map((p, i) => (
          <PlayerFigure key={p._id ?? i} p={p} on={s[2]} delay={DIAMOND[i].beat * 140} style={diamondSlot(i)} />
        ))}
        </div>
      </div>
      <div style={{ position: 'absolute', left: 60, bottom: 220, display: 'flex', alignItems: 'center', gap: 26, zIndex: 5 }}>
        <span style={{ fontSize: 150, lineHeight: 0.8, color: '#fff', textShadow: TEXT_SHADOW, fontStyle: 'italic' }}>#1</span>
        <TeamMark logo={team?.teamLogo} flag={team?.teamFlag} tag={team?.teamTag} size={96} font={84} />
      </div>
      <div style={{ position: 'absolute', left: 50, right: 50, bottom: 50, display: 'flex', justifyContent: 'space-around', zIndex: 5 }}>
        {stats.map((st) => <BigStat key={st.label} value={st.value} label={st.label} pal={pal} on={nums} />)}
      </div>
    </Slab>
  );
};

const MatchData: React.FC<Props> = ({ tournament, round, match, matchData, matches }) => {
  const pal = usePalette(tournament?.primaryColor, tournament?.secondaryColor);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const real = useMemo(() => computeMatchStandings(matchData as any) as any[], [matchData]);
  const rows: any[] = real.length ? real : demo ? computeMatchStandings({ teams: demoTeams(16) }) : [];
  const pages = rankingPageCount('Theme10', 'MatchData', rows.length);
  const page = useRankingPager('MatchData', pages, 10_000);
  const pageRows = rows.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
  const leader = rows[0];
  const key = `${run}-${page}`;
  const head = useAfter(300, key);

  return (
    <Stage pal={pal} onPreview={() => { if (!real.length) setDemo(true); setRun((r) => r + 1); }}>
      {leader && (
        <LeaderPanel
          team={leader}
          pal={pal}
          run={run}
          stats={[
            { label: 'PLACE PTS', value: num(leader.placePoints) },
            { label: 'ELIMS', value: num(leader.totalKills) },
            { label: 'TOTAL PTS', value: num(leader.total) },
          ]}
        />
      )}
      <div style={{ position: 'absolute', right: 70, top: 70 }}>
        <Title white="MATCH" colour="RANKINGS" pal={pal} round={round} match={match} total={matches?.length} on={head} align="right" size={140} />
      </div>
      {rows.length > 0 && (
        <RankTable
          fadeRows
          pal={pal}
          run={key}
          heads={['PLACE PTS', 'ELIMS', 'TOTAL PTS']}
          rows={pageRows.map((t, i) => ({
            key: String(t.teamId ?? t._id),
            rank: page * PER_PAGE + i + 1,
            team: t,
            cells: [num(t.placePoints), num(t.totalKills), num(t.total)],
          }))}
        />
      )}
    </Stage>
  );
};

/* ---------------- the table (also used by OverAllData) ---------------- */
/** Row background for fadeRows (user's match data.PNG): the theme colour
 *  behind rank + team, fading to near-black toward the right. */
const rowFade = (pal: Palette) =>
  `linear-gradient(90deg, ${pal.block} 0%, ${pal.blockEdge} 28%, ${pal.dark} 52%, rgba(14,10,14,.92) 72%, rgba(10,10,14,.82) 100%)`;
export interface RankRowData { key: string; rank: number; team: any; cells: (number | string)[]; change?: number | null }

export const RankTable = ({ pal, run, heads, rows, left = TABLE.left, top = TABLE.top, w = TABLE.w, rowH = TABLE.rowH, colW, teamW, showChange, fullName, fadeRows }: {
  pal: Palette; run: unknown; heads: string[]; rows: RankRowData[];
  left?: number; top?: number; w?: number; rowH?: number; colW?: number[]; teamW?: number; showChange?: boolean;
  /** Full team name (shrinks to stop short of the first number column) instead of the tag. */
  fullName?: boolean;
  /** Rows in the theme colour on the left, fading to dark on the right (Match Data reference). */
  fadeRows?: boolean;
}) => {
  const widths = colW ?? [COLS.place, COLS.elims, COLS.total];
  const tw = teamW ?? w - COLS.rank - widths.reduce((a, b) => a + b, 0);
  const head: React.CSSProperties = { fontSize: 24, color: '#fff', letterSpacing: '0.05em', textAlign: 'center', flex: 'none' };
  return (
    <div style={{ position: 'absolute', left, top, width: w, fontFamily: FONT }}>
      <div style={{ height: TABLE.headH, display: 'flex', alignItems: 'center', background: pal.block }}>
        <span style={{ ...head, width: COLS.rank }}>RANK</span>
        <span style={{ ...head, width: tw, textAlign: 'left', paddingLeft: 16, boxSizing: 'border-box' }}>TEAM</span>
        {heads.map((h, i) => <span key={h} style={{ ...head, width: widths[i] }}>{h}</span>)}
      </div>
      {rows.map((r, i) => <RankRow key={r.key} r={r} i={i} pal={pal} run={run} rowH={rowH} widths={widths} tw={tw} showChange={showChange} fullName={fullName} fadeRows={fadeRows} />)}
    </div>
  );
};

const RankRow = ({ r, i, pal, run, rowH, widths, tw, showChange, fullName, fadeRows }: {
  r: RankRowData; i: number; pal: Palette; run: unknown; rowH: number; widths: number[]; tw: number; showChange?: boolean; fullName?: boolean; fadeRows?: boolean;
}) => {
  const on = useAfter(450 + i * 90, run);
  const cell: React.CSSProperties = { flex: 'none', textAlign: 'center', fontSize: Math.round(rowH * 0.62), color: '#fff', fontVariantNumeric: 'tabular-nums', textShadow: TEXT_SHADOW };
  const ch = r.change ?? null;
  return (
    <div
      style={{
        height: rowH, marginTop: 4, display: 'flex', alignItems: 'center',
        background: fadeRows ? rowFade(pal) : i % 2 ? 'rgba(20,22,34,.88)' : 'rgba(10,12,22,.88)',
        boxShadow: fadeRows ? 'inset 0 1px 0 rgba(255,255,255,.22), inset 0 -1px 0 rgba(0,0,0,.45)' : undefined,
        opacity: on ? 1 : 0, transform: on ? 'none' : 'translateX(60px)', transition: `opacity 420ms ${EASE}, transform 420ms ${EASE}`,
      }}
    >
      <span style={{ ...cell, width: COLS.rank, alignSelf: 'stretch', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, background: fadeRows ? 'transparent' : `linear-gradient(90deg, ${pal.block}, ${pal.blockEdge})` }}>
        {showChange && (
          <span style={{ fontSize: 22, color: ch == null || ch === 0 ? '#ccc' : ch > 0 ? '#2BD47D' : '#ffb3b3' }}>
            {ch == null || ch === 0 ? '–' : ch > 0 ? '▲' : '▼'}
          </span>
        )}
        #{r.rank}
      </span>
      <div style={{ width: tw, flex: 'none', padding: '0 16px', boxSizing: 'border-box', overflow: 'hidden' }}>
        <TeamMark
          logo={r.team.teamLogo}
          flag={r.team.teamFlag}
          tag={r.team.teamTag}
          name={fullName ? (r.team.teamName || r.team.teamTag) : undefined}
          size={Math.round(rowH * 0.72)}
          font={Math.round(rowH * 0.6)}
        />
      </div>
      {r.cells.map((c, k) => (
        <span key={k} style={{ ...cell, width: widths[k], color: k === r.cells.length - 1 ? '#fff' : 'rgba(255,255,255,.92)' }}>{c}</span>
      ))}
    </div>
  );
};

export default MatchData;
