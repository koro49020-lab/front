// THEME10 TOP 20 FRAGGERS (overall) — the round's top 20 by the shared
// Fragger Score over every match (buildFraggerPool + computeFraggerScores,
// official tie-break), the same data as the Top 5 fraggers (fraggers.tsx).
// One 1920×1080 page, two columns of ten plain rectangle rows, drawn at once
// on load (no preview button, no staged open):
//
//                       TOP 20 FRAGGERS  [ROUND DAY n]
//   ┌ #  PLAYER ──────────── ELIMS  AVG DMG  KNOCKS ┐ ┌ #  PLAYER ─────── … ┐
//   │ 1 │photo│ [logo] NAME        12     540     8 │ │11 │photo│ …          │
//   │   │     │        TEAM                         │ │   │     │            │
//   … rows 2–10                                        … rows 12–20
// #1–#3 rank blocks are the theme colour, the rest the dark shade.
// With no match data yet the page shows demo players so the layout is visible.
// NOTE: PublicThemeRenderer owns the single socket; matchDatas is a prop.
import React, { useMemo } from 'react';
import { buildFraggerPool, computeFraggerScores, compareFraggerScore } from '../../shared/hooks/fraggerScore';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { usePalette, type Palette } from '../shell';
import {
  Title, Photo, Stage, demoTeams, num, thousands,
  FONT, MIN_TEXT, Squeeze, fit, TEXT_SHADOW, DEF_LOGO, type RoundLike, type MatchLike,
} from '../kit';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string };
  round?: RoundLike | null;
  match?: MatchLike | null;
  matchDatas?: any[];
  matches?: unknown[];
}

const COUNT = 20;
const PER_COL = 10;
const SIDE = 50;
const COL_GAP = 40;
const COL_W = (1920 - SIDE * 2 - COL_GAP) / 2; // 890
const HEAD_TOP = 196;
const HEAD_H = 34;
const ROWS_TOP = HEAD_TOP + HEAD_H + 6;
const ROW_H = 74;
const ROW_GAP = 6;
const RANK_W = 72;
const PHOTO_W = 104;
const STAT_W = 112;
const STATS = ['ELIMS', 'AVG DMG', 'KNOCKS'];

const Header = ({ pal }: { pal: Palette }) => (
  <div
    style={{
      height: HEAD_H, display: 'flex', alignItems: 'center', fontFamily: FONT, fontSize: MIN_TEXT + 2, lineHeight: 1,
      color: '#fff', letterSpacing: '0.06em', background: pal.block, textShadow: TEXT_SHADOW,
    }}
  >
    <span style={{ width: RANK_W, textAlign: 'center' }}>#</span>
    <span style={{ flex: 1, paddingLeft: 16 }}>PLAYER</span>
    {STATS.map((l) => <span key={l} style={{ width: STAT_W, textAlign: 'center' }}>{l}</span>)}
  </div>
);

const Row = ({ p, rank, pal }: { p: any; rank: number; pal: Palette }) => {
  const top3 = rank <= 3;
  const name = String(p.playerName ?? '').toUpperCase();
  const team = String(p.teamName || p.teamTag || '').toUpperCase();
  const values = [String(num(p.totalKills)), thousands(p.avgDamage), String(num(p.totalKnockouts))];
  return (
    <div
      style={{
        height: ROW_H, display: 'flex', alignItems: 'stretch', fontFamily: FONT, overflow: 'hidden',
        background: top3 ? `linear-gradient(90deg, rgba(8,9,16,.94) 0%, ${pal.dark} 100%)` : 'rgba(8,9,16,.9)',
        borderLeft: `4px solid ${top3 ? pal.accent : pal.blockEdge}`,
      }}
    >
      {/* rank */}
      <div
        style={{
          width: RANK_W, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: top3 ? pal.block : pal.dark, color: '#fff', fontSize: 48, lineHeight: 1, textShadow: TEXT_SHADOW,
        }}
      >
        {rank}
      </div>
      {/* photo */}
      <Photo url={p.picUrl} fade={false} style={{ width: PHOTO_W, flex: 'none', height: ROW_H, background: 'rgba(255,255,255,.06)' }} />
      {/* logo + name + team */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '0 12px' }}>
        <TeamLogo logo={p.teamLogo} flag={p.teamFlag} fallback={DEF_LOGO} alt="" style={{ width: 52, height: 52, objectFit: 'contain', flex: 'none' }} />
        <div style={{ flex: 1, minWidth: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Squeeze style={{ fontSize: fit(name, 36, 16), color: '#fff', lineHeight: 1, textShadow: TEXT_SHADOW }}>{name}</Squeeze>
          <Squeeze style={{ fontSize: MIN_TEXT, color: pal.onBlack, lineHeight: 1, letterSpacing: '0.04em' }}>{team}</Squeeze>
        </div>
      </div>
      {/* stats */}
      {values.map((v, i) => (
        <div
          key={STATS[i]}
          style={{
            width: STAT_W, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 40, lineHeight: 1, color: '#fff', fontVariantNumeric: 'tabular-nums', textShadow: TEXT_SHADOW,
            borderLeft: '1px solid rgba(255,255,255,.12)', background: i === 0 ? 'rgba(255,255,255,.06)' : 'transparent',
          }}
        >
          {v}
        </div>
      ))}
    </div>
  );
};

const OverallFrags: React.FC<Props> = ({ tournament, round, matchDatas }) => {
  const pal = usePalette(tournament?.primaryColor, tournament?.secondaryColor);

  const real = useMemo(() => {
    const md = (matchDatas || []).filter((m) => m?.teams?.length);
    if (!md.length) return [];
    return computeFraggerScores(buildFraggerPool(md as any)).sort(compareFraggerScore).slice(0, COUNT)
      .map((p: any) => ({ ...(p.latestPlayerRaw || {}), ...p }));
  }, [matchDatas]);
  const demoList = useMemo(
    () => computeFraggerScores(buildFraggerPool([{ teams: demoTeams(8) }] as any)).sort(compareFraggerScore).slice(0, COUNT),
    []
  );
  const list: any[] = real.length ? real : demoList;
  const cols = [list.slice(0, PER_COL), list.slice(PER_COL, PER_COL * 2)];

  return (
    <Stage pal={pal}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 24, display: 'flex', justifyContent: 'center' }}>
        <Title white="TOP 20" colour="FRAGGERS" pal={pal} round={round} match={null} on size={96} />
      </div>
      {cols.map((col, c) => (
        <div key={c} style={{ position: 'absolute', left: SIDE + c * (COL_W + COL_GAP), width: COL_W, top: HEAD_TOP }}>
          <Header pal={pal} />
          <div style={{ marginTop: ROWS_TOP - HEAD_TOP - HEAD_H, display: 'flex', flexDirection: 'column', gap: ROW_GAP }}>
            {col.map((p, i) => <Row key={p.key} p={p} rank={c * PER_COL + i + 1} pal={pal} />)}
          </div>
        </div>
      ))}
    </Stage>
  );
};

export default OverallFrags;
