// THEME10 TOP 20 FRAGGERS (overall) — the round's top 20 by the shared
// Fragger Score over every match (buildFraggerPool + computeFraggerScores,
// official tie-break), the same data as the Top 5 fraggers (fraggers.tsx).
// Two layouts, switched with the controller below the 1080 frame
// (fragsLayout.ts — browser-local, no server traffic):
//
// LIST — two columns of ten plain rectangle rows, drawn at once on load:
//                       TOP 20 FRAGGERS  [ROUND DAY n]
//   ┌ #  PLAYER ──────────── ELIMS  AVG DMG  KNOCKS ┐ ┌ #  PLAYER ─────── … ┐
//   │ 1 │photo│ [logo] NAME        12     540     8 │ │11 │photo│ …          │
//   … rows 2–10                                        … rows 12–20
//
// CARDS — #1–#5 as the Top 5 fraggers cards (same FraggerCard, scaled to
// fit), #6–#20 as a compact list of three columns of five under them:
//                       TOP 20 FRAGGERS  [ROUND DAY n]
//   ┌──#1──┐ ┌#2┐ ┌#3┐ ┌#4┐ ┌#5┐
//   └──────┘ └──┘ └──┘ └──┘ └──┘
//   [ 6 … 10 ]  [ 11 … 15 ]  [ 16 … 20 ]
//
// TOP 5 — only the five cards, full size, the same page as the Top 5
// fraggers view (no list).
//
// #1–#3 rank blocks are the theme colour, the rest the dark shade.
// With no match data yet the page shows demo players so the layout is visible.
// NOTE: PublicThemeRenderer owns the single socket; matchDatas is a prop.
import React, { useMemo } from 'react';
import { buildFraggerPool, computeFraggerScores, compareFraggerScore } from '../../shared/hooks/fraggerScore';
import { useLocalWeaponDetails } from '../../shared/hooks/useLocalWeaponDetails';
import { mostUsedWeapon } from '../../shared/weapons';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { usePalette, type Palette } from '../shell';
import {
  Title, Photo, Stage, demoTeams, num, thousands,
  FONT, MIN_TEXT, Squeeze, fit, TEXT_SHADOW, DEF_LOGO, type RoundLike, type MatchLike,
} from '../kit';
import { FraggerCard, HERO, CARD, GAP as CARD_GAP } from '../fraggers';
import { useFragsLayout, setFragsLayout, type FragsLayout } from '../fragsLayout';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string };
  round?: RoundLike | null;
  match?: MatchLike | null;
  matchDatas?: any[];
  matches?: unknown[];
}

const COUNT = 20;
const SIDE = 50;
const STATS = ['ELIMS', 'AVG DMG', 'KNOCKS'];

interface Dims {
  headH: number; rowH: number; rowGap: number; rankW: number; photoW: number; statW: number;
  rankFont: number; nameFont: number; statFont: number; logo: number;
}

/* LIST: two columns of ten */
const LIST_PER_COL = 10;
const LIST_COL_GAP = 40;
const LIST_COL_W = (1920 - SIDE * 2 - LIST_COL_GAP) / 2; // 890
const LIST_TOP = 196;
const LIST: Dims = { headH: 34, rowH: 74, rowGap: 6, rankW: 72, photoW: 104, statW: 112, rankFont: 48, nameFont: 36, statFont: 40, logo: 52 };

/* CARDS: top 5 cards, then three columns of five */
const CARDS_N = 5;
const ROW_W = HERO.w + CARD.w * 4 + CARD_GAP * 4; // 1878 — the Top 5 row at full size
const CARDS_SCALE = 0.7; // → 1315 × 483
const CARDS_TOP = 160;
const TOP5_TOP = 1080 - 40 - HERO.h; // 350 — cards stand 40 px off the bottom, like fraggers.tsx
const REST_PER_COL = 5;
const REST_COL_GAP = 30;
const REST_COL_W = (1920 - SIDE * 2 - REST_COL_GAP * 2) / 3; // ≈ 587
const REST_TOP = CARDS_TOP + HERO.h * CARDS_SCALE + 20; // 663
const REST: Dims = { headH: 30, rowH: 64, rowGap: 6, rankW: 56, photoW: 76, statW: 84, rankFont: 40, nameFont: 30, statFont: 34, logo: 40 };

