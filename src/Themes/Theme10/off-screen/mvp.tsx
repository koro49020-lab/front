// THEME10 MVP — the match MVP, big (layout from the PMGC match-MVP still).
// NOTE: PublicThemeRenderer owns the single socket. The MVP is the shared
// fragger score's #1 for this match (buildFraggerPool + computeFraggerScores);
// the most used weapon comes from the game's weapon feed through the relay
// (useLocalWeaponDetails → shared/weapons.ts mostUsedWeapon). No feed (preview,
// cloud link) → the weapon line is hidden (the black band stays).
// No backdrop and no tournament logo: it sits straight on the stream.
//
//   [team logo, huge, faded]        (player cut-out)     M  ← giant vertical
//                                                        V    letters, theme-colour
//   5      676     27:15     3                           P    stroke, flowing fill,
//   ▀ELIMS ▏DAMAGE ▏SURV.TIME▏ASSISTS▀ (theme strip)          flicker
//   ███ black band: MOST USED WEAPON  AUG ███
//                                           [logo] PLAYER NAME
//                                        [■ROUND DAY■] MATCH n / N
import React, { useId, useMemo, useState } from 'react';
import { buildFraggerPool, computeFraggerScores, compareFraggerScore } from '../../shared/hooks/fraggerScore';
import { useLocalWeaponDetails } from '../../shared/hooks/useLocalWeaponDetails';
import { mostUsedWeapon } from '../../shared/weapons';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { usePalette } from '../shell';
import {
  Photo, Stage, useAfter, useCountUp, demoTeams, mmss, num, roundLabel, matchLabel,
  FONT, Squeeze, fit, TEXT_SHADOW, EASE, DEF_LOGO, type RoundLike, type MatchLike,
} from '../kit';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string };
  round?: RoundLike | null;
  match?: MatchLike | null;
  matchData?: { _id?: string; teams?: any[] } | null;
  matches?: unknown[];
}

/** the giant letters' box: right side, full M-V-P top → bottom */
const LETTERS = { left: 1400, top: 24, w: 500, h: 800, font: 640 };
/** text on the open stream: a deeper shadow keeps it readable */
const SHADOW = '0 4px 0 rgba(0,0,0,.35), 0 0 24px rgba(0,0,0,.55)';

// Slow on purpose: the outline flows, the fill drifts down, a rare flicker.
const KEYFRAMES = `
@keyframes t10MvpDrop { from { opacity: 0; transform: translateY(-160px) } to { opacity: 1; transform: none } }
@keyframes t10MvpDash { to { stroke-dashoffset: -1200 } }
@keyframes t10MvpFlicker {
  0%, 30%, 33%, 36%, 78%, 81%, 100% { opacity: 1 }
  31%, 35% { opacity: .45 }
  79% { opacity: .6 }
}
`;

type Pal = ReturnType<typeof usePalette>;

const StatCol = ({ value, label, pal, on, delay, first, last }: { value: string; label: string; pal: Pal; on: boolean; delay: number; first: boolean; last: boolean }) => (
  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', minWidth: 124 }}>
    <span
      style={{
        display: 'flex', justifyContent: 'center', width: '100%',
        fontSize: 100, lineHeight: 0.8, color: '#fff', textAlign: 'center', whiteSpace: 'nowrap', textShadow: SHADOW, fontVariantNumeric: 'tabular-nums',
        opacity: on ? 1 : 0, transform: on ? 'none' : 'translateY(30px)', transition: `opacity 500ms ${EASE} ${delay}ms, transform 500ms ${EASE} ${delay}ms`,
      }}
    >
      {value}
    </span>
    <span
      style={{
        marginTop: 12, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '0 28px', position: 'relative',
        background: last ? `linear-gradient(90deg, ${pal.dark}, rgba(0,0,0,.85))` : first ? pal.block : `linear-gradient(90deg, ${pal.block}, ${pal.dark})`,
        fontSize: 30, lineHeight: 1, color: '#fff', whiteSpace: 'nowrap', letterSpacing: '0.03em',
        opacity: on ? 1 : 0, transition: `opacity 400ms ease ${delay + 200}ms`,
      }}
    >
      {label}
      {!last && <span style={{ position: 'absolute', right: 0, top: 8, bottom: 8, width: 3, background: 'rgba(0,0,0,.55)' }} />}
    </span>
  </div>
);

