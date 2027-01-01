// THEME13 MATCH MVP (reference: Downloads\mvp1.PNG, BGMI India Series
// "MVP OF THE MATCH").
//
//   (player cut-out,          MVP OF THE MATCH        [giant faint "MVP" behind]
//    full height, left)          MATCH 1
//                    ╱──────────┬──────────┬─┬───────────┬────────────┐
//                   │  [LOGO]   │  KNOCKS  │ │ FINISHES  │     DAMAGE │
//                   │    TAG    │    10    │ │    9      │       1571 │
//                   ├───────────┴──────────┤ │  (gold)   ├────────────┤
//                   │      PLAYER NAME     │ │           │ SURV. TIME │
//                   │                      │ │           │      27:02 │
//                   └──────────────────────┴─┴───────────┴────────────┘
//
// Data as before: top fragger by the single-match Fragger Score; an alive
// player's survival time is at least the match's longest. Demo numbers from
// the PREVIEW button (below the 1080 frame).
// Manual event (round API off): FINISHES → KILLS, KNOCKS → TEAM KILLS,
// DAMAGE → KILL SHARE, SURV. TIME → PLACE PTS (no API-only words on screen).
import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { buildFraggerPool, computeFraggerScores, compareFraggerScore } from '../../shared/hooks/fraggerScore';
import { PlayerWeaponDetailEntry, formatDuration } from '../../shared/hooks/Weapondetailstats ';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { isPlayerDead } from '../../shared/hooks/unsortteams';
import { manualMode, teamKills, WHITE, FONT_HEAD, hexA, mix } from '../kit';
import { Stage, Photo, NoData, usePal, useAfter, useCountUp, EASE } from '../screen';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string };
  round?: any;
  match?: any;
  matchData?: { _id?: string; teams?: any[] } | null;
  matches?: unknown[];
  weaponDetails?: PlayerWeaponDetailEntry[];
}

const DEMO_PLAYER = { _id: 'demo', playerName: 'WFXGOTENN', teamTag: 'WF', teamLogo: '/def_logo.png', killNum: 9, knockouts: 10, numericDamage: 1571, survivalTime: 1622, picUrl: '' };

/* ── geometry (1920×1080) ── */
const GRID_L = 560;
const GRID_T = 400;
const GRID_B = 880;
const GRID_H = GRID_B - GRID_T; // 480
const ROW1_H = 300; // team | knocks
const C_TEAM = 330;
const C_KNOCK = 330;
const C_GAP = 44;
const C_FIN = 350;
const X_KNOCK = GRID_L + C_TEAM;
const X_GAP = X_KNOCK + C_KNOCK;
const X_FIN = X_GAP + C_GAP;
const X_RIGHT = X_FIN + C_FIN;
const CHAMFER = 30;
const GOLD_HI = '#FFE27A';
const GOLD = '#E2B547';
const GOLD_LO = '#B98A1E';