const Header = ({ pal, d }: { pal: Palette; d: Dims }) => (
  <div
    style={{
      height: d.headH, display: 'flex', alignItems: 'center', fontFamily: FONT, fontSize: MIN_TEXT + 2, lineHeight: 1,
      color: '#fff', letterSpacing: '0.06em', background: pal.block, textShadow: TEXT_SHADOW,
    }}
  >
    <span style={{ width: d.rankW, textAlign: 'center' }}>#</span>
    <span style={{ flex: 1, paddingLeft: 16 }}>PLAYER</span>
    {STATS.map((l) => <span key={l} style={{ width: d.statW, textAlign: 'center', whiteSpace: 'nowrap' }}>{l}</span>)}
  </div>
);

const Row = ({ p, rank, pal, d }: { p: any; rank: number; pal: Palette; d: Dims }) => {
  const top3 = rank <= 3;
  const name = String(p.playerName ?? '').toUpperCase();
  const team = String(p.teamName || p.teamTag || '').toUpperCase();
  const values = [String(num(p.totalKills)), thousands(p.avgDamage), String(num(p.totalKnockouts))];
  return (
    <div
      style={{
        height: d.rowH, display: 'flex', alignItems: 'stretch', fontFamily: FONT, overflow: 'hidden',
        background: top3 ? `linear-gradient(90deg, rgba(8,9,16,.94) 0%, ${pal.dark} 100%)` : 'rgba(8,9,16,.9)',
        borderLeft: `4px solid ${top3 ? pal.accent : pal.blockEdge}`,
      }}
    >
      {/* rank */}
      <div
        style={{
          width: d.rankW, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: top3 ? pal.block : pal.dark, color: '#fff', fontSize: d.rankFont, lineHeight: 1, textShadow: TEXT_SHADOW,
        }}
      >
        {rank}
      </div>
      {/* photo */}
      <Photo url={p.picUrl} fade={false} style={{ width: d.photoW, flex: 'none', height: d.rowH, background: 'rgba(255,255,255,.06)' }} />
      {/* logo + name + team */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, padding: '0 10px' }}>
        <TeamLogo logo={p.teamLogo} flag={p.teamFlag} fallback={DEF_LOGO} alt="" style={{ width: d.logo, height: d.logo, objectFit: 'contain', flex: 'none' }} />
        <div style={{ flex: 1, minWidth: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Squeeze style={{ fontSize: fit(name, d.nameFont, 16), color: '#fff', lineHeight: 1, textShadow: TEXT_SHADOW }}>{name}</Squeeze>
          <Squeeze style={{ fontSize: MIN_TEXT, color: pal.onBlack, lineHeight: 1, letterSpacing: '0.04em' }}>{team}</Squeeze>
        </div>
      </div>
      {/* stats */}
      {values.map((v, i) => (
        <div
          key={STATS[i]}
          style={{
            width: d.statW, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: d.statFont, lineHeight: 1, color: '#fff', fontVariantNumeric: 'tabular-nums', textShadow: TEXT_SHADOW,
            borderLeft: '1px solid rgba(255,255,255,.12)', background: i === 0 ? 'rgba(255,255,255,.06)' : 'transparent',
          }}
        >
          {v}
        </div>
      ))}
    </div>
  );
};

const Column = ({ rows, first, left, width, top, pal, d }: {
  rows: any[]; first: number; left: number; width: number; top: number; pal: Palette; d: Dims;
}) => (
  <div style={{ position: 'absolute', left, width, top }}>
    <Header pal={pal} d={d} />
    <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: d.rowGap }}>
      {rows.map((p, i) => <Row key={p.key} p={p} rank={first + i} pal={pal} d={d} />)}
    </div>
  </div>
);

