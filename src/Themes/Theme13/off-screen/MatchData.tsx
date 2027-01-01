// THEME13 MATCH DATA: "MATCH STANDINGS" for the selected match, styled after
// the BGIS points-standings screen (Downloads\matchdata1.PNG).
//
//                        MATCH STANDINGS
//                            GAME 1
//
// Colours: the #1 banner and the WWCD chicken are always GOLD (fixed, not the
// tournament colours). Everything else follows the tournament: headers are a
// primary → secondary gradient, rows are a dark primary shade, the TOT. PTS.
// cell is tinted with the secondary colour.
//   ┌01──[LOGO]─(4 player photos rising above)── DAMAGE  HEALS  KNOCKS  HEADSHOTS ┐ gold #1 banner
//   └────────────────────────────────────────────  3607   1500    20        3     ┘
//   ┌# TEAM NAME   POS. FIN. TOT.┐   ┌# TEAM NAME   POS. FIN. TOT.┐  accent headers
//   │01 ◯ WF  🐔    10  19   29  │   │09 ◯ RGE       0    5    5  │  dark rows
//   │ … 8 rows                   │   │ … 8 rows                   │
//
// Transparent canvas (the DisplayHud default background goes behind it: MatchData
// is in BACKDROP_VIEWS), tournament logo top-right like the reference.
// 16 teams a page (two columns of 8); more teams page via useRankingPager
// (rankingPageCount 'Theme13' = 16 a page), so DisplayHud page buttons work.
// Manual rounds (API off) have no damage/heals/knocks/headshots: the banner
// shows POS. / FIN. / TOT. PTS instead.
// Motion: CSS transitions only. PREVIEW sits below the 1080 frame.
import React, { useMemo, useState } from 'react';
import { computeMatchStandings } from '../../shared/hooks/officialStandings';
import { rankingPageCount, useRankingPager } from '../../shared/hooks/rankingPager';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { playerPhoto } from '../../shared/playerPhoto';
import { characterFor, isDefaultPhoto } from '../../shared/defaultCharacter';
import { useAfter, demoTeams, num, tagOf, NoData, GoldChicken, GOLD_BANNER_BG } from '../screen';
import { FONT, WHITE, mix, hexA, previewBtn, apiOn } from '../kit';
import { cdnImg } from '../../shared/cdnImage';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string };
  round?: any;
  match?: { matchNo?: number; _matchNo?: number } | null;
  matchData?: { _id?: string; teams?: any[] } | null;
  matches?: unknown[];
}

export const PER_PAGE = 16;
const PER_COL = 8;
const ACCENT = '#5A2CF0';

/* Geometry (1920×1080) */
const X0 = 130;
const FULL_W = 1660;
const COL_GAP = 40;
const COL_W = (FULL_W - COL_GAP) / 2; // 810
const BANNER_TOP = 262;
const BANNER_H = 176;
const TABLE_TOP = 462;
const HEAD_H = 46;
const ROW_H = 64;
const C = { rank: 86, logo: 64, wwcd: 56, pos: 124, fin: 124, tot: 124 };

const pad2 = (n: number) => String(n).padStart(2, '0');

