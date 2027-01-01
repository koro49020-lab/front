// THEME12 MATCH MVP (PMGC style, ref 08_match_mvp.jpg).
// Data pipeline as in Theme9/11: top fragger by the single-match Fragger
// Score, alive-MVP survival floor, weapon-detail feed from the local relay
// (most used weapon), demo numbers off an overlay route.
//
//   [team logo, huge, faded]        (player cut-out)   ██ accent slab, giant
//                                                      ██ black "MVP" letters
//   5      676     27:15     3                         ██ running top→bottom
//   ▀ELIMS ▏DAMAGE ▏SURV.TIME▏ASSISTS▀ (accent strip)       [team logo]
//   ███ black band: MOST USED WEAPON  AUG ██████   [flag] TAG NAME
//                                              [■ROUND DAY■ MATCH n/N]
//
// Manual event (round API off): KILLS · TEAM KILLS · KILL SHARE · PLACE PTS.
import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { buildFraggerPool, computeFraggerScores, compareFraggerScore } from '../../shared/hooks/fraggerScore';
import { PlayerWeaponDetailEntry, formatDuration } from '../../shared/hooks/Weapondetailstats ';
import { useLocalWeaponDetails } from '../../shared/hooks/useLocalWeaponDetails';
import { mostUsedWeapon } from '../../shared/weapons';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { isPlayerDead } from '../../shared/hooks/unsortteams';
import { manualMode, teamKills, WHITE, INK, FONT_HEAD, hexA, mix, contextPill } from '../kit';
import { Stage, Photo, Flag, NoData, usePal, useAfter, useCountUp, EASE } from '../screen';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string };
  round?: any;
  match?: any;
  matchData?: { _id?: string; teams?: any[] } | null;
  matches?: unknown[];
  weaponDetails?: PlayerWeaponDetailEntry[];
}

const DEMO_PLAYER = { _id: 'demo', playerName: 'LOST', teamTag: 'S2G', teamLogo: '/def_logo.png', killNum: 6, numericDamage: 1008, survivalTime: 1369, assists: 1, picUrl: '' };

/** x where the accent slab starts */
const SLAB_X = 1240;

const Stat: React.FC<{ value: number | string; on: boolean; delay: number }> = ({ value, on, delay }) => {
  const isNum = typeof value === 'number';
  const v = useCountUp(isNum ? (value as number) : 0, on, 900);
  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={on ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.5, ease: EASE, delay }}
      style={{ fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 118, lineHeight: 0.8, fontVariantNumeric: 'tabular-nums', textAlign: 'center', textShadow: '0 6px 24px rgba(0,0,0,.45)' }}
    >
      {isNum ? Math.round(v).toLocaleString('en-US') : value}
    </motion.div>
  );
};

