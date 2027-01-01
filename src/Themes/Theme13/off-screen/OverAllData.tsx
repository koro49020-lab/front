// THEME13 OVERALL STANDINGS: styled after the BGIS overall-standings screen
// (the user's Downloads\overall.PNG), the same look as Theme13 MatchData.
//
//                        OVERALL STANDINGS
//                      GRAND FINALS - MATCH 2
//   ┌01──[LOGO]─(4 player photos rising above)── DAMAGE   KNOCKS   AVG. SURV. ┐ gold #1 banner
//   └────────────────────────────────────────────  4297      23      25:08    ┘
//   ┌  # TEAM NAME  🐔 POS. FIN. TOT.┐   ┌  # TEAM NAME  🐔 POS. FIN. TOT.┐  accent headers
//   │▲ 01 ◯ SOUL    1  12   23   35 │   │▲ 09 ◯ GENS    0   4   11   15 │  dark rows
//   │ … 8 rows                       │   │ … 8 rows                       │
//
// Standings: the shared buildOverallStandings (official tie-break, Total Score
// first, rankChange vs before the last played match). ▲ = up, ▼ = down,
// — = same (or no earlier match to compare with). The chicken column counts WWCDs.
// Banner stats are the leader's whole-event sums over every played match:
// DAMAGE, KNOCKS, AVG. SURV. (mean of the players' survival time per match).
// Manual rounds (API off) have none of those: WWCD / FIN. PTS / TOT. PTS instead.
//
// Transparent canvas: the DisplayHud DEFAULT BACKGROUND (or the tournament's own)
// shows behind it (OverAllData is in BACKDROP_VIEWS). 16 teams a page (two
// columns of 8); more teams page via useRankingPager (rankingPageCount
// 'Theme13' OverAllData = 16 a page), so the DisplayHud page buttons match.
// Motion: CSS transitions only. PREVIEW sits below the 1080 frame.
import React, { useMemo, useState } from 'react';
import { buildOverallStandings, isMatchPlayed } from '../../shared/hooks/officialStandings';
import { rankingPageCount, useRankingPager } from '../../shared/hooks/rankingPager';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { playerPhoto } from '../../shared/playerPhoto';
import { characterFor, isDefaultPhoto } from '../../shared/defaultCharacter';
import { useAfter, demoTeams, num, tagOf, NoData, GoldChicken, GOLD_BANNER_BG, STANDINGS_GOLD_LIGHT } from '../screen';
import { FONT, WHITE, mix, hexA, previewBtn, apiOn } from '../kit';
import { cdnImg } from '../../shared/cdnImage';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string; [k: string]: any };
  round?: any;
  match?: { matchNo?: number; _matchNo?: number } | null;
  overallData?: any;
  matchDatas?: any[];
  matches?: unknown[];
}

export interface StandingRow {
  teamId: string;
  teamName?: string;
  teamTag?: string;
  teamLogo?: string;
  teamFlag?: string;
  totalKills?: number;
  totalPlacePoints?: number;
  totalScore?: number;
  wwcd?: number;
  rank?: number;
}

export const PER_PAGE = 16;
const PER_COL = 8;
const PAGE_MS = 12_000;
const ACCENT = '#5A2CF0';
const ROW_BG = 'rgba(16,14,24,0.92)';
const UP = '#22C55E';
const DOWN = '#E5141B';

/* Geometry (1920×1080) */
const X0 = 94;
const FULL_W = 1642;
const COL_GAP = 36;
const COL_W = (FULL_W - COL_GAP) / 2; // 803
const BANNER_TOP = 250;
const BANNER_H = 176;
const TABLE_TOP = 448;
const HEAD_H = 46;
const ROW_H = 66;
const C = { move: 52, rank: 58, logo: 64, wwcd: 66, pos: 112, fin: 112, tot: 112 };

const pad2 = (n: number) => String(n).padStart(2, '0');

