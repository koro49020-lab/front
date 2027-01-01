// THEME13 · MATCH SUMMARY — white + tournament-primary tiles in the Theme13
// "TOP PLAYERS" card language (white box, top-left corner cut, accent band),
// with Theme9's three-step tile animation.
//
//                        MATCH SUMMARY
//                          MATCH 1
//   ┌╱──────────────────┐ ┌╱──────────────────┐ ┌╱──────────────────┐
//   │ (◎)          128  │ │ (◎)           61  │ │ (◎)          154  │   white body
//   ├ ELIMINATIONS  8.0 ┤ ├ ASSISTS           ┤ ├ KNOCKOUTS         ┤   accent band
//   └───────────────────┘ └───────────────────┘ └───────────────────┘
//   … VEHICLE KILLS · GRENADE KILLS · HEADSHOTS
//
// Totals: computeMatchTotals (API on). Manual event (round API off): kills /
// placement only — ELIMINATIONS, PLACEMENT PTS, TOTAL POINTS, TOP TEAM KILLS,
// TOP FRAGGER KILLS, WWCD TEAM KILLS.
//
// Motion — Theme9's three steps, each tile opening UPWARD, rippling tile by tile:
//   1  an accent slab rises with the stat's medallion popping in its centre
//   2  the white body rises up over the slab (the band stays accent), a light
//      edge riding the rising line
//   3  the medallion settles to the left, the number counts up, the label
//      wipes in and the PER TEAM chip pops
//
// No background of its own (transparent): the DisplayHud DEFAULT BACKGROUND
// shows behind it. PREVIEW sits below the 1080 frame.
import React, { useMemo, useState } from 'react';
import { computeMatchTotals } from '../../shared/hooks/matchTotals';
import { cdnImg } from '../../shared/cdnImage';
import { manualMode, teamKills, WHITE, FONT, FONT_HEAD, mix, hexA, previewBtn } from '../kit';
import { NoData, usePal, useAfter, useCountUp, num } from '../screen';
import { TitleBlock, CUT } from '../cards';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string; tournamentName?: string };
  round?: { apiEnable?: boolean; roundName?: string } | null;
  match?: { matchNo?: number; _matchNo?: number; matchName?: string } | null;
  matchData?: { _id?: string; teams?: any[] } | null;
}

type IconKey = 'trophy' | 'star' | 'elims' | 'assists' | 'knocks' | 'vehicle' | 'grenade' | 'headshot';
interface Tile { label: string; icon: IconKey; value: number; per?: boolean }

/* ── geometry (1920×1080) ── */
const TILE_W = 520;
const TILE_H = 290;
const BAND_H = 74;
const GAP_X = 40;
const GAP_Y = 44;
const GRID_LEFT = (1920 - (3 * TILE_W + 2 * GAP_X)) / 2; // 140
const GRID_TOP = 262;
const MED = 124;
const INK_TEXT = '#1A1530';

/* ── motion (ms) ── */
const T0 = 300;       // first tile starts
const RIPPLE = 130;   // between tiles
const STEP_2 = 520;   // white body rises
const STEP_3 = 1050;  // content
const EASE = 'cubic-bezier(.65,0,.25,1)';
const EASE_OUT = 'cubic-bezier(.16,1,.3,1)';

const clip = `polygon(${CUT}px 0, 100% 0, 100% 100%, 0 100%, 0 ${CUT}px)`;

const DEMO_TOTALS = { totalEliminations: 128, totalAssists: 61, totalKnockouts: 154, totalKillsInVehicle: 6, totalKillsByGrenade: 9, totalHeadshots: 38 };
const DEMO_TEAMS = 16;
const DEMO_MANUAL: Tile[] = [
  { label: 'ELIMINATIONS', icon: 'elims', value: 128, per: true },
  { label: 'PLACEMENT PTS', icon: 'trophy', value: 112, per: true },
  { label: 'TOTAL POINTS', icon: 'star', value: 240, per: true },
  { label: 'TOP TEAM KILLS', icon: 'assists', value: 17 },
  { label: 'TOP FRAGGER KILLS', icon: 'elims', value: 9 },
  { label: 'WWCD TEAM KILLS', icon: 'trophy', value: 12 },
];