const Mvp: React.FC<Props> = ({ tournament, round, match, matchData, matches, weaponDetails }) => {
  const pal = usePal(tournament);
  const manual = manualMode(round);
  const [run, setRun] = useState(0);
  const [preview, setPreview] = useState(false);

  const top = useMemo(() => {
    if (!matchData?.teams) return null;
    const scored = computeFraggerScores(buildFraggerPool([matchData] as any)).sort(compareFraggerScore);
    const p: any = scored[0];
    return p ? { ...(p.latestPlayerRaw as any), ...p, killNum: p.totalKills, numericDamage: p.totalDamage } : null;
  }, [matchData]);
  const player: any = top ?? (preview ? DEMO_PLAYER : null);

  const matchSurvival = useMemo(() => {
    let max = 0;
    matchData?.teams?.forEach((t: any) => t.players?.forEach((p: any) => { max = Math.max(max, Number(p.survivalTime) || 0); }));
    return max;
  }, [matchData]);

  const localDetails = useLocalWeaponDetails(!weaponDetails && !manual);
  const details = weaponDetails ?? localDetails;
  const weapon = useMemo(() => (top && details?.length ? mostUsedWeapon(details as any, top.uId ?? top._id) : ''), [details, top]);

  const team = useMemo(() => {
    if (!player || !top) return null;
    return (matchData?.teams || []).find((x: any) => (player.teamId && String(x.teamId) === String(player.teamId)) || x.teamTag === player.teamTag) || null;
  }, [player, top, matchData]);

  const playKey = `${run}-${player?.uId ?? player?._id ?? ''}`;
  const on = useAfter(150, playKey);
  const nums = useAfter(900, playKey);

  const cells = useMemo(() => {
    if (!player) return [];
    if (manual) {
      const tk = team ? teamKills(team) : 0;
      return [
        { label: 'KILLS', value: Number(player.killNum) || 0 },
        { label: 'TEAM KILLS', value: tk },
        { label: 'KILL SHARE', value: `${tk > 0 ? Math.round(((Number(player.killNum) || 0) / tk) * 100) : 0}%` },
        { label: 'PLACE PTS', value: Number(team?.placePoints) || 0 },
      ];
    }
    const alive = !isPlayerDead(player);
    const own = Number(player.survivalTime) || 0;
    const surv = alive ? Math.max(own, matchSurvival) : own;
    return [
      { label: 'ELIMS', value: Number(player.killNum) || 0 },
      { label: 'DAMAGE', value: Math.round(Number(player.numericDamage) || 0) },
      { label: 'SURV.TIME', value: formatDuration(surv) },
      { label: 'ASSISTS', value: Number(player.assists) || 0 },
    ];
  }, [player, manual, team, matchSurvival]);

  const teamLogo = team?.teamLogo || player?.teamLogo;
  const name = `${String(player?.teamTag || team?.teamTag || '').toUpperCase()} ${String(player?.playerName || '').toUpperCase()}`.trim();
  const [ctxLeft, ctxRight] = contextPill(round, match?.matchNo ?? match?._matchNo ?? null, matches?.length ?? null);
  const dark = mix(pal.gold, '#000000', 0.55);
  const bandLabel: React.CSSProperties = { fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 36, lineHeight: 1, paddingBottom: 6, borderBottom: `4px solid ${pal.gold}`, marginBottom: 8, whiteSpace: 'nowrap' };
  const bandValue: React.CSSProperties = { fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 104, lineHeight: 0.8, whiteSpace: 'nowrap' };

  return (
    <Stage tournament={tournament} pal={pal} previewLabel="▶ PREVIEW MVP" onPreview={() => { setPreview(true); setRun((r) => r + 1); }}>
      {!player ? (
        <NoData text="NO MATCH DATA" pal={pal} />
      ) : (
        <div key={playKey} style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
          {/* darken the left side so the numbers read; the heat streak stays up top */}
          <div style={{ position: 'absolute', left: 0, top: 0, width: SLAB_X, height: 1080, background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,.35) 45%, rgba(0,0,0,.6) 100%)' }} />

          {/* team logo watermark */}
          <motion.div initial={{ opacity: 0, scale: 1.08 }} animate={{ opacity: on ? 0.55 : 0, scale: 1 }} transition={{ duration: 1, ease: EASE }} style={{ position: 'absolute', left: 10, top: 180, width: 900, height: 660 }}>
            <TeamLogo logo={teamLogo} fallback="/def_logo.png" alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', filter: 'saturate(1.2) brightness(.8)' }} />
          </motion.div>

          {/* accent slab with giant black MVP letters, right */}
          <motion.div
            initial={{ x: 700 }}
            animate={{ x: on ? 0 : 700 }}
            transition={{ duration: 0.7, ease: EASE }}
            style={{ position: 'absolute', left: SLAB_X, right: 0, top: 0, bottom: 0, background: pal.gold, overflow: 'hidden' }}
          >
            <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 800, overflow: 'hidden' }}>
              <motion.div
                initial={{ y: -120, opacity: 0 }}
                animate={{ y: on ? 0 : -120, opacity: on ? 1 : 0 }}
                transition={{ duration: 0.9, ease: EASE, delay: 0.2 }}
                style={{ position: 'absolute', left: 40, top: -30, writingMode: 'vertical-rl', textOrientation: 'sideways', fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 820, lineHeight: 0.78, letterSpacing: '-0.03em', color: hexA('#000000', 0.92), whiteSpace: 'nowrap', userSelect: 'none' }}
              >
                MVP
              </motion.div>
            </div>
            <div style={{ position: 'absolute', left: 0, right: 0, top: 800, height: 18, background: `linear-gradient(90deg, ${hexA('#000000', 0)} 0%, ${hexA('#000000', 0.55)} 100%)` }} />
          </motion.div>

          {/* black band under the numbers */}
          <motion.div
            initial={{ clipPath: 'inset(0 100% 0 0)' }}
            animate={{ clipPath: nums ? 'inset(0 0% 0 0)' : 'inset(0 100% 0 0)' }}
            transition={{ duration: 0.6, ease: EASE }}
            style={{ position: 'absolute', left: 0, top: 836, width: SLAB_X + 80, height: 152, background: `linear-gradient(90deg, ${hexA(INK, 0.96)} 0%, ${hexA(INK, 0.96)} 75%, ${hexA(INK, 0.6)} 100%)`, zIndex: 1 }}
          />

          {/* the player */}
          <Photo url={player.picUrl} on={on} delay={250} style={{ position: 'absolute', left: 740, bottom: 0, width: 860, height: 940, zIndex: 2 }} />

          {/* numbers over the accent label strip, lower left */}
          <div style={{ position: 'absolute', left: 52, top: 700, display: 'flex', alignItems: 'flex-end', zIndex: 3 }}>
            {cells.map((c, i) => (
              <div key={c.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', minWidth: 140 }}>
                <Stat value={c.value} on={nums} delay={i * 0.08} />
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: on ? 1 : 0 }}
                  transition={{ duration: 0.4, delay: 0.55 + i * 0.06 }}
                  style={{
                    marginTop: 14, height: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 34px', position: 'relative',
                    background: i === cells.length - 1 ? `linear-gradient(90deg, ${dark} 0%, ${hexA(INK, 0.85)} 100%)` : i === 0 ? pal.gold : `linear-gradient(90deg, ${pal.gold} 0%, ${dark} 100%)`,
                    fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 34, lineHeight: 1, whiteSpace: 'nowrap', color: WHITE,
                  }}
                >
                  {c.label}
                  {i < cells.length - 1 && <span style={{ position: 'absolute', right: 0, top: 8, bottom: 8, width: 3, background: hexA('#000000', 0.55) }} />}
                </motion.div>
              </div>
            ))}
          </div>

          {/* most used weapon (or MATCH MVP when there is none), in the band */}
          <motion.div initial={{ opacity: 0, x: -30 }} animate={{ opacity: nums ? 1 : 0, x: nums ? 0 : -30 }} transition={{ duration: 0.5, ease: EASE, delay: 0.45 }} style={{ position: 'absolute', left: 80, top: 880, display: 'flex', alignItems: 'flex-end', gap: 28, zIndex: 3 }}>
            <span style={bandLabel}>{!manual && weapon ? 'MOST USED WEAPON' : 'MATCH'}</span>
            <span style={bandValue}>{!manual && weapon ? weapon.toUpperCase() : 'MVP'}</span>
          </motion.div>

          {/* team logo, flag, name — right, on the slab */}
          <motion.div initial={{ opacity: 0, x: 60 }} animate={{ opacity: on ? 1 : 0, x: on ? 0 : 60 }} transition={{ duration: 0.6, ease: EASE, delay: 0.5 }} style={{ position: 'absolute', right: 62, top: 620, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', zIndex: 3 }}>
            <TeamLogo logo={teamLogo} fallback="/def_logo.png" alt="" style={{ width: 160, height: 160, objectFit: 'contain', filter: 'drop-shadow(0 6px 16px rgba(0,0,0,.35))' }} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: 14 }}>
              <Flag src={team?.teamFlag} w={60} h={40} />
              <span style={{ fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 124, lineHeight: 0.85, whiteSpace: 'nowrap', maxWidth: 600, overflow: 'hidden', textOverflow: 'ellipsis', textShadow: '0 6px 20px rgba(0,0,0,.3)' }}>{name}</span>
            </div>
          </motion.div>

          {/* [■ ROUND DAY ■] MATCH n/N */}
          <motion.div
            initial={{ clipPath: 'inset(0 0 0 100%)' }}
            animate={{ clipPath: on ? 'inset(0 0 0 0%)' : 'inset(0 0 0 100%)' }}
            transition={{ duration: 0.5, ease: EASE, delay: 0.7 }}
            style={{ position: 'absolute', right: 62, top: 928, display: 'flex', alignItems: 'stretch', fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 46, lineHeight: 1, whiteSpace: 'nowrap', zIndex: 3 }}
          >
            <span style={{ background: INK, color: WHITE, padding: '10px 20px' }}>{ctxLeft}</span>
            {ctxRight && <span style={{ color: WHITE, padding: '10px 0 10px 18px' }}>{ctxRight}</span>}
          </motion.div>
        </div>
      )}
    </Stage>
  );
};

export default Mvp;