const Num: React.FC<{ value: number | string; on: boolean; size: number; gold?: boolean; delay?: number; testId?: string }> = ({ value, on, size, gold, delay = 0, testId }) => {
  const isNum = typeof value === 'number';
  const v = useCountUp(isNum ? (value as number) : 0, on, 900);
  return (
    <motion.span
      data-testid={testId}
      initial={{ opacity: 0, y: 24 }}
      animate={on ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.5, ease: EASE, delay }}
      style={{
        display: 'block',
        fontFamily: FONT_HEAD,
        fontWeight: 700,
        fontSize: size,
        lineHeight: 0.85,
        fontVariantNumeric: 'tabular-nums',
        whiteSpace: 'nowrap',
        ...(gold
          ? { background: `linear-gradient(180deg, ${GOLD_HI}, ${GOLD} 55%, ${GOLD_LO})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', filter: 'drop-shadow(0 6px 18px rgba(0,0,0,.45))' }
          : { color: WHITE }),
      }}
    >
      {isNum ? Math.round(v).toLocaleString('en-US').replace(/,/g, '') : value}
    </motion.span>
  );
};

const Label: React.FC<{ text: string; size?: number }> = ({ text, size = 30 }) => (
  <span style={{ display: 'block', fontFamily: FONT_HEAD, fontWeight: 700, fontSize: size, lineHeight: 1, letterSpacing: '0.04em', color: hexA(WHITE, 0.88), whiteSpace: 'nowrap' }}>{text}</span>
);

const Mvp: React.FC<Props> = ({ tournament, round, matchData, match }) => {
  const pal = usePal(tournament);
  const manual = manualMode(round);
  const [run, setRun] = useState(0);
  const [preview, setPreview] = useState(false);

  const top = useMemo(() => {
    if (!matchData?.teams) return null;
    const scored = computeFraggerScores(buildFraggerPool([matchData] as any)).sort(compareFraggerScore);
    const p: any = scored[0];
    return p ? { ...(p.latestPlayerRaw as any), ...p, killNum: p.totalKills, numericDamage: p.totalDamage, knockouts: p.totalKnockouts ?? p.latestPlayerRaw?.knockouts } : null;
  }, [matchData]);
  const player: any = top ?? (preview ? DEMO_PLAYER : null);

  const matchSurvival = useMemo(() => {
    let max = 0;
    matchData?.teams?.forEach((t: any) => t.players?.forEach((p: any) => { max = Math.max(max, Number(p.survivalTime) || 0); }));
    return max;
  }, [matchData]);

  const team = useMemo(() => {
    if (!player || !top) return null;
    return (matchData?.teams || []).find((x: any) => (player.teamId && String(x.teamId) === String(player.teamId)) || x.teamTag === player.teamTag) || null;
  }, [player, top, matchData]);

  const playKey = `${run}-${player?.uId ?? player?._id ?? ''}`;
  const on = useAfter(150, playKey);
  const nums = useAfter(900, playKey);

  const kills = Number(player?.killNum) || 0;
  const cells = useMemo(() => {
    if (!player) return null;
    if (manual) {
      const tk = team ? teamKills(team) : 0;
      return {
        main: { label: 'KILLS', value: kills },
        second: { label: 'TEAM KILLS', value: tk },
        right1: { label: 'KILL SHARE', value: `${tk > 0 ? Math.round((kills / tk) * 100) : 0}%` },
        right2: { label: 'PLACE PTS', value: Number(team?.placePoints) || 0 },
      };
    }
    const own = Number(player.survivalTime) || 0;
    const surv = !isPlayerDead(player) ? Math.max(own, matchSurvival) : own;
    return {
      main: { label: 'FINISHES', value: kills },
      second: { label: 'KNOCKS', value: Number(player.knockouts) || 0 },
      right1: { label: 'DAMAGE', value: Math.round(Number(player.numericDamage) || 0) },
      right2: { label: 'SURV. TIME', value: formatDuration(surv) as string | number },
    };
  }, [player, manual, team, kills, matchSurvival]);

  const teamLogo = team?.teamLogo || player?.teamLogo;
  const tag = String(player?.teamTag || team?.teamTag || '').toUpperCase();
  const name = String(player?.playerName || '').toUpperCase();
  const nameSize = name.length <= 12 ? 64 : name.length <= 16 ? 52 : 42;
  const matchNo = match?.matchNo ?? match?._matchNo;
  const line = hexA(WHITE, 0.38);
  const cellBg = hexA(mix(pal.deep, '#000000', 0.2), 0.72);

  const cellIn = (i: number) => ({
    initial: { opacity: 0 },
    animate: { opacity: on ? 1 : 0 },
    transition: { duration: 0.45, ease: EASE, delay: 0.35 + i * 0.08 },
  });

  return (
    <Stage bare tournament={tournament} pal={pal} previewLabel="▶ PREVIEW MVP" onPreview={() => { setPreview(true); setRun((r) => r + 1); }}>
      {!player || !cells ? (
        <NoData text="NO MATCH DATA" pal={pal} />
      ) : (
        <div key={playKey} data-testid="t13-mvp" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
          {/* giant faint MVP letters, top right */}
          <motion.div
            initial={{ opacity: 0, x: 80 }}
            animate={{ opacity: on ? 1 : 0, x: on ? 0 : 80 }}
            transition={{ duration: 1.1, ease: EASE }}
            style={{ position: 'absolute', left: 990, top: -60, fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 560, lineHeight: 0.9, letterSpacing: '-0.02em', color: hexA(pal.gold, 0.22), whiteSpace: 'nowrap', userSelect: 'none' }}
          >
            MVP
          </motion.div>

          {/* title */}
          <motion.div
            initial={{ opacity: 0, y: -24 }}
            animate={{ opacity: on ? 1 : 0, y: on ? 0 : -24 }}
            transition={{ duration: 0.6, ease: EASE, delay: 0.1 }}
            style={{ position: 'absolute', left: GRID_L, right: 0, top: 128, textAlign: 'center' }}
          >
            <div style={{ fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 92, lineHeight: 1, letterSpacing: '0.02em', color: WHITE, textShadow: '0 6px 24px rgba(0,0,0,.45)' }}>MVP OF THE MATCH</div>
            {matchNo != null && <div style={{ marginTop: 10, fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 40, lineHeight: 1, letterSpacing: '0.04em', color: hexA(WHITE, 0.55) }}>MATCH {matchNo}</div>}
          </motion.div>

          {/* grid frame: draws in from the left */}
          <motion.div
            initial={{ clipPath: 'inset(0 100% 0 0)' }}
            animate={{ clipPath: on ? 'inset(0 0% 0 0)' : 'inset(0 100% 0 0)' }}
            transition={{ duration: 0.8, ease: EASE, delay: 0.2 }}
            style={{ position: 'absolute', left: GRID_L, top: GRID_T, right: 0, height: GRID_H }}
          >
            {/* cell backgrounds */}
            <div style={{ position: 'absolute', inset: 0, background: cellBg, clipPath: `polygon(${CHAMFER}px 0, 100% 0, 100% 100%, 0 100%, 0 ${CHAMFER}px)` }} />
            {/* outer lines */}
            <svg width={1920 - GRID_L} height={GRID_H} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
              <g stroke={line} strokeWidth={2} fill="none" shapeRendering="crispEdges">
                <polyline points={`${1920 - GRID_L},1 ${CHAMFER},1 1,${CHAMFER} 1,${GRID_H - 1} ${1920 - GRID_L},${GRID_H - 1}`} />
                <line x1={X_KNOCK - GRID_L} y1={0} x2={X_KNOCK - GRID_L} y2={ROW1_H} />
                <line x1={0} y1={ROW1_H} x2={X_GAP - GRID_L} y2={ROW1_H} />
                <line x1={X_GAP - GRID_L} y1={0} x2={X_GAP - GRID_L} y2={GRID_H} />
                <line x1={X_FIN - GRID_L} y1={0} x2={X_FIN - GRID_L} y2={GRID_H} />
                <line x1={X_RIGHT - GRID_L} y1={0} x2={X_RIGHT - GRID_L} y2={GRID_H} />
                <line x1={X_RIGHT - GRID_L} y1={GRID_H / 2} x2={1920 - GRID_L} y2={GRID_H / 2} />
              </g>
            </svg>
            {/* the gap column, slightly darker */}
            <div style={{ position: 'absolute', left: X_GAP - GRID_L + 1, width: C_GAP - 2, top: 1, bottom: 1, background: 'rgba(0,0,0,.25)' }} />
          </motion.div>

          {/* team: logo + tag */}
          <motion.div {...cellIn(0)} style={{ position: 'absolute', left: GRID_L, top: GRID_T, width: C_TEAM, height: ROW1_H, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 26 }}>
            <TeamLogo logo={teamLogo} flag={team?.teamFlag} fallback="/def_logo.png" alt="" style={{ width: 190, height: 130, objectFit: 'contain', filter: 'drop-shadow(0 6px 16px rgba(0,0,0,.4))' }} />
            <span data-testid="t13-mvp-tag" style={{ fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 44, lineHeight: 1, color: WHITE, letterSpacing: '0.04em' }}>{tag}</span>
          </motion.div>

          {/* knocks (manual: team kills) */}
          <motion.div {...cellIn(1)} style={{ position: 'absolute', left: X_KNOCK, top: GRID_T, width: C_KNOCK, height: ROW1_H, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            <Label text={cells.second.label} />
            <Num value={cells.second.value} on={nums} size={128} delay={0.05} testId="t13-mvp-second" />
          </motion.div>

          {/* player name */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: on ? 1 : 0, x: on ? 0 : -30 }}
            transition={{ duration: 0.5, ease: EASE, delay: 0.55 }}
            style={{ position: 'absolute', left: GRID_L, top: GRID_T + ROW1_H, width: X_GAP - GRID_L, height: GRID_H - ROW1_H, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <span data-testid="t13-mvp-name" style={{ fontFamily: FONT_HEAD, fontWeight: 700, fontSize: nameSize, lineHeight: 1, color: WHITE, letterSpacing: '0.03em', whiteSpace: 'nowrap', maxWidth: X_GAP - GRID_L - 40, overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</span>
          </motion.div>

          {/* finishes — the big gold number */}
          <motion.div {...cellIn(2)} style={{ position: 'absolute', left: X_FIN, top: GRID_T, width: C_FIN, height: GRID_H, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 22 }}>
            <Label text={cells.main.label} size={40} />
            <Num value={cells.main.value} on={nums} size={280} gold delay={0.1} testId="t13-mvp-main" />
          </motion.div>

          {/* right column: damage / surv. time (manual: kill share / place pts) */}
          {[cells.right1, cells.right2].map((c, i) => (
            <motion.div
              key={c.label}
              {...cellIn(3 + i)}
              style={{ position: 'absolute', left: X_RIGHT, right: 0, top: GRID_T + (i * GRID_H) / 2, height: GRID_H / 2, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center', gap: 8, paddingRight: 36, boxSizing: 'border-box' }}
            >
              <Label text={c.label} size={28} />
              <Num value={c.value} on={nums} size={116} delay={0.15 + i * 0.05} testId={i === 0 ? 't13-mvp-right1' : 't13-mvp-right2'} />
            </motion.div>
          ))}

          {/* the player, full height on the left, over the grid's chamfer */}
          <Photo url={player.picUrl} on={on} delay={200} style={{ position: 'absolute', left: -20, bottom: 0, width: 760, height: 980, objectPosition: 'bottom center', objectFit: 'contain', zIndex: 2 }} />
        </div>
      )}
    </Stage>
  );
};

export default Mvp;