export function mmss(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const idOf = (t: any) => String(t?.teamId ?? t?._id ?? '');

/** isMatchPlayed, safe for a match with no team list or a team with no players. */
const played = (m: any): boolean =>
  isMatchPlayed({ ...m, teams: (Array.isArray(m?.teams) ? m.teams : []).map((t: any) => ({ ...t, players: Array.isArray(t?.players) ? t.players : [] })) });

/** The team's whole-event sums over every played match: damage, knocks,
 *  average survival (per player per match) and its latest roster. */
export function leaderTotals(matchDatas: any[] | null | undefined, teamId: string) {
  let damage = 0;
  let knocks = 0;
  let surv = 0;
  let survN = 0;
  let players: any[] = [];
  for (const m of matchDatas || []) {
    if (!played(m)) continue;
    const t = (m?.teams || []).find((x: any) => idOf(x) === teamId);
    if (!t?.players?.length) continue;
    players = t.players;
    for (const p of t.players) {
      damage += num(p.damage);
      knocks += num(p.knockouts);
      const s = num(p.survivalTime);
      if (s > 0) { surv += s; survN += 1; }
    }
  }
  return { damage: Math.round(damage), knocks, avgSurv: survN ? surv / survN : 0, players };
}

/* Demo: the reference's numbers. */
const DEMO_TAGS = ['SOUL', 'WF', 'RNTX', 'OG', 'VS', 'RGE', 'TT', 'NINZ', 'GENS', 'GODL', 'NBE', 'MYTH', 'VE', 'LEFP', 'WELT', 'K9'];
const DEMO = [[1, 12, 23, 1], [1, 13, 19, -1], [0, 5, 18, -1], [0, 6, 11, -1], [0, 3, 14, 0], [0, 6, 10, 2], [0, 5, 10, 0], [0, 5, 10, -2], [0, 4, 11, 3], [0, 1, 12, -1], [0, 1, 6, -1], [0, 2, 4, 1], [0, 0, 6, 2], [0, 0, 4, -1], [0, 0, 3, -1], [0, 1, 1, -1]];
const demoRows = () => demoTeams(16).map((t: any, i: number) => {
  const [wwcd, pos, fin, move] = DEMO[i];
  return {
    ...t, teamId: t._id, teamTag: DEMO_TAGS[i], teamName: DEMO_TAGS[i], rank: i + 1,
    wwcd, totalPlacePoints: pos, placePoints: pos, totalKills: fin, totalScore: pos + fin, total: pos + fin, rankChange: move,
  };
});

/* -------------------- #1 banner -------------------- */
const Photo: React.FC<{ url?: string; style: React.CSSProperties }> = ({ url, style }) => (
  <img
    src={playerPhoto(url) || characterFor(url)}
    alt=""
    decoding="async"
    onError={(e) => { const t = e.target as HTMLImageElement; if (!isDefaultPhoto(t.src)) t.src = characterFor(t.src); }}
    style={{ position: 'absolute', objectFit: 'cover', objectPosition: 'top center', filter: 'drop-shadow(0 8px 18px rgba(0,0,0,.45))', ...style }}
  />
);

const Banner: React.FC<{ team: any; players: any[]; stats: [string, string | number][]; on: boolean }> = ({ team, players: roster, stats, on }) => {
  const players: any[] = roster.slice(0, 4);
  while (players.length < 4) players.push({ _id: `empty${players.length}` });
  const photoW = 170;
  const photoH = BANNER_H + 60;
  return (
    <div
      data-testid="t13-oa-banner"
      style={{
        position: 'absolute', left: X0, top: BANNER_TOP, width: FULL_W, height: BANNER_H,
        clipPath: on ? 'inset(-80px 0 0 0)' : 'inset(-80px 100% 0 0)', transition: 'clip-path 700ms cubic-bezier(.65,0,.25,1)',
      }}
    >
      <div style={{ position: 'absolute', inset: 0, background: GOLD_BANNER_BG }} data-testid="t13-oa-gold" />
      <span style={{ position: 'absolute', left: 20, top: 8, fontSize: 40, lineHeight: 1, color: WHITE, textShadow: '0 2px 6px rgba(0,0,0,.25)' }}>01</span>
      <div style={{ position: 'absolute', left: 20, top: 52, width: 104, height: 104, background: WHITE, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 8, boxSizing: 'border-box' }}>
        <TeamLogo logo={team.teamLogo} flag={team.teamFlag} fallback="/def_logo.png" alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
      </div>
      {players.map((p, i) => (
        <Photo
          key={p._id ?? i}
          url={p.picUrl}
          style={{
            left: 150 + i * (photoW - 34), bottom: 0, width: photoW, height: photoH, zIndex: i % 2 ? 2 : 1,
            opacity: on ? 1 : 0, transform: on ? 'translateY(0)' : 'translateY(40px)',
            transition: `opacity 400ms linear ${350 + i * 110}ms, transform 600ms cubic-bezier(.2,.8,.2,1) ${350 + i * 110}ms`,
          }}
        />
      ))}
      <div style={{ position: 'absolute', right: 36, top: 0, bottom: 0, display: 'flex', alignItems: 'center', gap: 56 }}>
        {stats.map(([label, value]) => (
          <div key={label} data-testid="t13-oa-stat" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, opacity: on ? 1 : 0, transition: 'opacity 400ms linear 600ms' }}>
            <span style={{ fontSize: 32, lineHeight: 1, color: hexA(WHITE, 0.92), letterSpacing: '0.04em' }}>{label}</span>
            <span style={{ fontSize: 104, lineHeight: 0.9, color: WHITE, fontVariantNumeric: 'tabular-nums', textShadow: '0 4px 12px rgba(0,0,0,.25)' }}>{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

/* -------------------- table column -------------------- */

const Head: React.FC<{ accent: string }> = ({ accent }) => (
  <div style={{ height: HEAD_H, display: 'flex', alignItems: 'center', background: `linear-gradient(90deg, ${mix(accent, '#000000', 0.2)}, ${accent})`, fontSize: 24, color: WHITE, letterSpacing: '0.03em' }}>
    <span style={{ width: C.move + C.rank, textAlign: 'center', paddingLeft: C.move / 2, boxSizing: 'border-box' }}>#</span>
    <span style={{ flex: 1, paddingLeft: C.logo / 2 }}>TEAM NAME</span>
    <span style={{ width: C.wwcd, display: 'flex', justifyContent: 'center' }} title="WWCD"><GoldChicken size={30} testId="t13-oa-chicken" /></span>
    <span style={{ width: C.pos, textAlign: 'center' }}>POS. PTS.</span>
    <span style={{ width: C.fin, textAlign: 'center' }}>FIN. PTS.</span>
    <span style={{ width: C.tot, textAlign: 'center' }}>TOT. PTS.</span>
  </div>
);

/** ▲ up (green), ▼ down (red), — same or nothing to compare with. */
const Move: React.FC<{ change: number | null | undefined }> = ({ change }) => {
  const c = Number(change) || 0;
  const dir = c > 0 ? 'up' : c < 0 ? 'down' : 'same';
  return (
    <span data-testid="t13-oa-move" data-move={dir} style={{ width: C.move, display: 'flex', justifyContent: 'center', alignItems: 'center', flex: 'none' }}>
      {dir === 'same'
        ? <span style={{ width: 20, height: 4, background: WHITE }} />
        : <span style={{ width: 0, height: 0, borderLeft: '12px solid transparent', borderRight: '12px solid transparent', ...(dir === 'up' ? { borderBottom: `18px solid ${UP}` } : { borderTop: `18px solid ${DOWN}` }) }} />}
    </span>
  );
};

const Row: React.FC<{ t: any; rank: number; i: number; on: boolean }> = ({ t, rank, i, on }) => (
  <div
    data-testid="t13-oa-row"
    style={{
      height: ROW_H, marginTop: 2, display: 'flex', alignItems: 'center', background: ROW_BG, color: WHITE, fontSize: 34, lineHeight: 1,
      opacity: on ? 1 : 0, transform: on ? 'translateX(0)' : 'translateX(-30px)',
      transition: `opacity 300ms linear ${i * 45}ms, transform 450ms cubic-bezier(.2,.8,.2,1) ${i * 45}ms`,
    }}
  >
    <Move change={t.rankChange} />
    <span style={{ width: C.rank, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{pad2(rank)}</span>
    <span style={{ width: C.logo, height: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
      <TeamLogo logo={t.teamLogo} flag={t.teamFlag} fallback="/def_logo.png" alt="" style={{ maxWidth: 48, maxHeight: 48, objectFit: 'contain' }} />
    </span>
    <span style={{ flex: 1, minWidth: 0, paddingLeft: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tagOf(t)}</span>
    <span data-testid="t13-oa-wwcd" style={{ width: C.wwcd, textAlign: 'center', fontVariantNumeric: 'tabular-nums', color: num(t.wwcd) > 0 ? STANDINGS_GOLD_LIGHT : WHITE, textShadow: num(t.wwcd) > 0 ? '0 0 10px rgba(212,167,44,.6)' : undefined }}>{num(t.wwcd)}</span>
    <span style={{ width: C.pos, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{num(t.totalPlacePoints ?? t.placePoints)}</span>
    <span style={{ width: C.fin, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{num(t.totalKills)}</span>
    <span style={{ width: C.tot, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{num(t.totalScore ?? t.total)}</span>
  </div>
);

const OverAllData: React.FC<Props> = ({ tournament, round, match, overallData, matchDatas = [] }) => {
  const accent = tournament?.primaryColor || ACCENT;
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const real = useMemo(() => buildOverallStandings(matchDatas as any, overallData) as any[], [matchDatas, overallData]);
  const demoList = useMemo(demoRows, []);
  const showDemo = !real.length && demo;
  const rows: any[] = real.length ? real : showDemo ? demoList : [];
  const leader = rows[0];
  const api = apiOn(round) || showDemo;

  const totals = useMemo(() => (leader && !showDemo ? leaderTotals(matchDatas, idOf(leader)) : null), [leader, showDemo, matchDatas]);
  const leaderPlayers: any[] = useMemo(() => {
    if (showDemo) return leader?.players || [];
    if (totals?.players.length) return totals.players;
    const snap = (overallData?.teams || []).find((x: any) => idOf(x) === idOf(leader));
    return snap?.players || [];
  }, [showDemo, leader, totals, overallData]);
  const stats: [string, string | number][] = !leader ? [] : api
    ? (showDemo
      ? [['DAMAGE', 4297], ['KNOCKS', 23], ['AVG. SURV.', '25:08']]
      : [['DAMAGE', totals?.damage ?? 0], ['KNOCKS', totals?.knocks ?? 0], ['AVG. SURV.', mmss(totals?.avgSurv ?? 0)]])
    : [['WWCD', num(leader.wwcd)], ['FIN. PTS', num(leader.totalKills)], ['TOT. PTS', num(leader.totalScore ?? leader.total)]];

  const pages = rankingPageCount('Theme13', 'OverAllData', rows.length);
  const page = useRankingPager('OverAllData', pages, PAGE_MS);
  const pageRows = rows.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
  const cols = [pageRows.slice(0, PER_COL), pageRows.slice(PER_COL)];

  // "GRAND FINALS - MATCH 2": the round, and the selected match (else the count played).
  const playedCount = (matchDatas || []).filter(played).length;
  const matchNo = match?.matchNo ?? match?._matchNo ?? (playedCount || (showDemo ? 2 : null));
  const subtitle = [String(round?.roundName || (showDemo ? 'GRAND FINALS' : '')).toUpperCase(), matchNo != null ? `MATCH ${matchNo}` : '']
    .filter(Boolean).join(' - ');

  const head = useAfter(100, run);
  const bannerOn = useAfter(300, run);
  const rowsOn = useAfter(600, `${run}-${page}`);

  return (
    <div data-testid="t13-oa-root" style={{ width: 1920, height: 1080, position: 'relative', overflow: 'visible', fontFamily: FONT, fontWeight: 700, color: WHITE, background: 'transparent' }}>
      {tournament?.torLogo && (
        <img data-testid="t13-oa-torlogo" src={cdnImg(tournament.torLogo, 'torLogo')} alt="" style={{ position: 'absolute', right: 40, top: 30, height: 160, maxWidth: 260, objectFit: 'contain', zIndex: 5 }} />
      )}
      {rows.length === 0 ? (
        <NoData text="NO OVERALL DATA AVAILABLE" pal={{ gold: accent } as any} />
      ) : (
        <>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 58, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, opacity: head ? 1 : 0, transform: head ? 'none' : 'translateY(-20px)', transition: 'opacity 400ms linear, transform 600ms cubic-bezier(.2,.8,.2,1)' }}>
            <span style={{ fontSize: 100, lineHeight: 0.9, letterSpacing: '0.01em', textShadow: '0 6px 24px rgba(0,0,0,.45)', whiteSpace: 'nowrap' }}>OVERALL STANDINGS</span>
            {subtitle && <span style={{ fontSize: 44, lineHeight: 1, letterSpacing: '0.06em', color: hexA(WHITE, 0.72), textShadow: '0 3px 10px rgba(0,0,0,.45)' }}>{subtitle}</span>}
          </div>
          {leader && <Banner key={`b${run}`} team={leader} players={leaderPlayers} stats={stats} on={bannerOn} />}
          {cols.map((list, c) => (list.length ? (
            <div key={c} style={{ position: 'absolute', left: X0 + c * (COL_W + COL_GAP), top: TABLE_TOP, width: COL_W }}>
              <Head accent={accent} />
              {list.map((t, i) => (
                <Row key={idOf(t) || i} t={t} rank={num(t.rank) || page * PER_PAGE + c * PER_COL + i + 1} i={c * PER_COL + i} on={rowsOn} />
              ))}
            </div>
          ) : null))}
        </>
      )}
      <button type="button" onClick={() => { if (!real.length) setDemo(true); setRun((r) => r + 1); }} style={previewBtn(20, 1100)}>▶ PREVIEW OVERALL STANDINGS</button>
    </div>
  );
};

export default OverAllData;