/** LIST / TOP 5 CARDS switch — below the 1080 frame, outside what OBS shows. */
const LayoutControls = ({ layout, pal }: { layout: FragsLayout; pal: Palette }) => {
  const btn = (value: FragsLayout, label: string) => {
    const on = layout === value;
    return (
      <button
        type="button"
        onClick={() => setFragsLayout(value)}
        style={{
          padding: '8px 16px', background: on ? pal.block : '#0B0B0E', color: '#fff', border: `2px solid ${pal.block}`,
          fontFamily: FONT, fontWeight: 700, fontSize: 18, letterSpacing: '0.1em', cursor: 'pointer', whiteSpace: 'nowrap',
        }}
      >
        {label}
      </button>
    );
  };
  return (
    <div
      data-testid="t10-frags-layout"
      style={{
        position: 'absolute', left: 0, top: 1092, display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px',
        background: 'rgba(11,11,14,.92)', pointerEvents: 'auto', whiteSpace: 'nowrap',
      }}
    >
      <span style={{ font: '600 12px system-ui, sans-serif', color: 'rgba(255,255,255,0.6)', padding: '0 8px' }}>TOP 20 LAYOUT</span>
      {btn('list', 'LIST')}
      {btn('cards', 'TOP 5 CARDS + LIST')}
      {btn('top5', 'TOP 5 CARDS ONLY')}
    </div>
  );
};

const OverallFrags: React.FC<Props> = ({ tournament, round, matchDatas }) => {
  const pal = usePalette(tournament?.primaryColor, tournament?.secondaryColor);
  const layout = useFragsLayout();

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
  const top5 = layout === 'top5';
  const cards = layout === 'cards' || top5;
  const scale = top5 ? 1 : CARDS_SCALE;
  // most used weapon on the cards: local relay feed only (current game), and only polled in CARDS
  const details = useLocalWeaponDetails(cards && real.length > 0);
  const DEMO_WEAPONS = ['AUG', 'M416', 'BERYL M762', 'UMP45', 'AKM'];
  const run = `${layout}-${list.slice(0, CARDS_N).map((p) => p.key).join(',')}`;

  return (
    <Stage pal={pal} controls={<LayoutControls layout={layout} pal={pal} />}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: top5 ? 50 : cards ? 14 : 24, display: 'flex', justifyContent: 'center' }}>
        <Title white={top5 ? 'TOP 5' : 'TOP 20'} colour="FRAGGERS" pal={pal} round={round} match={null} on size={top5 ? 120 : cards ? 80 : 96} />
      </div>

      {!cards && [list.slice(0, LIST_PER_COL), list.slice(LIST_PER_COL, LIST_PER_COL * 2)].map((col, c) => (
        <Column key={c} rows={col} first={c * LIST_PER_COL + 1} left={SIDE + c * (LIST_COL_W + LIST_COL_GAP)} width={LIST_COL_W} top={LIST_TOP} pal={pal} d={LIST} />
      ))}

      {cards && (
        <>
          <div
            style={{
              position: 'absolute', left: (1920 - ROW_W) / 2, top: top5 ? TOP5_TOP : CARDS_TOP, width: ROW_W, height: HERO.h,
              transform: scale === 1 ? undefined : `scale(${scale})`, transformOrigin: 'top center',
              display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: CARD_GAP,
            }}
          >
            {list.slice(0, CARDS_N).map((p, i) => (
              <FraggerCard
                key={`${run}-${p.key}`}
                p={p}
                rank={i + 1}
                order={Math.min(CARDS_N, list.length) - 1 - i}
                run={run}
                pal={pal}
                overall
                weapon={real.length ? mostUsedWeapon(details, p.uId) : DEMO_WEAPONS[i]}
              />
            ))}
          </div>
          {!top5 && [0, 1, 2].map((c) => {
            const from = CARDS_N + c * REST_PER_COL;
            const rows = list.slice(from, from + REST_PER_COL);
            if (!rows.length) return null;
            return (
              <Column key={c} rows={rows} first={from + 1} left={SIDE + c * (REST_COL_W + REST_COL_GAP)} width={REST_COL_W} top={REST_TOP} pal={pal} d={REST} />
            );
          })}
        </>
      )}
    </Stage>
  );
};

export default OverallFrags;