/* ── stat icons (24×24, currentColor) ── */
const ICONS: Record<IconKey, React.ReactNode> = {
  trophy: (
    <g fill="currentColor">
      <path d="M6 3 H18 V9 C18 12.3 15.3 15 12 15 C8.7 15 6 12.3 6 9 Z" />
      <path d="M6 5 H2.5 V7.5 C2.5 9.7 4.1 11.4 6.3 11.6 M18 5 H21.5 V7.5 C21.5 9.7 19.9 11.4 17.7 11.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <rect x="10.6" y="15" width="2.8" height="4" />
      <rect x="7" y="19" width="10" height="2.6" />
    </g>
  ),
  star: <path fill="currentColor" d="M12 1.8 L14.9 8.6 L22.2 9.2 L16.6 14 L18.3 21.2 L12 17.4 L5.7 21.2 L7.4 14 L1.8 9.2 L9.1 8.6 Z" />,
  elims: (
    <g fill="none" stroke="currentColor" strokeWidth="2.2">
      <circle cx="12" cy="12" r="7.5" />
      <path d="M12 1.5 V7 M12 17 V22.5 M1.5 12 H7 M17 12 H22.5" />
      <circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none" />
    </g>
  ),
  assists: (
    <g fill="currentColor">
      <circle cx="8" cy="6.5" r="3.2" />
      <path d="M2 21 C2 15.5 4.6 12 8 12 C11.4 12 14 15.5 14 21 Z" />
      <circle cx="16.5" cy="7.5" r="2.7" opacity="0.7" />
      <path d="M12.8 21 C13 16.4 14.6 13 16.5 13 C19.4 13 22 16 22 21 Z" opacity="0.7" />
    </g>
  ),
  knocks: (
    <g fill="currentColor">
      <path d="M12 2 V11 M8 7.5 L12 11.5 L16 7.5" stroke="currentColor" strokeWidth="2.4" fill="none" />
      <circle cx="5" cy="17" r="2.6" />
      <path d="M8 15.4 H21 C22 15.4 22.6 16 22.6 17 C22.6 18 22 18.6 21 18.6 H8 Z" />
      <rect x="1.5" y="20.6" width="21" height="1.8" />
    </g>
  ),
  vehicle: (
    <g fill="currentColor">
      <path d="M5 11 L7.3 6.2 C7.6 5.5 8.3 5 9.1 5 H14.9 C15.7 5 16.4 5.5 16.7 6.2 L19 11 H20.5 C21.3 11 22 11.7 22 12.5 V17 H2 V12.5 C2 11.7 2.7 11 3.5 11 Z" />
      <circle cx="6.5" cy="17.5" r="2.4" />
      <circle cx="17.5" cy="17.5" r="2.4" />
    </g>
  ),
  grenade: (
    <g fill="currentColor">
      <rect x="9" y="4.5" width="6" height="4" />
      <path d="M15 5 L19 3 L20 5 L15.5 7.5 Z" />
      <circle cx="7.5" cy="5" r="2.3" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12 8 C7.2 8 5 11.5 5 15 C5 19 8.2 22 12 22 C15.8 22 19 19 19 15 C19 11.5 16.8 8 12 8 Z" />
    </g>
  ),
  headshot: (
    <g>
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 0.5 V4 M12 20 V23.5 M0.5 12 H4 M20 12 H23.5" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="9.8" r="3.3" fill="currentColor" />
      <path d="M6.6 18.4 C7.4 15.4 9.4 13.8 12 13.8 C14.6 13.8 16.6 15.4 17.4 18.4 Z" fill="currentColor" />
    </g>
  ),
};