const Mvp: React.FC<Props> = ({ tournament, round, match, matchData, matches }) => {
  const pal = usePalette(tournament?.primaryColor, tournament?.secondaryColor);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const real = useMemo(() => {
    if (!matchData?.teams?.length) return null;
    const top: any = computeFraggerScores(buildFraggerPool([matchData] as any)).sort(compareFraggerScore)[0];
    return top ? { ...(top.latestPlayerRaw || {}), ...top } : null;
  }, [matchData]);
  const demoP = useMemo(() => {
    const t = demoTeams(1)[0];
    return { ...t.players[0], teamTag: t.teamTag, teamLogo: t.teamLogo, totalKills: 8, totalDamage: 760, totalAssists: 1, survivalTime: 1318 };
  }, []);
  const p: any = real ?? (demo ? demoP : null);

  // Alive players read survivalTime 0 until they die: use the match's longest as the floor.
  const matchSurvival = useMemo(() => {
    let max = 0;
    matchData?.teams?.forEach((t: any) => t.players?.forEach((pl: any) => { max = Math.max(max, num(pl.survivalTime)); }));
    return max;
  }, [matchData]);

  const gid = `t10mvp${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const details = useLocalWeaponDetails(true);
  const weapon = real ? mostUsedWeapon(details, real.uId) : demo ? 'AUG' : '';

  const key = `${run}-${p?.key ?? p?._id ?? ''}`;
  const bg = useAfter(60, key);
  const photo = useAfter(500, key);
  const stats = useAfter(900, key);
  const name = useAfter(1150, key);

  const elims = useCountUp(num(p?.totalKills ?? p?.killNum), stats, 900);
  const damage = useCountUp(num(p?.totalDamage ?? p?.damage), stats, 1100);
  const surv = Math.max(num(p?.survivalTime), real && num(p?.survivalTime) === 0 ? matchSurvival : 0);
  const tag = String(p?.teamTag ?? '').toUpperCase();
  const playerName = `${tag} ${String(p?.playerName ?? '').toUpperCase()}`.trim();
  const r = roundLabel(round);
  const m = matchLabel(match, matches?.length);

  const cells = [
    { label: 'ELIMS', value: String(Math.round(elims)) },
    { label: 'DAMAGE', value: Math.round(damage).toLocaleString('en-US') },
    { label: 'SURV.TIME', value: mmss(surv) },
    { label: 'ASSISTS', value: String(num(p?.totalAssists ?? p?.assists)) },
  ];
  const bandLabel: React.CSSProperties = { fontSize: 38, lineHeight: 1, color: '#fff', paddingBottom: 6, borderBottom: `4px solid ${pal.block}`, marginBottom: 8, whiteSpace: 'nowrap', letterSpacing: '0.03em' };
  const bandValue: React.CSSProperties = { fontSize: 112, lineHeight: 0.8, color: '#fff', whiteSpace: 'nowrap', textShadow: TEXT_SHADOW };

  return (
    <Stage pal={pal} onPreview={() => { if (!real) setDemo(true); setRun((x) => x + 1); }}>
      <style>{KEYFRAMES}</style>
      {p && (
        <div key={key} style={{ position: 'absolute', inset: 0, fontFamily: FONT }}>
          {/* the team logo, huge and faded */}
          <div style={{ position: 'absolute', left: 10, top: 180, width: 900, height: 660, opacity: bg ? 0.4 : 0, transform: bg ? 'none' : 'scale(1.08)', transition: `opacity 900ms ease, transform 900ms ${EASE}` }}>
            <TeamLogo logo={p.teamLogo} flag={p.teamFlag} fallback={DEF_LOGO} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          </div>

          {/* black band under the numbers */}
          <div
            style={{
              position: 'absolute', left: 0, top: 838, width: 1320, height: 152, background: 'linear-gradient(90deg, rgba(8,8,8,.94) 0%, rgba(8,8,8,.94) 72%, rgba(8,8,8,0) 100%)',
              clipPath: stats ? 'inset(0 0% 0 0)' : 'inset(0 100% 0 0)', transition: `clip-path 600ms ${EASE}`,
            }}
          />

          {/* the player */}
          <Photo url={p.picUrl} on={photo} fade={false} fit="contain" style={{ position: 'absolute', left: 740, bottom: 0, width: 860, height: 940 }} />

          {/* giant MVP letters, top → bottom, over the photo (outline only, so the
              player still shows): theme-colour stroke flowing slowly along the
              letters, a soft fill drifting down, a rare flicker. SVG textLength
              makes all of M-V-P fit the box whatever the font's widths. */}
          <svg
            width={LETTERS.w} height={LETTERS.h} viewBox={`0 0 ${LETTERS.w} ${LETTERS.h}`}
            style={{ position: 'absolute', left: LETTERS.left, top: LETTERS.top, overflow: 'visible', pointerEvents: 'none', opacity: bg ? 1 : 0, animation: bg ? 't10MvpDrop 1800ms cubic-bezier(.2,.8,.2,1) both' : 'none' }}
          >
            <defs>
              <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={LETTERS.h} spreadMethod="repeat">
                <stop offset="0" stopColor={pal.block} stopOpacity="0" />
                <stop offset="0.35" stopColor={pal.block} stopOpacity="0.55" />
                <stop offset="0.7" stopColor={pal.block} stopOpacity="0" />
                <stop offset="1" stopColor={pal.block} stopOpacity="0" />
                <animateTransform attributeName="gradientTransform" type="translate" from="0 0" to={`0 ${LETTERS.h}`} dur="12s" repeatCount="indefinite" />
              </linearGradient>
            </defs>
            <g style={{ animation: 't10MvpFlicker 9s steps(1, end) 1800ms infinite' }}>
              <text
                transform={`translate(${LETTERS.w * 0.06}, 0) rotate(90)`}
                x={0} y={0} textLength={LETTERS.h} lengthAdjust="spacingAndGlyphs"
                fontFamily={FONT} fontSize={LETTERS.font} dominantBaseline="alphabetic"
                fill={`url(#${gid})`} stroke={pal.block} strokeWidth={5} strokeLinejoin="round"
                strokeDasharray="90 30" style={{ animation: 't10MvpDash 14s linear infinite' }}
              >
                MVP
              </text>
            </g>
          </svg>

          {/* numbers over the theme-colour label strip */}
          <div style={{ position: 'absolute', left: 52, top: 720, display: 'flex', alignItems: 'flex-end' }}>
            {cells.map((c, i) => <StatCol key={c.label} pal={pal} on={stats} delay={i * 90} value={c.value} label={c.label} first={i === 0} last={i === cells.length - 1} />)}
          </div>

          {/* most used weapon, in the band (hidden without weapon data) */}
          {weapon && <div style={{ position: 'absolute', left: 80, top: 878, display: 'flex', alignItems: 'flex-end', gap: 28, opacity: stats ? 1 : 0, transform: stats ? 'none' : 'translateX(-30px)', transition: `opacity 500ms ease 400ms, transform 500ms ${EASE} 400ms` }}>
            <span style={bandLabel}>MOST USED WEAPON</span>
            <span style={bandValue}>{String(weapon).toUpperCase()}</span>
          </div>}

          {/* team logo + name, right, under the letters */}
          <div
            style={{
              position: 'absolute', right: 62, top: 826, width: 760, height: 110, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 18,
              opacity: name ? 1 : 0, transform: name ? 'none' : 'translateX(60px)', transition: `opacity 600ms ${EASE}, transform 600ms ${EASE}`,
            }}
          >
            <TeamLogo logo={p.teamLogo} flag={p.teamFlag} fallback={DEF_LOGO} alt="" style={{ width: 104, height: 104, flex: 'none', objectFit: 'contain', filter: 'drop-shadow(0 6px 16px rgba(0,0,0,.45))' }} />
            <div style={{ minWidth: 0, maxWidth: 630, display: 'flex', justifyContent: 'flex-end', overflow: 'hidden' }}>
              <Squeeze origin="right" style={{ fontSize: fit(playerName, 124, 10), color: '#fff', lineHeight: 0.9, textShadow: SHADOW }}>{playerName}</Squeeze>
            </div>
          </div>

          {/* [■ ROUND DAY ■] MATCH n / N */}
          {(r || m) && (
            <div
              style={{
                position: 'absolute', right: 62, top: 950, display: 'flex', alignItems: 'stretch', fontSize: 48, lineHeight: 1, whiteSpace: 'nowrap',
                clipPath: name ? 'inset(0 0 0 0%)' : 'inset(0 0 0 100%)', transition: `clip-path 500ms ${EASE} 200ms`,
              }}
            >
              {r && <span style={{ background: '#000', color: '#fff', padding: '10px 20px' }}>{r}</span>}
              {m && <span style={{ color: '#fff', padding: '10px 0 10px 18px', textShadow: SHADOW }}>{m}</span>}
            </div>
          )}
        </div>
      )}
    </Stage>
  );
};

export default Mvp;
