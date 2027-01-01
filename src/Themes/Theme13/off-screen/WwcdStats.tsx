// THEME13 · WWCD TEAM STATS — BGIS style (reference: the user's "wwcd stats.PNG").
// The winner comes from computeMatchStandings(matchData).filter(t => t.wwcd),
// as in every other theme.
//
//                     WWCD TEAM STATS
//                        MATCH 1
//   ┌╱──────────┐ ┌╱──────────┐ ┌╱──────────┐ ┌╱──────────┐
//   │  photo    │ │  photo    │ │  photo    │ │  photo    │   white photo box
//   ├ PLAYER    ┤ ├ PLAYER    ┤ ├ PLAYER    ┤ ├ PLAYER    ┤   grey name bar
//   │FINISHES  6│ │FINISHES  2│ │FINISHES  9│ │FINISHES  2│   dark stats box:
//   │KNOCKS    5│ │ …         │ │ …         │ │ …         │   + DAMAGE, ASSISTS,
//   │DAMAGE  612│ │           │ │           │ │           │     HEADSHOTS, SURVIVED
//   └───────────┘ └───────────┘ └───────────┘ └───────────┘
//                                          WYLD FANGS  [logo]
//
// Two-step animation:
//   1  the title drops in; each card rises as a solid accent slab (staggered),
//      its top-left corner cut
//   2  the slab lifts off upward and reveals the card: the photo rises, the
//      name bar wipes in, the stat rows slide in one by one and count up; the
//      gold team name wipes in and the logo card flips in.
//
// Manual event (round API off): FINISHES and KILL SHARE only.
//
// No background of its own: the canvas is transparent, so the DisplayHud
// DEFAULT BACKGROUND (or the tournament's own background) shows behind it —
// PublicThemeRenderer draws that for every BACKDROP_VIEWS view.
import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { computeMatchStandings } from '../../shared/hooks/officialStandings';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { cdnImg } from '../../shared/cdnImage';
import { manualMode, WHITE, FONT, FONT_HEAD, mix, hexA, previewBtn } from '../kit';
import { Photo, NoData, usePal, useAfter, useCountUp, demoTeams, num, EASE } from '../screen';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string; day?: string };
  round?: any;
  match?: any;
  matchData?: { _id?: string; teams?: any[] } | null;
  matches?: unknown[];
}

/* ── geometry (1920×1080) ── */
const CARD_W = 340;
const GAP = 50;
const TOP = 236;
const CUT = 22;
const PHOTO_H = 280;
const NAME_H = 54;
const ROW_H = 46;
const STATS_PAD = 10;

const STATS_BG = '#150F2E';
const NAME_BG = '#E4E4E8';
const GOLD_A = '#FFE08A';
const GOLD_B = '#E2B547';

const STEP2 = 0.95; // s — when the slabs lift and the content starts

const clip = `polygon(${CUT}px 0, 100% 0, 100% 100%, 0 100%, 0 ${CUT}px)`;

