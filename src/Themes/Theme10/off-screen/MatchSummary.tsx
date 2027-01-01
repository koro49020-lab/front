// THEME10 MATCH SUMMARY — Theme8's match totals (computeMatchTotals: elims,
// assists, knocks, vehicle, grenade, headshots) in the Theme10 Match Fraggers
// box style (fraggers.tsx: slanted Slab, dark gradient + stripes, name-bar
// gradient, white bottom band), plus a big card for the player with the
// LONGEST ELIMINATION of the match (max maxKillDistance, stored in cm).
//
//                    MATCH SUMMARY  [ROUND DAY n][MATCH n]
//   ┌─LONGEST ELIM─┐ ┌ELIMS─┐ ┌ASSIST┐ ┌KNOCKS┐
//   │ 212.4M photo │ │  128 │ │   61 │ │  154 │
//   │ [logo] NAME  │ └──────┘ └──────┘ └──────┘
//   │ 4  760  2    │ ┌VEHIC─┐ ┌GRENAD┐ ┌HEADSH┐
//   │ LONGEST ELIM │ │    9 │ │   14 │ │   37 │
//   └──────────────┘ └──────┘ └──────┘ └──────┘
// The longest-elimination card is left out when nobody has a distance yet.
// NOTE: PublicThemeRenderer owns the single socket; matchData is a prop.
import React, { useMemo, useState } from 'react';
import { computeMatchTotals } from '../../shared/hooks/matchTotals';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { usePalette, type Palette } from '../shell';
import {
  Title, Photo, Stage, Slab, useAfter, useSteps, useCountUp, demoTeams, num, thousands,
  FONT, MIN_TEXT, Squeeze, fit, TEXT_SHADOW, DEF_LOGO, type RoundLike, type MatchLike,
} from '../kit';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string };
  round?: RoundLike | null;
  match?: MatchLike | null;
  matchData?: { teams?: any[] } | null;
  matches?: unknown[];
}

type IconKey = 'elims' | 'assists' | 'knocks' | 'vehicle' | 'grenade' | 'headshot';

/* geometry — same card sizes as Match Fraggers (HERO 470×690, CARD 330 wide) */
const TOP = 300;
const HERO = { w: 470, h: 690 };
const GAP = 22;
const TILE = { w: 330, h: (HERO.h - GAP) / 2 };

/* ── stat icons (24×24, currentColor) — as in Theme8 ── */
const ICONS: Record<IconKey, React.ReactNode> = {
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
      <path d="M7.4 10.6 L8.9 7 H15.1 L16.6 10.6 Z" fill="#000" fillOpacity={0.35} />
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
const StatIcon = ({ k, size, color }: { k: IconKey; size: number; color: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ color, display: 'block', flex: 'none' }} aria-hidden>
    {ICONS[k]}
  </svg>
);

const Count = ({ value, on, ms = 900, format = (v: number) => String(Math.round(v)) }: { value: number; on: boolean; ms?: number; format?: (v: number) => string }) => {
  const v = useCountUp(value, on, ms);
  return <>{format(v)}</>;
};

const STRIPES = 'repeating-linear-gradient(135deg, rgba(255,255,255,.05) 0 20px, rgba(255,255,255,0) 20px 60px)';
const cardBg = (top: string) => `linear-gradient(180deg, ${top} 0%, rgba(8,9,16,.95) 72%)`;
const nameBar = (pal: Palette) => `linear-gradient(90deg, ${pal.block}, ${pal.blockEdge} 70%, rgba(0,0,0,.4))`;
/** "212.4" from cm */
const metres = (cm: number) => (cm / 100).toFixed(1);