const Medallion: React.FC<{ k: IconKey; accent: string }> = ({ k, accent }) => (
  <div
    style={{
      width: MED, height: MED, borderRadius: '50%', flex: 'none',
      background: `radial-gradient(circle at 50% 35%, ${mix(accent, '#FFFFFF', 0.3)} 0%, ${accent} 55%, ${mix(accent, '#000000', 0.35)} 100%)`,
      boxShadow: `0 0 0 5px ${WHITE}, 0 0 0 8px ${hexA(accent, 0.35)}, 0 10px 22px rgba(0,0,0,.35)`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}
  >
    <svg width={MED * 0.5} height={MED * 0.5} viewBox="0 0 24 24" style={{ color: WHITE, display: 'block' }} aria-hidden>{ICONS[k]}</svg>
  </div>
);

/* ── one tile: Theme9's three steps ── */
const StatTile: React.FC<{ tile: Tile; perTeam: number | null; order: number; run: number; accent: string; left: number; top: number }> = ({ tile, perTeam, order, run, accent, left, top }) => {
  const base = T0 + order * RIPPLE;
  const s1 = useAfter(base, run);
  const s2 = useAfter(base + STEP_2, run);
  const s3 = useAfter(base + STEP_3, run);
  const v = useCountUp(tile.value, s3, 900);
  const bodyH = TILE_H - BAND_H;

  return (
    <div data-testid="t13-ms-tile" data-step={s3 ? 3 : s2 ? 2 : s1 ? 1 : 0} style={{ position: 'absolute', left, top, width: TILE_W, height: TILE_H, filter: 'drop-shadow(0 14px 26px rgba(0,0,0,.4))' }}>
      {/* step 1: the accent slab rises (the whole tile shape) */}
      <div
        style={{
          position: 'absolute', inset: 0, clipPath: s1 ? clip : `polygon(0 100%, 100% 100%, 100% 100%, 0 100%)`,
          transition: `clip-path 520ms ${EASE}`,
          background: `linear-gradient(160deg, ${mix(accent, '#FFFFFF', 0.25)} 0%, ${accent} 50%, ${mix(accent, '#000000', 0.35)} 100%)`,
          overflow: 'hidden',
        }}
      >
        {/* step 2: the white body rises over the slab, a light edge riding it */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: bodyH, background: WHITE, clipPath: s2 ? 'inset(0 0 0 0)' : 'inset(100% 0 0 0)', transition: `clip-path 520ms ${EASE}` }} />
        <div
          style={{
            position: 'absolute', left: 0, right: 0, height: 4, top: s2 ? -4 : bodyH,
            background: `linear-gradient(90deg, ${hexA(WHITE, 0)}, ${WHITE}, ${hexA(WHITE, 0)})`, boxShadow: `0 0 16px ${WHITE}`,
            opacity: s2 && !s3 ? 1 : 0, transition: `top 520ms ${EASE}, opacity 300ms linear`,
          }}
        />
        {/* band: label + per team */}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: BAND_H, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 22px', fontFamily: FONT_HEAD, fontWeight: 800, lineHeight: 1, color: WHITE }}>
          <span style={{ fontSize: 34, letterSpacing: '0.03em', whiteSpace: 'nowrap', clipPath: s3 ? 'inset(0 0 0 0)' : 'inset(0 100% 0 0)', transition: `clip-path 480ms ${EASE_OUT}` }}>{tile.label}</span>
          {perTeam != null && (
            <span
              data-testid="t13-ms-per"
              style={{
                fontSize: 20, padding: '6px 10px', background: WHITE, color: mix(accent, '#000000', 0.2), whiteSpace: 'nowrap',
                transform: s3 ? 'scale(1)' : 'scale(0)', transition: `transform 380ms ${EASE_OUT} 300ms`,
              }}
            >
              {perTeam.toFixed(1)} PER TEAM
            </span>
          )}
        </div>
      </div>

      {/* medallion: pops in the centre (1), settles left (3) */}
      <div
        style={{
          position: 'absolute', top: (bodyH - MED) / 2, left: s3 ? 34 : (TILE_W - MED) / 2, zIndex: 3,
          transform: s1 ? 'scale(1)' : 'scale(0)', opacity: s1 ? 1 : 0,
          transition: `left 600ms ${EASE_OUT}, transform 420ms cubic-bezier(.34,1.56,.64,1) 200ms, opacity 200ms linear 200ms`,
        }}
      >
        <Medallion k={tile.icon} accent={accent} />
      </div>

      {/* the number counts up */}
      <div
        style={{
          position: 'absolute', right: 30, top: 0, height: bodyH, display: 'flex', alignItems: 'center', zIndex: 3,
          fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 132, lineHeight: 1, color: INK_TEXT, fontVariantNumeric: 'tabular-nums',
          opacity: s3 ? 1 : 0, transform: s3 ? 'none' : 'translateX(30px)', transition: `opacity 300ms linear, transform 500ms ${EASE_OUT}`,
        }}
      >
        {Math.round(v)}
      </div>
    </div>
  );
};