function mmss(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

interface StatDef { label: string; value: number; fmt?: (v: number) => string }

const StatRow: React.FC<{ stat: StatDef; on: boolean; delay: number; last: boolean }> = ({ stat, on, delay, last }) => {
  const v = useCountUp(stat.value, on, 900);
  const shown = stat.fmt ? stat.fmt(on ? v : 0) : Math.round(v).toLocaleString('en-US');
  return (
    <motion.div
      initial={{ opacity: 0, x: -28 }}
      animate={on ? { opacity: 1, x: 0 } : { opacity: 0, x: -28 }}
      transition={{ duration: 0.45, ease: EASE, delay }}
      style={{
        height: ROW_H,
        margin: '0 22px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottom: last ? 'none' : `1px solid ${hexA(WHITE, 0.55)}`,
        fontFamily: FONT_HEAD,
        fontWeight: 800,
        lineHeight: 1,
        color: WHITE,
      }}
    >
      <span style={{ fontSize: 24, letterSpacing: '0.03em' }}>{stat.label}</span>
      <span style={{ fontSize: 38, fontVariantNumeric: 'tabular-nums' }}>{shown}</span>
    </motion.div>
  );
};

const PlayerCard: React.FC<{ p: any; i: number; stats: StatDef[]; accent: string; step2: boolean; playKey: string; left: number }> = ({ p, i, stats, accent, step2, playKey, left }) => {
  const statsH = STATS_PAD * 2 + stats.length * ROW_H;
  const h = PHOTO_H + NAME_H + statsH;
  const d = i * 0.12; // stagger
  return (
    <motion.div
      key={`c-${playKey}`}
      data-testid="t13-wwcd-card"
      initial={{ clipPath: 'inset(100% 0 0 0)', y: 40 }}
      animate={{ clipPath: 'inset(0% 0 0 0)', y: 0 }}
      transition={{ duration: 0.55, ease: EASE, delay: 0.25 + d }}
      style={{ position: 'absolute', left, top: TOP, width: CARD_W, height: h, filter: 'drop-shadow(0 14px 26px rgba(0,0,0,.45))' }}
    >
      <div style={{ position: 'absolute', inset: 0, clipPath: clip, overflow: 'hidden' }}>
        {/* photo */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: PHOTO_H, background: WHITE, overflow: 'hidden' }}>
          <Photo url={p.picUrl} on={step2} delay={(STEP2 + d) * 1000} style={{ position: 'absolute', left: 10, right: 10, bottom: 0, width: CARD_W - 20, height: PHOTO_H - 10, filter: 'none' }} />
        </div>
        {/* name bar */}
        <motion.div
          initial={{ clipPath: 'inset(0 100% 0 0)' }}
          animate={step2 ? { clipPath: 'inset(0 0% 0 0)' } : { clipPath: 'inset(0 100% 0 0)' }}
          transition={{ duration: 0.45, ease: EASE, delay: 0.1 + d }}
          style={{ position: 'absolute', left: 0, right: 0, top: PHOTO_H, height: NAME_H, background: NAME_BG, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 28, color: '#1A1530', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: CARD_W - 24 }}>
            {String(p.playerName || '').toUpperCase()}
          </span>
        </motion.div>
        {/* stats */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: PHOTO_H + NAME_H, bottom: 0, background: STATS_BG, boxShadow: `inset 0 0 0 1px ${hexA(WHITE, 0.08)}`, paddingTop: STATS_PAD }}>
          {stats.map((s, k) => (
            <StatRow key={s.label} stat={s} on={step2} delay={0.25 + d + k * 0.08} last={k === stats.length - 1} />
          ))}
        </div>
        {/* step 1: the accent slab that lifts off in step 2 */}
        <motion.div
          data-slab="1"
          initial={{ scaleY: 1 }}
          animate={step2 ? { scaleY: 0 } : { scaleY: 1 }}
          transition={{ duration: 0.55, ease: [0.7, 0, 0.2, 1], delay: d }}
          style={{
            position: 'absolute',
            inset: 0,
            transformOrigin: 'top',
            zIndex: 5,
            background: `linear-gradient(160deg, ${mix(accent, '#FFFFFF', 0.35)} 0%, ${accent} 45%, ${mix(accent, '#000000', 0.45)} 100%)`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 150, lineHeight: 1, color: hexA(WHITE, 0.16) }}>{i + 1}</span>
        </motion.div>
      </div>
    </motion.div>
  );
};