/* ── one stat box, in the Match Fraggers card style ── */
const StatTile = ({ label, icon, value, order, run, pal }: {
  label: string; icon: IconKey; value: number; order: number; run: unknown; pal: Palette;
}) => {
  const s = useSteps(300 + order * 160, run);
  const on = useAfter(300 + order * 160 + 900, run);
  const barH = 56;
  return (
    <div style={{ position: 'relative', width: TILE.w, height: TILE.h, flex: 'none' }}>
      <Slab w={TILE.w} h={TILE.h} s={s} offset={0} bg={cardBg(pal.dark)} style={{ left: 0, top: 0 }}>
        <div style={{ position: 'absolute', inset: 0, background: STRIPES }} />
        <div style={{ position: 'absolute', left: 18, top: 18 }}>
          <StatIcon k={icon} size={58} color={pal.onBlack} />
        </div>
        <div style={{ position: 'absolute', right: 22, top: 0, bottom: barH, display: 'flex', alignItems: 'center', fontFamily: FONT, fontSize: 150, lineHeight: 0.8, color: '#fff', fontVariantNumeric: 'tabular-nums', textShadow: '0 4px 14px rgba(0,0,0,.45)' }}>
          <Count value={value} on={on} />
        </div>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: barH, display: 'flex', alignItems: 'center', padding: '0 16px', background: nameBar(pal) }}>
          <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
            <Squeeze style={{ fontFamily: FONT, fontSize: 36, color: '#fff', lineHeight: 1, letterSpacing: '0.04em', textShadow: TEXT_SHADOW }}>{label}</Squeeze>
          </div>
        </div>
      </Slab>
    </div>
  );
};

/* ── the longest-elimination player, as the Match Fraggers #1 card ── */
const LongestCard = ({ p, run, pal }: { p: any; run: unknown; pal: Palette }) => {
  const { w, h } = HERO;
  const s = useSteps(300, run);
  const numsOn = useAfter(1200, run);
  const name = String(p.playerName ?? '').toUpperCase();
  const stats: { label: string; value: number; format?: (v: number) => string }[] = [
    { label: 'ELIMS', value: num(p.killNum) },
    { label: 'DAMAGE', value: num(p.damage), format: (v) => thousands(v) },
    { label: 'KNOCKS', value: num(p.knockouts) },
  ];
  const statsH = 120;
  const nameH = 64;
  const bandH = 50;
  return (
    <div style={{ position: 'relative', width: w, height: h, flex: 'none' }}>
      <Slab w={w} h={h} s={s} offset={0} bg={cardBg(pal.block)} style={{ left: 0, top: 0 }}>
        <div style={{ position: 'absolute', inset: 0, background: STRIPES }} />
        {/* distance, where the fraggers card has its #rank */}
        <span style={{ position: 'absolute', left: 16, top: 10, fontFamily: FONT, fontSize: 110, lineHeight: 1, color: '#fff', fontStyle: 'italic', textShadow: '0 4px 14px rgba(0,0,0,.45)', zIndex: 2, fontVariantNumeric: 'tabular-nums' }}>
          <Count value={num(p.maxKillDistance)} on={numsOn} format={(v) => metres(v)} />
          <span style={{ fontSize: 56 }}>M</span>
        </span>
        <TeamLogo logo={p.teamLogo} flag={p.teamFlag} fallback={DEF_LOGO} alt="" style={{ position: 'absolute', right: 14, top: 14, width: 84, height: 84, objectFit: 'contain', zIndex: 2 }} />
        <Photo url={p.picUrl} on={s[2]} delay={120} dim={0.9} style={{ position: 'absolute', left: 0, right: 0, top: 40, bottom: statsH + nameH + bandH }} />
        {/* name bar */}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: statsH + bandH, height: nameH, display: 'flex', alignItems: 'center', padding: '0 16px', background: nameBar(pal) }}>
          <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
            <Squeeze style={{ fontFamily: FONT, fontSize: fit(name, 46, 14), color: '#fff', lineHeight: 1, textShadow: TEXT_SHADOW }}>{name}</Squeeze>
          </div>
        </div>
        {/* stats */}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: bandH, height: statsH, display: 'flex', alignItems: 'center', background: 'rgba(6,7,12,.92)' }}>
          {stats.map((st, i) => (
            <React.Fragment key={st.label}>
              {i > 0 && <div style={{ width: 2, alignSelf: 'stretch', margin: '16px 0', background: 'rgba(255,255,255,.2)', transform: 'skewX(-12deg)' }} />}
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, fontFamily: FONT }}>
                <span style={{ fontSize: 70, lineHeight: 0.9, color: '#fff', fontVariantNumeric: 'tabular-nums', textShadow: TEXT_SHADOW }}>
                  <Count value={st.value} on={numsOn} format={st.format} />
                </span>
                <span style={{ fontSize: 24, lineHeight: 1, color: pal.onBlack, letterSpacing: '0.05em' }}>{st.label}</span>
              </div>
            </React.Fragment>
          ))}
        </div>
        {/* white band, like MOST USED WEAPON */}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: bandH, display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px', background: '#fff', fontFamily: FONT, lineHeight: 1 }}>
          <span style={{ fontSize: MIN_TEXT + 4, color: '#333', letterSpacing: '0.04em', borderBottom: `3px solid ${pal.block}`, paddingBottom: 2 }}>LONGEST ELIMINATION</span>
          <span style={{ marginLeft: 'auto', fontSize: 40, color: '#111' }}>{metres(num(p.maxKillDistance))} M</span>
        </div>
      </Slab>
    </div>
  );
};