const MatchSummary: React.FC<Props> = ({ tournament, round, match, matchData }) => {
  const pal = usePal(tournament);
  const manual = manualMode(round);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);
  const realStats = useMemo(() => computeMatchTotals(matchData as any), [matchData]);
  const hasReal = !!(matchData && realStats);
  const usingDemo = !hasReal && demo;
  const teamCount = usingDemo ? DEMO_TEAMS : matchData?.teams?.length || 0;

  const tiles = useMemo<Tile[]>(() => {
    if (!hasReal && !usingDemo) return [];
    if (manual) {
      if (usingDemo) return DEMO_MANUAL;
      const teams: any[] = matchData?.teams || [];
      const elims = teams.reduce((s, t) => s + teamKills(t), 0);
      const place = teams.reduce((s, t) => s + num(t.placePoints), 0);
      const topTeam = Math.max(0, ...teams.map((t) => teamKills(t)));
      const topFragger = Math.max(0, ...teams.flatMap((t) => (t.players || []).map((p: any) => num(p.killNum))));
      const winner = teams.reduce<any>((b, t) => (!b || num(t.placePoints) > num(b.placePoints) ? t : b), null);
      return [
        { label: 'ELIMINATIONS', icon: 'elims', value: elims, per: true },
        { label: 'PLACEMENT PTS', icon: 'trophy', value: place, per: true },
        { label: 'TOTAL POINTS', icon: 'star', value: elims + place, per: true },
        { label: 'TOP TEAM KILLS', icon: 'assists', value: topTeam },
        { label: 'TOP FRAGGER KILLS', icon: 'elims', value: topFragger },
        { label: 'WWCD TEAM KILLS', icon: 'trophy', value: winner ? teamKills(winner) : 0 },
      ];
    }
    const s: any = hasReal ? realStats : DEMO_TOTALS;
    return [
      { label: 'ELIMINATIONS', icon: 'elims', value: num(s.totalEliminations), per: true },
      { label: 'ASSISTS', icon: 'assists', value: num(s.totalAssists), per: true },
      { label: 'KNOCKOUTS', icon: 'knocks', value: num(s.totalKnockouts), per: true },
      { label: 'VEHICLE KILLS', icon: 'vehicle', value: num(s.totalKillsInVehicle) },
      { label: 'GRENADE KILLS', icon: 'grenade', value: num(s.totalKillsByGrenade) },
      { label: 'HEADSHOTS', icon: 'headshot', value: num(s.totalHeadshots) },
    ];
  }, [hasReal, usingDemo, manual, matchData, realStats]);

  const playKey = `${run}-${hasReal ? 'live' : 'demo'}`;
  const head = useAfter(100, playKey);
  const matchNo = match?.matchNo ?? match?._matchNo;
  const sub = matchNo != null ? `MATCH ${matchNo}` : String(match?.matchName || round?.roundName || '').toUpperCase();

  return (
    <div data-testid="t13-ms-root" style={{ width: 1920, height: 1080, position: 'relative', overflow: 'visible', fontFamily: FONT, color: WHITE, background: 'transparent' }}>
      {tournament?.torLogo && (
        <img src={cdnImg(tournament.torLogo, 'torLogo')} alt="" style={{ position: 'absolute', right: 48, top: 34, height: 70, maxWidth: 240, objectFit: 'contain', zIndex: 5 }} />
      )}
      {!tiles.length ? (
        <NoData text="WAITING FOR MATCH DATA" pal={pal} />
      ) : (
        <>
          <TitleBlock title="MATCH SUMMARY" sub={sub} on={head} playKey={playKey} top={78} />
          {tiles.map((t, i) => (
            <StatTile
              key={`${playKey}-${t.label}`}
              tile={t}
              perTeam={t.per && teamCount > 0 ? t.value / teamCount : null}
              order={i}
              run={run}
              accent={pal.gold}
              left={GRID_LEFT + (i % 3) * (TILE_W + GAP_X)}
              top={GRID_TOP + Math.floor(i / 3) * (TILE_H + GAP_Y)}
            />
          ))}
        </>
      )}
      <button type="button" onClick={() => { setDemo(true); setRun((r) => r + 1); }} style={previewBtn(20, 1100)}>▶ PREVIEW MATCH SUMMARY</button>
    </div>
  );
};

export default MatchSummary;