const WwcdStats: React.FC<Props> = ({ tournament, round, match, matchData }) => {
  const pal = usePal(tournament);
  const manual = manualMode(round);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);
  const winners = useMemo(() => computeMatchStandings(matchData as any).filter((t: any) => t.wwcd), [matchData]);
  const demoTeam = useMemo(() => {
    const t = demoTeams(1)[0];
    t.teamName = 'WYLD FANGS';
    t.players = t.players.map((p: any, i: number) => ({
      ...p,
      killNum: [6, 2, 9, 2][i],
      knockouts: [5, 1, 10, 4][i],
      damage: [812, 344, 1275, 402][i],
      assists: [2, 3, 1, 4][i],
      headShotNum: [3, 0, 5, 1][i],
      survivalTime: [1712, 1688, 1735, 1540][i],
    }));
    return t;
  }, []);
  const team: any = winners[0] ?? (demo ? demoTeam : undefined);
  const players: any[] = (team?.players || []).slice(0, 4);
  const playKey = `${run}-${team?._id ?? team?.teamId ?? ''}`;
  const head = useAfter(100, playKey);
  const step2 = useAfter(STEP2 * 1000, playKey);
  const matchNo = match?.matchNo ?? match?._matchNo;
  const teamKills = players.reduce((s, p) => s + num(p.killNum), 0);
  const accent = pal.gold;
  const gold = tournament?.secondaryColor || GOLD_B;

  const statsFor = (p: any): StatDef[] =>
    manual
      ? [
          { label: 'FINISHES', value: num(p.killNum) },
          { label: 'KILL SHARE', value: teamKills > 0 ? (num(p.killNum) / teamKills) * 100 : 0, fmt: (v) => `${Math.round(v)}%` },
        ]
      : [
          { label: 'FINISHES', value: num(p.killNum) },
          { label: 'KNOCKS', value: num(p.knockouts) },
          { label: 'DAMAGE', value: num(p.damage) },
          { label: 'ASSISTS', value: num(p.assists) },
          { label: 'HEADSHOTS', value: num(p.headShotNum) },
          { label: 'SURVIVED', value: num(p.survivalTime), fmt: mmss },
        ];

  const totalW = players.length * CARD_W + Math.max(0, players.length - 1) * GAP;
  const left0 = (1920 - totalW) / 2;
  const cardH = PHOTO_H + NAME_H + STATS_PAD * 2 + (manual ? 2 : 6) * ROW_H;
  const nameTop = Math.min(1080 - 190, TOP + cardH + 20);
  const teamName = String(team?.teamName || team?.teamTag || '').toUpperCase();

  return (
    <div data-testid="t13-wwcd-root" style={{ width: 1920, height: 1080, position: 'relative', overflow: 'visible', fontFamily: FONT, color: WHITE, background: 'transparent' }}>
      {tournament?.torLogo && (
        <img src={cdnImg(tournament.torLogo, 'torLogo')} alt="" style={{ position: 'absolute', right: 48, top: 34, height: 70, maxWidth: 240, objectFit: 'contain', zIndex: 5 }} />
      )}
      {!team ? (
        <NoData text="WAITING FOR THE WINNER" pal={pal} />
      ) : (
        <>
          {/* title */}
          <motion.div
            key={`h-${playKey}`}
            initial={{ opacity: 0, y: -30 }}
            animate={head ? { opacity: 1, y: 0 } : { opacity: 0, y: -30 }}
            transition={{ duration: 0.55, ease: EASE }}
            style={{ position: 'absolute', left: 0, right: 0, top: 78, textAlign: 'center', fontFamily: FONT_HEAD, fontWeight: 800, lineHeight: 1 }}
          >
            <div style={{ fontSize: 96, color: WHITE, textShadow: '0 6px 24px rgba(0,0,0,.45)' }}>WWCD TEAM STATS</div>
            <motion.div
              initial={{ clipPath: 'inset(0 50% 0 50%)' }}
              animate={head ? { clipPath: 'inset(0 0% 0 0%)' } : { clipPath: 'inset(0 50% 0 50%)' }}
              transition={{ duration: 0.5, ease: EASE, delay: 0.25 }}
              style={{ marginTop: 10, fontSize: 36, color: hexA(WHITE, 0.6), letterSpacing: '0.04em' }}
            >
              {matchNo != null ? `MATCH ${matchNo}` : String(round?.roundName || '').toUpperCase()}
            </motion.div>
          </motion.div>

          {/* player cards */}
          {players.map((p, i) => (
            <PlayerCard key={`p-${playKey}-${p._id ?? i}`} p={p} i={i} stats={statsFor(p)} accent={accent} step2={step2} playKey={playKey} left={left0 + i * (CARD_W + GAP)} />
          ))}

          {/* team name + logo, bottom right */}
          <div style={{ position: 'absolute', right: 120, top: nameTop, height: 130, display: 'flex', alignItems: 'center', gap: 40 }}>
            <motion.div
              key={`n-${playKey}`}
              data-testid="t13-wwcd-team"
              initial={{ clipPath: 'inset(0 0 0 100%)', x: 30 }}
              animate={step2 ? { clipPath: 'inset(0 0 0 0%)', x: 0 } : { clipPath: 'inset(0 0 0 100%)', x: 30 }}
              transition={{ duration: 0.6, ease: EASE, delay: 0.55 }}
              style={{
                fontFamily: FONT_HEAD,
                fontWeight: 800,
                fontSize: 96,
                lineHeight: 1,
                whiteSpace: 'nowrap',
                maxWidth: 1100,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                background: `linear-gradient(180deg, ${GOLD_A} 0%, ${gold} 60%, ${mix(gold, '#000000', 0.2)} 100%)`,
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                color: 'transparent',
                filter: 'drop-shadow(0 4px 14px rgba(0,0,0,.45))',
              }}
            >
              {teamName}
            </motion.div>
            <motion.div
              key={`l-${playKey}`}
              initial={{ rotateY: 90, opacity: 0 }}
              animate={step2 ? { rotateY: 0, opacity: 1 } : { rotateY: 90, opacity: 0 }}
              transition={{ duration: 0.55, ease: EASE, delay: 0.75 }}
              style={{ width: 130, height: 130, background: WHITE, clipPath: `polygon(0 0, calc(100% - 18px) 0, 100% 18px, 100% 100%, 0 100%)`, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14, boxSizing: 'border-box', boxShadow: '0 10px 24px rgba(0,0,0,.4)' }}
            >
              <TeamLogo logo={team.teamLogo} flag={team.teamFlag} fallback="/def_logo.png" alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
            </motion.div>
          </div>
        </>
      )}
      <button type="button" onClick={() => { setDemo(true); setRun((r) => r + 1); }} style={previewBtn(20, 1100)}>▶ PREVIEW WWCD STATS</button>
    </div>
  );
};

export default WwcdStats;