/** The player with the longest elimination of the match (null when nobody has one). */
export function longestElimPlayer(matchData?: { teams?: any[] } | null): any | null {
  let best: any = null;
  for (const team of matchData?.teams || []) {
    for (const p of team.players || []) {
      const d = num(p.maxKillDistance);
      if (d > 0 && (!best || d > num(best.maxKillDistance))) {
        best = { ...p, teamLogo: team.teamLogo, teamFlag: team.teamFlag, teamTag: team.teamTag, teamName: team.teamName };
      }
    }
  }
  return best;
}

const MatchSummary: React.FC<Props> = ({ tournament, round, match, matchData, matches }) => {
  const pal = usePalette(tournament?.primaryColor, tournament?.secondaryColor);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const hasReal = !!matchData?.teams?.length;
  const demoData = useMemo(() => {
    const teams = demoTeams(8);
    teams[1].players[0].maxKillDistance = 21240; // 212.4 m
    teams[3].players[2].maxKillDistance = 15480;
    return { teams };
  }, []);
  const data = hasReal ? matchData : demo ? demoData : null;
  const totals = useMemo(() => computeMatchTotals(data as any), [data]);
  const longest = useMemo(() => longestElimPlayer(data), [data]);

  const tiles: { label: string; icon: IconKey; value: number }[] = totals
    ? [
        { label: 'ELIMINATIONS', icon: 'elims', value: num(totals.totalEliminations) },
        { label: 'ASSISTS', icon: 'assists', value: num(totals.totalAssists) },
        { label: 'KNOCKOUTS', icon: 'knocks', value: num(totals.totalKnockouts) },
        { label: 'VEHICLE KILLS', icon: 'vehicle', value: num(totals.totalKillsInVehicle) },
        { label: 'GRENADE KILLS', icon: 'grenade', value: num(totals.totalKillsByGrenade) },
        { label: 'HEADSHOTS', icon: 'headshot', value: num(totals.totalHeadshots) },
      ]
    : [];

  const key = `${run}-${hasReal ? 'real' : demo ? 'demo' : 'none'}`;
  const head = useAfter(80, key);

  return (
    <Stage pal={pal} onPreview={() => { if (!hasReal) setDemo(true); setRun((r) => r + 1); }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 50, display: 'flex', justifyContent: 'center' }}>
        <Title white="MATCH" colour="SUMMARY" pal={pal} round={round} match={match} total={matches?.length} on={head} size={120} />
      </div>
      {totals && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: TOP, display: 'flex', justifyContent: 'center', gap: GAP }}>
          {longest && <LongestCard key={`${key}-hero`} p={longest} run={key} pal={pal} />}
          <div style={{ width: TILE.w * 3 + GAP * 2, display: 'flex', flexWrap: 'wrap', gap: GAP, alignContent: 'flex-start' }}>
            {tiles.map((t, i) => (
              <StatTile key={`${key}-${t.label}`} label={t.label} icon={t.icon} value={t.value} order={i + 1} run={key} pal={pal} />
            ))}
          </div>
        </div>
      )}
    </Stage>
  );
};

export default MatchSummary;