const demoData = () => ({
  teams: demoTeams(16).map((t, i) => ({
    ...t,
    players: (t.players || []).map((p: any, k: number) => ({
      ...p, rank: i + 1, damage: Math.max(60, 1000 - i * 55 - k * 120), heal: 300 - i * 12, knockouts: Math.max(0, 5 - k - Math.floor(i / 4)), headShotNum: k === 0 ? 2 : 0,
    })),
  })),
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

const Banner: React.FC<{ team: any; api: boolean; on: boolean }> = ({ team, api, on }) => {
  const stats = api
    ? [['DAMAGE', Math.round(num(team.totalDamage))], ['HEALS', Math.round(num(team.totalHeal))], ['KNOCKS', num(team.totalKnockouts)], ['HEADSHOTS', num(team.totalHeadshots)]]
    : [['POS. PTS', num(team.placePoints)], ['FIN. PTS', num(team.totalKills)], ['TOT. PTS', num(team.total)]];
  const players: any[] = (team.players || []).slice(0, 4);
  while (players.length < 4) players.push({ _id: `empty${players.length}` });
  const photoW = 170;
  const photoH = BANNER_H + 60;
  return (
    <div
      data-testid="t13-md-banner"
      style={{
        position: 'absolute', left: X0, top: BANNER_TOP, width: FULL_W, height: BANNER_H,
        clipPath: on ? 'inset(-80px 0 0 0)' : 'inset(-80px 100% 0 0)', transition: 'clip-path 700ms cubic-bezier(.65,0,.25,1)',
      }}
    >
      <div data-testid="t13-md-gold" style={{ position: 'absolute', inset: 0, background: GOLD_BANNER_BG }} />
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
      <div style={{ position: 'absolute', right: 36, top: 0, bottom: 0, display: 'flex', alignItems: 'center', gap: 44 }}>
        {stats.map(([label, value]) => (
          <div key={label as string} data-testid="t13-md-stat" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, opacity: on ? 1 : 0, transition: 'opacity 400ms linear 600ms' }}>
            <span style={{ fontSize: 32, lineHeight: 1, color: hexA(WHITE, 0.92), letterSpacing: '0.04em' }}>{label}</span>
            <span style={{ fontSize: 104, lineHeight: 0.9, color: WHITE, fontVariantNumeric: 'tabular-nums', textShadow: '0 4px 12px rgba(0,0,0,.25)' }}>{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

/* -------------------- table column -------------------- */
const Head: React.FC<{ accent: string; second: string }> = ({ accent, second }) => (
  <div data-testid="t13-md-head" style={{ height: HEAD_H, display: 'flex', alignItems: 'center', background: `linear-gradient(90deg, ${accent} 0%, ${mix(accent, second, 0.5)} 60%, ${second} 100%)`, fontSize: 24, color: WHITE, letterSpacing: '0.03em' }}>
    <span style={{ width: C.rank, textAlign: 'center' }}>#</span>
    <span style={{ flex: 1, paddingLeft: 18 }}>TEAM NAME</span>
    <span style={{ width: C.pos, textAlign: 'center' }}>POS. PTS.</span>
    <span style={{ width: C.fin, textAlign: 'center' }}>FIN. PTS.</span>
    <span style={{ width: C.tot, textAlign: 'center' }}>TOT. PTS.</span>
  </div>
);

const Row: React.FC<{ t: any; rank: number; i: number; on: boolean; accent: string; second: string }> = ({ t, rank, i, on, accent, second }) => (
  <div
    data-testid="t13-md-row"
    style={{
      height: ROW_H, marginTop: 2, display: 'flex', alignItems: 'center', background: hexA(mix(accent, '#000000', 0.8), 0.92), borderLeft: `4px solid ${accent}`, boxSizing: 'border-box', color: WHITE, fontSize: 34, lineHeight: 1,
      opacity: on ? 1 : 0, transform: on ? 'translateX(0)' : 'translateX(-30px)',
      transition: `opacity 300ms linear ${i * 45}ms, transform 450ms cubic-bezier(.2,.8,.2,1) ${i * 45}ms`,
    }}
  >
    <span style={{ width: C.rank, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{pad2(rank)}</span>
    <span style={{ width: C.logo, height: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
      <TeamLogo logo={t.teamLogo} flag={t.teamFlag} fallback="/def_logo.png" alt="" style={{ maxWidth: 48, maxHeight: 48, objectFit: 'contain' }} />
    </span>
    <span style={{ flex: 1, minWidth: 0, paddingLeft: 18, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tagOf(t)}</span>
    <span style={{ width: C.wwcd, display: 'flex', justifyContent: 'center', flex: 'none' }}>
      {t.wwcd ? <GoldChicken testId="t13-md-wwcd" /> : null}
    </span>
    <span style={{ width: C.pos, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{num(t.placePoints)}</span>
    <span style={{ width: C.fin, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{num(t.totalKills)}</span>
    <span style={{ width: C.tot, alignSelf: 'stretch', display: 'flex', alignItems: 'center', justifyContent: 'center', background: hexA(second, 0.3), fontVariantNumeric: 'tabular-nums' }}>{num(t.total)}</span>
  </div>
);

const MatchData: React.FC<Props> = ({ tournament, round, match, matchData }) => {
  const accent = tournament?.primaryColor || ACCENT;
  const second = tournament?.secondaryColor || mix(accent, '#FFFFFF', 0.3);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const real = useMemo(() => computeMatchStandings(matchData as any) as any[], [matchData]);
  const rows: any[] = real.length ? real : demo ? (computeMatchStandings(demoData() as any) as any[]) : [];
  const pages = rankingPageCount('Theme13', 'MatchData', rows.length);
  const page = useRankingPager('MatchData', pages, 10_000);
  const pageRows = rows.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
  const cols = [pageRows.slice(0, PER_COL), pageRows.slice(PER_COL)];
  const leader = rows[0];
  const api = apiOn(round) || (demo && !real.length);
  const matchNo = match?.matchNo ?? match?._matchNo;
  const head = useAfter(100, run);
  const bannerOn = useAfter(300, run);
  const rowsOn = useAfter(600, `${run}-${page}`);

  return (
    <div data-testid="t13-md-root" style={{ width: 1920, height: 1080, position: 'relative', overflow: 'visible', fontFamily: FONT, fontWeight: 700, color: WHITE, background: 'transparent' }}>
      {tournament?.torLogo && (
        <img data-testid="t13-md-torlogo" src={cdnImg(tournament.torLogo, 'torLogo')} alt="" style={{ position: 'absolute', right: 40, top: 30, height: 120, maxWidth: 260, objectFit: 'contain', zIndex: 5 }} />
      )}
      {rows.length === 0 ? (
        <NoData text="NO MATCH DATA" pal={noDataPal(accent)} />
      ) : (
        <>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 58, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, opacity: head ? 1 : 0, transform: head ? 'none' : 'translateY(-20px)', transition: 'opacity 400ms linear, transform 600ms cubic-bezier(.2,.8,.2,1)' }}>
            <span style={{ fontSize: 100, lineHeight: 0.9, letterSpacing: '0.01em', textShadow: '0 6px 24px rgba(0,0,0,.45)', whiteSpace: 'nowrap' }}>MATCH STANDINGS</span>
            {matchNo != null && <span style={{ fontSize: 44, lineHeight: 1, letterSpacing: '0.06em', color: hexA(WHITE, 0.72), textShadow: '0 3px 10px rgba(0,0,0,.45)' }}>GAME {matchNo}</span>}
          </div>
          {leader && <Banner key={`b${run}`} team={leader} api={api} on={bannerOn} />}
          {cols.map((list, c) => (list.length ? (
            <div key={c} style={{ position: 'absolute', left: X0 + c * (COL_W + COL_GAP), top: TABLE_TOP, width: COL_W }}>
              <Head accent={accent} second={second} />
              {list.map((t, i) => (
                <Row key={String(t.teamId ?? t._id ?? i)} t={t} rank={page * PER_PAGE + c * PER_COL + i + 1} i={c * PER_COL + i} on={rowsOn} accent={accent} second={second} />
              ))}
            </div>
          ) : null))}
        </>
      )}
      <button type="button" onClick={() => { if (!real.length) setDemo(true); setRun((r) => r + 1); }} style={previewBtn(20, 1100)}>▶ PREVIEW MATCH STANDINGS</button>
    </div>
  );
};

/** NoData wants a palette; only its `gold` is read. */
const noDataPal = (accent: string) => ({ gold: accent } as any);

export default MatchData;
