// THEME2 ALERTS — team elimination in TWO lightning steps, centre screen.
// NOTE: no socket here — PublicThemeRenderer owns the single connection and
// passes matchData / deadTeamList down. "Who just died" = a new teamId in
// deadTeamList; "who did it" = the game's killfeed through the desktop relay
// (shared useEliminationCredit, same source as Theme10).
//
//   opening — lightning cracks burst from the centre, flash + shockwave,
//             the polygon ELIMINATED band snaps open.
//   step 1  — WHO KILLED WHO:  ⬡ KILLER ─ϟϟϟ─▶ ⬡ VICTIM (struck, drains grey)
//             tag boxes under both hexes, "BY PLAYER" box in the middle.
//             Zone death: zone mark + "ZONE". Killfeed unreadable: skipped.
//   step 2  — a second bolt strikes the band (flash + shake) and the card
//             turns into the TEAM POINTS: ⬡ victim · name plate ·
//             [RANK] [ELIMS] [PLACE] [TOTAL PTS] polygon boxes.
//   exit    — hexes/boxes fold, band closes, cracks pull back, light pinch.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { toAlertTeam, type AlertTeamView, type DeadTeamListEntry, type MatchData } from '../../shared/hooks/unsortteams';
import { useEliminationCredit, type EliminationCredit } from '../../shared/hooks/eliminationCredit';
import { TeamLogo } from '../../shared/components/TeamLogo';

interface Tournament {
  _id?: string;
  tournamentName?: string;
  primaryColor?: string;
  secondaryColor?: string;
}

interface AlertsProps {
  tournament: Tournament;
  round?: any;
  match?: any;
  matchData?: MatchData | null;
  deadTeamList?: DeadTeamListEntry[];
}

/* ---------------- timing (ms) ---------------- */
const STEP1_MS = 3400; //       who killed who (from the alert's start)
const STEP2_MS = 4400; //       team points
const POINTS_ONLY_MS = 6000; // no killfeed → points step alone
const SWAP_OUT_MS = 260; //     step-1 content folds away before the 2nd strike
const OUT_ANIM_MS = 950; //     CSS exit sequence (.el-out)
const EXIT_ANIM_MS = 200; //    final fade
const GAP_MS = 250; //          between two alerts

/* ---------------- visual language ---------------- */
const INK = '#0d0f13';
const DEF_LOGO = '/def_logo.png';
const W = 1920;
const H = 1080;
const CX = W / 2;
const CY = H / 2;
const CARD_W = 1100;
const CARD_H = 400;
const HEX = 180;
const HEX_X = 110; // hex inset from the card's left / right edge
const HEX_Y = 120;

// polygon boxes
const POLY_BAND = 'polygon(48px 0, calc(100% - 48px) 0, 100% 50%, calc(100% - 48px) 100%, 48px 100%, 0 50%)';
const POLY_PLATE = 'polygon(26px 0, calc(100% - 26px) 0, 100% 50%, calc(100% - 26px) 100%, 26px 100%, 0 50%)';
const POLY_BOX = 'polygon(18px 0, calc(100% - 18px) 0, 100% 18px, 100% calc(100% - 18px), calc(100% - 18px) 100%, 18px 100%, 0 calc(100% - 18px), 0 18px)';
const POLY_BOX_IN = 'polygon(16px 0, calc(100% - 16px) 0, 100% 16px, 100% calc(100% - 16px), calc(100% - 16px) 100%, 16px 100%, 0 calc(100% - 16px), 0 16px)';
const POLY_HEX = 'polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)';

const withAlpha = (color: string, alpha: number) => {
  const hex = color.trim().replace('#', '');
  const full =
    hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex.length === 6 ? hex : null;
  if (!full || /[^0-9a-f]/i.test(full)) return color;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

const sizeFor = (text: string, base: number, steps: [number, number][]) => {
  for (const [len, size] of steps) if (text.length > len) return size;
  return base;
};

const Skull: React.FC<{ size?: number; color: string }> = ({ size = 18, color }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    <path
      d="M12 2C6.9 2 3 5.6 3 10.4c0 2.7 1.3 4.6 3 5.8V19a1 1 0 0 0 1 1h2v-2h2v2h2v-2h2v2h2a1 1 0 0 0 1-1v-2.8c1.7-1.2 3-3.1 3-5.8C21 5.6 17.1 2 12 2Zm-3.5 11a2 2 0 1 1 0-4 2 2 0 0 1 0 4Zm7 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z"
      fill={color}
    />
  </svg>
);

const ZoneMark = () => (
  <svg width="100%" height="100%" viewBox="0 0 100 100" aria-hidden>
    <circle cx="50" cy="50" r="40" fill="rgba(59,139,255,.25)" stroke="#3B8BFF" strokeWidth="6" />
    <circle cx="50" cy="50" r="22" fill="none" stroke="#fff" strokeWidth="4" strokeDasharray="8 6" />
  </svg>
);

// ─────────────────────────────────────────────
// Lightning — seeded per alert so every elimination cracks differently.
// ─────────────────────────────────────────────
const mulberry32 = (seed: number) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

interface Crack { points: string; main: boolean; delay: number }

const jagged = (rng: () => number, x: number, y: number, angle: number, length: number, segments: number, jitter: number) => {
  const pts: [number, number][] = [[x, y]];
  const step = length / segments;
  for (let i = 0; i < segments; i++) {
    const a = angle + (rng() - 0.5) * jitter;
    x += Math.cos(a) * step * (0.7 + rng() * 0.6);
    y += Math.sin(a) * step * (0.7 + rng() * 0.6);
    pts.push([Math.round(x), Math.round(y)]);
  }
  return pts;
};

const buildCracks = (seed: number): Crack[] => {
  const rng = mulberry32(seed * 9973 + 17);
  const out: Crack[] = [];
  const dirs = [0, 180, -22, 22, 158, 202, -62, 118, 62, 242];
  dirs.forEach((deg, i) => {
    const ang = ((deg + (rng() - 0.5) * 12) * Math.PI) / 180;
    const steep = Math.abs(Math.sin(ang)) > 0.6;
    const len = steep ? 320 + rng() * 160 : 620 + rng() * 380;
    const pts = jagged(rng, CX, CY, ang, len, steep ? 7 : 11, 1.1);
    const d0 = 0.04 * i;
    out.push({ points: pts.map((p) => p.join(',')).join(' '), main: true, delay: d0 });
    const branches = 1 + Math.round(rng());
    for (let b = 0; b < branches; b++) {
      const at = 3 + Math.floor(rng() * (pts.length - 4));
      const [bx, by] = pts[Math.min(at, pts.length - 1)];
      const bang = ang + (rng() > 0.5 ? 1 : -1) * (0.5 + rng() * 0.6);
      const bpts = jagged(rng, bx, by, bang, 120 + rng() * 170, 5, 1.3);
      out.push({ points: bpts.map((p) => p.join(',')).join(' '), main: false, delay: d0 + 0.18 + (at / pts.length) * 0.25 });
    }
  });
  return out;
};

/** A horizontal bolt between two points (killer → victim). */
const buildLink = (seed: number, len: number, mid: number) => {
  const rng = mulberry32(seed * 31 + 5);
  const pts: string[] = [`0,${mid}`];
  const n = 9;
  for (let i = 1; i < n; i++) pts.push(`${Math.round((len * i) / n)},${Math.round(mid + (rng() - 0.5) * 46)}`);
  pts.push(`${len},${mid}`);
  return pts.join(' ');
};

/** A vertical bolt from above the card down onto the band (the 2nd strike). */
const buildStrike = (seed: number, fromY: number, toY: number, x: number) => {
  const rng = mulberry32(seed * 57 + 11);
  const pts: string[] = [`${Math.round(x + (rng() - 0.5) * 160)},${fromY}`];
  const n = 8;
  for (let i = 1; i < n; i++) {
    const y = fromY + ((toY - fromY) * i) / n;
    pts.push(`${Math.round(x + (rng() - 0.5) * 120 * (1 - i / n))},${Math.round(y)}`);
  }
  pts.push(`${x},${toY}`);
  return pts.join(' ');
};

// ─────────────────────────────────────────────
// Pieces
// ─────────────────────────────────────────────
const Hex: React.FC<{
  left?: number; right?: number; delay: number; primary: string; secondary: string;
  drain?: number | null; // seconds: get struck and drain grey at this delay; null = stay in colour
  grey?: boolean; children: React.ReactNode;
}> = ({ left, right, delay, primary, secondary, drain = null, grey = false, children }) => (
  <div
    className="absolute el-hex"
    style={{
      left, right, top: HEX_Y, width: HEX, height: HEX, zIndex: 10,
      clipPath: POLY_HEX,
      background: `linear-gradient(120deg, ${primary} 0%, ${secondary} 100%)`,
      animation: `el-hexin .55s ${delay}s cubic-bezier(.2,.9,.25,1) both`,
    }}
  >
    <div
      className="absolute inset-[7px] overflow-hidden"
      style={{
        clipPath: POLY_HEX,
        background: `radial-gradient(ellipse 80% 70% at 50% 0%, ${withAlpha(primary, 0.8)} 0%, transparent 70%),
                     linear-gradient(165deg, #06070b 0%, ${withAlpha(secondary, 0.95)} 60%, ${primary} 160%)`,
      }}
    >
      {drain != null && (
        <svg
          className="absolute inset-0 w-full h-full"
          viewBox="0 0 166 166"
          preserveAspectRatio="none"
          style={{ opacity: 0, animation: `el-strike 1.3s ${drain}s linear both` }}
          aria-hidden
        >
          <path d="M104 0 L86 46 L100 51 L72 103 L86 108 L62 166" fill="none" stroke={primary} strokeWidth="8" filter="url(#el-crack-glow)" />
          <path d="M104 0 L86 46 L100 51 L72 103 L86 108 L62 166" fill="none" stroke="#fff" strokeWidth="2.4" />
        </svg>
      )}
      <div
        className="absolute inset-[30px] flex items-center justify-center"
        style={
          drain != null
            ? { animation: `el-logo 1.6s ${drain}s ease-out both` }
            : grey
              ? { filter: 'grayscale(1) brightness(.85)' }
              : undefined
        }
      >
        {children}
      </div>
    </div>
  </div>
);

/** Polygon box with a theme-colour outline. `fill` = solid theme fill. */
const StatBox: React.FC<{ label: string; value: React.ReactNode; delay: number; primary: string; secondary: string; fill?: boolean }> = ({
  label, value, delay, primary, secondary, fill,
}) => (
  <div
    className="relative flex-1 el-up"
    style={{ clipPath: POLY_BOX, background: `linear-gradient(160deg, ${primary} 0%, ${secondary} 100%)`, animation: `el-boxin .45s ${delay}s cubic-bezier(.2,.9,.25,1) both` }}
  >
    <div
      className="absolute inset-[3px] flex flex-col items-center justify-center"
      style={{
        clipPath: POLY_BOX_IN,
        background: fill
          ? `linear-gradient(160deg, ${primary} 0%, ${withAlpha(primary, 0.75)} 55%, ${secondary} 140%)`
          : `linear-gradient(180deg, ${withAlpha(primary, 0.22)} 0%, ${INK} 55%)`,
      }}
    >
      <span className="font-[Righteous] text-[1rem] tracking-[0.18em] leading-none" style={{ color: fill ? '#fff' : primary }}>
        {label}
      </span>
      <span className="font-bebas text-[4.2rem] leading-none pt-[6px] text-white" style={{ textShadow: '0 3px 0 rgba(0,0,0,.35)' }}>
        {value}
      </span>
    </div>
  </div>
);

// ─────────────────────────────────────────────
// The card (presentation only — exported for tests / screenshots)
// ─────────────────────────────────────────────
export type T2AlertPhase = 'killer' | 'points';

export interface T2AlertCardData {
  key: number;
  team: AlertTeamView;
  credit: EliminationCredit | null;
}

export function AlertCard({
  card, phase, swapped, swapOut, leaving, holdMs, primary, secondary,
}: {
  card: T2AlertCardData; phase: T2AlertPhase; swapped: boolean; swapOut: boolean; leaving: boolean;
  holdMs: number; primary: string; secondary: string;
}) {
  const { team, credit } = card;
  const cracks = useMemo(() => buildCracks(card.key), [card.key]);
  const linkLen = CARD_W - 2 * (HEX_X + HEX) - 40;
  const link = useMemo(() => buildLink(card.key, linkLen, 60), [card.key, linkLen]);
  const strike = useMemo(() => buildStrike(card.key, 0, 470, CARD_W / 2), [card.key]);

  const themeGrad = `linear-gradient(120deg, ${primary} 0%, ${secondary} 100%)`;
  const victimTag = (team.teamTag || team.teamName || '').toUpperCase();
  const victimName = (team.teamName || team.teamTag || '').toUpperCase();
  const killerTag = credit?.kind === 'team' ? (credit.teamTag || credit.teamName || '').toUpperCase() : 'ZONE';
  const by = credit?.kind === 'team' && credit.playerName ? credit.playerName.toUpperCase() : '';
  const kills = team.totalKills ?? 0;
  const place = team.placePoints ?? 0;
  const total = kills + place;

  // step delays: the first step waits for the crack burst; after the swap, quick
  const b = swapped ? 0.18 : 0.55;

  const victimLogo = (
    <TeamLogo logo={team.teamLogo} flag={team.teamFlag} fallback={DEF_LOGO} alt="" className="object-contain w-full h-full drop-shadow-[0_8px_14px_rgba(0,0,0,0.55)]" />
  );

  return (
    <div className={`absolute inset-0 ${leaving ? 'el-out' : ''}`}>
      {/* soft centre vignette so the alert reads over gameplay */}
      <div
        className="absolute inset-0 el-vig"
        style={{ background: 'radial-gradient(ellipse 60% 48% at 50% 50%, rgba(6,7,11,0.6) 0%, transparent 75%)', animation: 'el-vignette .5s ease-out both' }}
      />

      {/* ═══════════ OPENING: LIGHTNING CRACKS ═══════════ */}
      <svg className="absolute inset-0" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden>
        <defs>
          <filter id="el-crack-glow" x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>
        <g className="el-cracks" style={{ animation: 'el-crackin .1s linear both, el-crackidle 3.2s 1.3s linear infinite' }}>
          <g filter="url(#el-crack-glow)">
            {cracks.map((c, i) => (
              <polyline
                key={`g${i}`} points={c.points} pathLength={1} fill="none" stroke={primary}
                strokeWidth={c.main ? 12 : 7} strokeLinejoin="miter" strokeLinecap="round" strokeDasharray="1" className="el-crack"
                style={{ strokeDashoffset: 1, animation: `el-draw .42s ${c.delay}s cubic-bezier(.3,.7,.3,1) both`, ['--d' as any]: `${c.delay}s` } as React.CSSProperties}
              />
            ))}
          </g>
          {cracks.map((c, i) => (
            <polyline
              key={`c${i}`} points={c.points} pathLength={1} fill="none" stroke="#ffffff"
              strokeWidth={c.main ? 3 : 1.6} strokeLinejoin="miter" strokeLinecap="round" strokeDasharray="1" className="el-crack"
              style={{ strokeDashoffset: 1, animation: `el-draw .42s ${c.delay}s cubic-bezier(.3,.7,.3,1) both`, ['--d' as any]: `${c.delay}s` } as React.CSSProperties}
            />
          ))}
        </g>
      </svg>

      {/* impact flash + shockwave ring */}
      <div
        className="absolute inset-0"
        style={{ background: `radial-gradient(circle at 50% 50%, #ffffff 0%, ${withAlpha(primary, 0.6)} 18%, transparent 45%)`, opacity: 0, animation: 'el-flash .6s ease-out both' }}
      />
      <div
        className="absolute left-1/2 top-1/2 w-[1200px] h-[1200px] rounded-full"
        style={{
          border: `6px solid ${withAlpha(primary, 0.8)}`,
          boxShadow: `0 0 40px ${withAlpha(primary, 0.8)}, inset 0 0 40px ${withAlpha(primary, 0.6)}`,
          opacity: 0, animation: 'el-ring .7s .1s ease-out both',
        }}
      />

      {/* exit: ring collapses into the centre, then a pinch of light */}
      <div
        className="absolute left-1/2 top-1/2 w-[1300px] h-[1300px] rounded-full el-implode"
        style={{
          border: `5px solid ${withAlpha(primary, 0.85)}`,
          boxShadow: `0 0 40px ${withAlpha(primary, 0.8)}, inset 0 0 40px ${withAlpha(primary, 0.6)}`,
          opacity: 0, transform: 'translate(-50%,-50%)',
        }}
      />
      <div
        className="absolute inset-0 el-pinch"
        style={{ background: `radial-gradient(circle at 50% 50%, #ffffff 0%, ${withAlpha(primary, 0.7)} 6%, transparent 16%)`, opacity: 0 }}
      />

      {/* ═══════════ CENTRE CARD ═══════════ */}
      <div className="absolute" style={{ left: CX - CARD_W / 2, top: CY - CARD_H / 2, width: CARD_W, height: CARD_H }}>
        <div
          key={swapped ? 'shake2' : 'shake1'}
          className="relative w-full h-full"
          style={{ animation: swapped ? 'el-shake .4s ease-out both' : 'el-shake .4s .45s ease-out both' }}
        >
          <div className="relative w-full h-full" style={{ animation: 'el-glow 2.6s 1.2s ease-in-out infinite' }}>
            {/* ── ELIMINATED band (stays through both steps) ── */}
            {/* the open/close clip runs on this wrapper so it never replaces the polygon below */}
            <div
              className="absolute left-[150px] right-[150px] top-0 h-[100px] el-band"
              style={{ animation: 'el-band .45s .45s cubic-bezier(.2,.9,.25,1) both' }}
            >
             <div className="absolute inset-0 overflow-hidden" style={{ background: themeGrad, clipPath: POLY_BAND }}>
              <div className="absolute inset-[4px] overflow-hidden" style={{ background: INK, clipPath: POLY_BAND }}>
                <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse 60% 120% at 50% 100%, ${withAlpha(primary, 0.55)} 0%, transparent 70%)` }} />
                <div className="absolute inset-0 opacity-[0.08]" style={{ background: 'repeating-linear-gradient(-60deg, #fff 0 2px, transparent 2px 22px)' }} />
                <div className="relative h-full flex items-center justify-center gap-[24px]">
                  <Skull size={42} color={primary} />
                  <span
                    className="font-bebas text-[6rem] leading-none pt-[10px] text-white el-word"
                    style={{ textShadow: `0 0 18px ${withAlpha(primary, 0.9)}, 0 0 4px #fff`, animation: 'el-letters .6s .55s cubic-bezier(.2,.9,.25,1) both' }}
                  >
                    ELIMINATED
                  </span>
                  <Skull size={42} color={primary} />
                </div>
                <div
                  key={swapped ? 'sw2' : 'sw1'}
                  className="absolute top-0 bottom-0 w-[110px]"
                  style={{
                    background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.35), transparent)',
                    transform: 'translateX(-200%) skewX(-22deg)',
                    animation: `el-sweep 1.2s ${swapped ? 0.1 : 1.1}s ease-in-out both`,
                  }}
                />
              </div>
             </div>
            </div>

            {/* electric line under the band */}
            <div
              className="absolute left-[200px] right-[200px] top-[104px] h-[4px] el-line"
              style={{
                backgroundColor: primary,
                backgroundImage: 'linear-gradient(90deg, transparent 0 40%, #ffffff 50%, transparent 60% 100%)',
                backgroundSize: '200% 100%',
                animation: 'el-run 3s linear infinite, el-band .45s .45s cubic-bezier(.2,.9,.25,1) both',
                boxShadow: `0 0 12px ${withAlpha(primary, 0.9)}`,
              }}
            />

            {/* ═══ STEP 1 — WHO KILLED WHO ═══ */}
            {phase === 'killer' && (
              <div key="step1" className={`absolute inset-0 ${swapOut ? 'el-swapout' : ''}`}>
                {/* killer */}
                <Hex left={HEX_X} delay={b} primary={primary} secondary={secondary}>
                  {credit?.kind === 'team' ? (
                    <TeamLogo logo={credit.teamLogo} flag={credit.teamFlag} fallback={DEF_LOGO} alt="" className="object-contain w-full h-full drop-shadow-[0_8px_14px_rgba(0,0,0,0.55)]" />
                  ) : (
                    <ZoneMark />
                  )}
                </Hex>

                {/* the bolt killer → victim, with ▸▸▸ riding it */}
                <svg
                  className="absolute el-bolt"
                  style={{ left: HEX_X + HEX + 20, top: HEX_Y + HEX / 2 - 60, overflow: 'visible' }}
                  width={linkLen} height={120} viewBox={`0 0 ${linkLen} 120`} aria-hidden
                >
                  <polyline
                    points={link} pathLength={1} fill="none" stroke={primary} strokeWidth={12} strokeDasharray="1"
                    filter="url(#el-crack-glow)"
                    style={{ strokeDashoffset: 1, animation: `el-draw .32s ${b + 0.4}s cubic-bezier(.3,.7,.3,1) both, el-linkidle 1.8s ${b + 1}s linear infinite` }}
                  />
                  <polyline
                    points={link} pathLength={1} fill="none" stroke="#fff" strokeWidth={3} strokeDasharray="1"
                    style={{ strokeDashoffset: 1, animation: `el-draw .32s ${b + 0.4}s cubic-bezier(.3,.7,.3,1) both` }}
                  />
                </svg>
                <div
                  className="absolute flex items-center justify-center gap-[6px]"
                  style={{ left: HEX_X + HEX + 20, width: linkLen, top: HEX_Y + HEX / 2 + 30, height: 30, animation: `el-fadein .3s ${b + 0.6}s ease-out both` }}
                >
                  {[0, 1, 2].map((i) => (
                    <svg key={i} width="20" height="24" viewBox="0 0 18 22" className="el-arrow" style={{ animationDelay: `${i * 0.14}s` }} aria-hidden>
                      <path d="M0 0 L18 11 L0 22 L5 11 Z" fill={primary} />
                    </svg>
                  ))}
                </div>

                {/* victim — struck when the bolt lands */}
                <Hex right={HEX_X} delay={b + 0.1} drain={b + 0.7} primary={primary} secondary={secondary}>
                  {victimLogo}
                </Hex>

                {/* tag boxes */}
                <div
                  className="absolute h-[58px] flex items-center justify-center px-[30px] el-plate origin-top"
                  style={{ left: HEX_X + HEX / 2 - 140, width: 280, top: 312, clipPath: POLY_PLATE, background: themeGrad, animation: `el-plate .4s ${b + 0.45}s cubic-bezier(.2,.9,.25,1) both` }}
                >
                  <span className="font-bebas leading-none pt-[6px] text-white truncate" style={{ fontSize: sizeFor(killerTag, 46, [[14, 30], [9, 38]]) }}>{killerTag}</span>
                </div>
                <div
                  className="absolute h-[58px] flex items-center justify-center px-[30px] el-plate origin-top"
                  style={{ right: HEX_X + HEX / 2 - 140, width: 280, top: 312, clipPath: POLY_PLATE, background: 'linear-gradient(90deg, #ffffff 0%, #e4e7ec 100%)', animation: `el-plate .4s ${b + 0.55}s cubic-bezier(.2,.9,.25,1) both` }}
                >
                  <span className="font-bebas leading-none pt-[6px] truncate" style={{ color: INK, fontSize: sizeFor(victimTag, 46, [[14, 30], [9, 38]]) }}>{victimTag}</span>
                </div>

                {/* the finishing player */}
                {by && (
                  <div
                    className="absolute flex items-center justify-center gap-[10px] px-[28px] el-up"
                    style={{
                      left: (CARD_W - 300) / 2, width: 300, top: 318, height: 48, clipPath: POLY_PLATE,
                      background: INK, boxShadow: `inset 0 0 0 3px ${primary}`, animation: `el-boxin .4s ${b + 0.9}s ease-out both`,
                    }}
                  >
                    <span className="font-[Righteous] text-[0.95rem] tracking-[0.18em] shrink-0" style={{ color: primary }}>BY</span>
                    <span className="font-bebas leading-none pt-[5px] text-white truncate" style={{ fontSize: sizeFor(by, 36, [[16, 24], [11, 30]]) }}>{by}</span>
                  </div>
                )}
              </div>
            )}

            {/* ═══ STEP 2 — TEAM POINTS ═══ */}
            {phase === 'points' && (
              <div key="step2" className="absolute inset-0">
                <Hex left={HEX_X} delay={b} drain={swapped ? null : b + 0.6} grey={swapped} primary={primary} secondary={secondary}>
                  {victimLogo}
                </Hex>

                {/* name plate */}
                <div
                  className="absolute h-[80px] overflow-hidden el-plate origin-top"
                  style={{ left: HEX_X + HEX + 30, right: HEX_X - 20, top: HEX_Y, clipPath: POLY_PLATE, background: 'linear-gradient(90deg, #ffffff 0%, #eef0f3 100%)', animation: `el-plate .42s ${b + 0.12}s cubic-bezier(.2,.9,.25,1) both` }}
                >
                  <div className="absolute inset-0" style={{ background: `linear-gradient(90deg, ${withAlpha(primary, 0.22)} 0%, transparent 45%)` }} />
                  <div className="relative h-full flex items-center px-[44px]">
                    <span className="font-bebas leading-none pt-[8px] truncate" style={{ color: INK, fontSize: sizeFor(victimName, 68, [[24, 40], [17, 52]]) }}>
                      {victimName}
                    </span>
                  </div>
                </div>

                {/* polygon stat boxes */}
                <div className="absolute flex gap-[12px]" style={{ left: HEX_X + HEX + 30, right: HEX_X - 20, top: HEX_Y + 94, height: 118 }}>
                  <StatBox label="RANK" value={team.teamRank > 0 ? `#${team.teamRank}` : '-'} delay={b + 0.25} primary={primary} secondary={secondary} />
                  <StatBox label="ELIMS" value={kills} delay={b + 0.33} primary={primary} secondary={secondary} />
                  <StatBox label="PLACE PTS" value={place} delay={b + 0.41} primary={primary} secondary={secondary} />
                  <StatBox label="TOTAL PTS" value={total} delay={b + 0.49} primary={primary} secondary={secondary} fill />
                </div>

                {/* countdown */}
                <div
                  className="absolute h-[5px] origin-left el-line"
                  style={{ left: HEX_X + HEX + 48, right: HEX_X - 2, top: HEX_Y + 222, background: themeGrad, animation: `el-count ${holdMs}ms linear both` }}
                />
              </div>
            )}
          </div>

          {/* the 2nd strike — bolt from above onto the band + flash */}
          {swapped && phase === 'points' && (
            <>
              <svg
                className="absolute el-bolt" style={{ left: 0, top: -420, overflow: 'visible', opacity: 0, animation: 'el-strike .8s linear both' }}
                width={CARD_W} height={520} viewBox={`0 0 ${CARD_W} 520`} aria-hidden
              >
                <polyline points={strike} fill="none" stroke={primary} strokeWidth={16} strokeLinejoin="miter" filter="url(#el-crack-glow)" />
                <polyline points={strike} fill="none" stroke="#fff" strokeWidth={4} strokeLinejoin="miter" />
              </svg>
              <div
                className="absolute pointer-events-none"
                style={{
                  left: -200, right: -200, top: -200, bottom: -100, opacity: 0,
                  background: `radial-gradient(ellipse 45% 40% at 50% 30%, #ffffff 0%, ${withAlpha(primary, 0.55)} 22%, transparent 60%)`,
                  animation: 'el-flash .55s ease-out both',
                }}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const KEYFRAMES = (primary: string) => `
  @keyframes el-draw    { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
  @keyframes el-crackin { 0% { opacity: 0; } 4% { opacity: 1; } 100% { opacity: 1; } }
  @keyframes el-crackidle {
    0%, 100% { opacity: .38; } 7% { opacity: .9; } 9% { opacity: .3; } 11% { opacity: .75; }
    40% { opacity: .45; } 63% { opacity: .32; } 64% { opacity: .85; } 66% { opacity: .38; }
  }
  @keyframes el-linkidle { 0%, 100% { opacity: 1; } 8% { opacity: .35; } 12% { opacity: 1; } 55% { opacity: .7; } 58% { opacity: 1; } }
  @keyframes el-flash   { 0% { opacity: 0; } 12% { opacity: .9; } 100% { opacity: 0; } }
  @keyframes el-fadein  { from { opacity: 0; } to { opacity: 1; } }
  @keyframes el-ring    { from { transform: translate(-50%,-50%) scale(.1); opacity: .9; } to { transform: translate(-50%,-50%) scale(1); opacity: 0; } }
  @keyframes el-vignette{ from { opacity: 0; } to { opacity: 1; } }
  @keyframes el-band    { from { clip-path: inset(0 50% 0 50%); } to { clip-path: inset(0 0 0 0); } }
  @keyframes el-letters { 0% { letter-spacing: .6em; opacity: 0; filter: blur(6px); } 100% { letter-spacing: .08em; opacity: 1; filter: blur(0); } }
  @keyframes el-hexin   { 0% { transform: scale(1.9) rotate(-8deg); opacity: 0; } 55% { transform: scale(.92) rotate(2deg); opacity: 1; } 100% { transform: none; opacity: 1; } }
  @keyframes el-boxin   { 0% { opacity: 0; transform: translateY(18px) scale(.85); } 100% { opacity: 1; transform: none; } }
  @keyframes el-strike  {
    0% { opacity: 0; } 8% { opacity: 1; } 16% { opacity: .15; } 28% { opacity: 1; }
    45% { opacity: .4; } 60% { opacity: 0; } 100% { opacity: 0; }
  }
  @keyframes el-logo {
    0%   { filter: grayscale(0) brightness(1); transform: none; }
    18%  { filter: grayscale(0) brightness(2.2); transform: translate(-4px, 1px) rotate(-3deg); }
    26%  { transform: translate(4px, -1px) rotate(3deg); }
    34%  { transform: translate(-2px, 0) rotate(-1deg); }
    42%  { transform: none; }
    100% { filter: grayscale(1) brightness(.85); transform: none; }
  }
  @keyframes el-plate   { from { opacity: 0; transform: translateY(-26px) scaleY(.6); } to { opacity: 1; transform: none; } }
  @keyframes el-sweep   { from { transform: translateX(-200%) skewX(-22deg); } to { transform: translateX(1400%) skewX(-22deg); } }
  @keyframes el-count   { from { transform: scaleX(1); } to { transform: scaleX(0); } }
  @keyframes el-run     { from { background-position: 200% 0; } to { background-position: -200% 0; } }
  @keyframes el-arrow   { 0%, 100% { opacity: .35; transform: translateX(0); } 50% { opacity: 1; transform: translateX(6px); } }
  .el-arrow { animation: el-arrow .9s ease-in-out infinite; }
  @keyframes el-glow    {
    0%, 100% { filter: drop-shadow(0 0 8px ${withAlpha(primary, 0.55)}); }
    50%      { filter: drop-shadow(0 0 26px ${withAlpha(primary, 0.95)}); }
  }
  @keyframes el-shake {
    0%, 100% { transform: none; }
    20% { transform: translate(-6px, 3px); }
    40% { transform: translate(5px, -2px); }
    60% { transform: translate(-3px, 1px); }
    80% { transform: translate(2px, 0); }
  }

  /* step 1 → step 2: content folds towards the band before the 2nd strike */
  @keyframes el-swapout { from { opacity: 1; transform: none; filter: brightness(1); } to { opacity: 0; transform: translateY(-30px) scaleY(.4); filter: brightness(2.2); } }
  .el-swapout { animation: el-swapout ${SWAP_OUT_MS}ms cubic-bezier(.5,0,.75,0) both; transform-origin: 50% 0; }

  /* ── EXIT (.el-out) ── */
  @keyframes el-undraw   { from { stroke-dashoffset: 0; } to { stroke-dashoffset: 1; } }
  @keyframes el-crackflare { 0% { opacity: .4; } 18% { opacity: 1; } 100% { opacity: 1; } }
  @keyframes el-hexout   {
    0%   { transform: none; opacity: 1; filter: brightness(1); }
    18%  { transform: scale(1.12) rotate(-4deg); opacity: 1; filter: brightness(2.4); }
    100% { transform: translateY(150px) scale(0) rotate(30deg); opacity: 0; filter: brightness(1); }
  }
  @keyframes el-plateout { from { opacity: 1; transform: none; } to { opacity: 0; transform: translateY(-40px) scaleY(.2); } }
  @keyframes el-wordout  { from { letter-spacing: .08em; opacity: 1; filter: blur(0); } to { letter-spacing: .5em; opacity: 0; filter: blur(8px); } }
  @keyframes el-bandout  { from { clip-path: inset(0 0 0 0); } to { clip-path: inset(0 50% 0 50%); } }
  @keyframes el-implode  { 0% { transform: translate(-50%,-50%) scale(1); opacity: 0; } 20% { opacity: .9; } 100% { transform: translate(-50%,-50%) scale(.05); opacity: 0; } }
  @keyframes el-pinch    { 0% { opacity: 0; } 40% { opacity: .9; } 100% { opacity: 0; } }
  @keyframes el-fadeout  { from { opacity: 1; } to { opacity: 0; } }

  .el-out .el-hex    { animation: el-hexout .55s cubic-bezier(.5,0,.75,0) both !important; }
  .el-out .el-plate  { animation: el-plateout .35s .08s cubic-bezier(.5,0,.75,0) both !important; }
  .el-out .el-up     { animation: el-plateout .35s .12s cubic-bezier(.5,0,.75,0) both !important; }
  .el-out .el-bolt   { animation: el-fadeout .25s ease-in both !important; }
  .el-out .el-word   { animation: el-wordout .35s .2s ease-in both !important; }
  .el-out .el-band   { animation: el-bandout .3s .38s cubic-bezier(.5,0,.75,0) both !important; }
  .el-out .el-line   { animation: el-bandout .3s .38s cubic-bezier(.5,0,.75,0) both !important; }
  .el-out .el-cracks { animation: el-crackflare .9s ease-out both !important; }
  .el-out .el-crack  { animation: el-undraw .38s calc(.3s + var(--d) * .6) cubic-bezier(.5,0,.75,0) both !important; }
  .el-out .el-implode{ animation: el-implode .45s .5s cubic-bezier(.5,0,.75,0) both !important; }
  .el-out .el-pinch  { animation: el-pinch .35s .62s ease-out both !important; }
  .el-out .el-vig    { animation: el-fadeout .5s .45s ease-in both !important; }
`;

// ─────────────────────────────────────────────
// The overlay
// ─────────────────────────────────────────────
type Queued = { entry: DeadTeamListEntry; demo?: T2AlertCardData };

const Alerts: React.FC<AlertsProps> = ({ tournament, matchData, deadTeamList }) => {
  const credits = useEliminationCredit(matchData);
  const resolveRef = useRef(credits.resolve);
  resolveRef.current = credits.resolve;
  const mdRef = useRef(matchData);
  mdRef.current = matchData;

  const [card, setCard] = useState<T2AlertCardData | null>(null);
  const [show, setShow] = useState(false);
  const [phase, setPhase] = useState<T2AlertPhase>('points');
  const [swapped, setSwapped] = useState(false);
  const [swapOut, setSwapOut] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const shownRef = useRef<Set<string>>(new Set());
  const queueRef = useRef<Queued[]>([]);
  const busyRef = useRef(false);
  const genRef = useRef(0); // bumps on a match switch: stale async work stops
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const keyRef = useRef(0);
  const matchIdRef = useRef<string | null>(matchData?._id?.toString() ?? null);
  const pumpRef = useRef<() => void>(() => {});

  const clearTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };
  const later = (ms: number, fn: () => void) => timersRef.current.push(setTimeout(fn, ms));

  /** Plays one alert: [step 1 →] step 2 → exit, then frees the queue. */
  const play = useCallback((c: T2AlertCardData) => {
    clearTimers();
    const twoStep = !!c.credit;
    setCard(c);
    setPhase(twoStep ? 'killer' : 'points');
    setSwapped(false);
    setSwapOut(false);
    setLeaving(false);
    setShow(true);
    let t = POINTS_ONLY_MS;
    if (twoStep) {
      later(STEP1_MS - SWAP_OUT_MS, () => setSwapOut(true));
      later(STEP1_MS, () => { setPhase('points'); setSwapped(true); setSwapOut(false); });
      t = STEP1_MS + STEP2_MS;
    }
    later(t, () => setLeaving(true));
    later(t + OUT_ANIM_MS, () => setShow(false));
    later(t + OUT_ANIM_MS + EXIT_ANIM_MS, () => {
      setCard(null);
      setLeaving(false);
      busyRef.current = false;
      later(GAP_MS, () => pumpRef.current());
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  pumpRef.current = async () => {
    if (busyRef.current) return;
    const next = queueRef.current.shift();
    if (!next) return;
    busyRef.current = true;
    keyRef.current += 1;
    if (next.demo) { play({ ...next.demo, key: keyRef.current }); return; }
    const gen = genRef.current;
    const credit = await resolveRef.current(String(next.entry.teamId));
    if (gen !== genRef.current) return; // match switched meanwhile
    const team = toAlertTeam(next.entry, mdRef.current);
    if (!team) { busyRef.current = false; pumpRef.current(); return; }
    play({ key: keyRef.current, team, credit });
  };

  // New match: forget everything; teams already dead on arrival never alert.
  useEffect(() => {
    const id = matchData?._id?.toString() ?? null;
    if (id === matchIdRef.current) return;
    matchIdRef.current = id;
    genRef.current += 1;
    clearTimers();
    queueRef.current = [];
    busyRef.current = false;
    setShow(false);
    setCard(null);
    setLeaving(false);
    shownRef.current = new Set((deadTeamList || []).map((t) => String(t.teamId)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchData?._id]);

  // The ONLY elimination trigger — a new teamId in deadTeamList. The first
  // list seen (OBS refresh mid-game) is history and never replays.
  const seededRef = useRef(false);
  useEffect(() => {
    if (!deadTeamList) return;
    if (!seededRef.current) {
      seededRef.current = true;
      deadTeamList.forEach((t) => shownRef.current.add(String(t.teamId)));
      return;
    }
    let queued = false;
    for (const entry of deadTeamList) {
      const id = String(entry.teamId);
      if (shownRef.current.has(id)) continue;
      shownRef.current.add(id);
      queueRef.current.push({ entry });
      queued = true;
    }
    if (queued) pumpRef.current();
  }, [deadTeamList]);

  useEffect(() => () => clearTimers(), []);

  // Preview (button sits right of the 1920 frame, so OBS never shows it):
  // killed by a team → killed by the zone → no killfeed.
  const demoIdx = useRef(0);
  const triggerDemo = useCallback(() => {
    const teams = (mdRef.current?.teams || []).filter((t: any) => t.players?.length);
    const a: any = teams[0] || { teamId: 'a', teamTag: 'ALPHA', teamName: 'ALPHA ESPORTS', players: [{ playerName: 'VIPER' }] };
    const v: any = teams[1] || { teamId: 'b', teamTag: 'BRAVO', teamName: 'BRAVO GAMING', players: [] };
    const i = demoIdx.current % 3;
    demoIdx.current += 1;
    const credit: EliminationCredit | null = i === 0
      ? { kind: 'team', teamId: String(a.teamId ?? a._id), teamTag: a.teamTag, teamName: a.teamName, teamLogo: a.teamLogo, teamFlag: a.teamFlag, playerName: a.players?.[0]?.playerName }
      : i === 1 ? { kind: 'zone' } : null;
    queueRef.current.push({
      entry: { teamId: String(v.teamId ?? v._id) },
      demo: {
        key: 0,
        team: {
          _id: String(v._id ?? v.teamId), teamId: String(v.teamId ?? v._id), teamTag: v.teamTag || '', teamName: v.teamName,
          teamLogo: v.teamLogo, teamFlag: v.teamFlag, teamRank: 13, totalKills: 3, placePoints: 1, players: v.players || [],
        },
        credit,
      },
    });
    pumpRef.current();
  }, []);

  if (!matchData) return null;

  const primary = tournament?.primaryColor || '#E10600';
  const secondary = tournament?.secondaryColor || '#111318';

  return (
    <div className="relative pointer-events-none" style={{ width: W, height: H, overflow: 'visible' }}>
      <style>{KEYFRAMES(primary)}</style>
      <div className="absolute inset-0 overflow-hidden">
        <AnimatePresence>
          {show && card && (
            <motion.div
              key={`alert-${card.key}`}
              className="absolute inset-0"
              initial={{ opacity: 1 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: EXIT_ANIM_MS / 1000, ease: [0.22, 1, 0.36, 1] }}
            >
              <AlertCard
                card={card} phase={phase} swapped={swapped} swapOut={swapOut} leaving={leaving}
                holdMs={swapped ? STEP2_MS : POINTS_ONLY_MS} primary={primary} secondary={secondary}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <button
        type="button"
        onClick={triggerDemo}
        style={{
          position: 'absolute', left: W + 20, top: 20, padding: '10px 16px', background: INK, color: '#fff',
          border: `2px solid ${primary}`, fontWeight: 700, fontSize: 18, letterSpacing: '0.1em',
          cursor: 'pointer', whiteSpace: 'nowrap', pointerEvents: 'auto',
        }}
      >
        ▶ PREVIEW ALERT
      </button>
    </div>
  );
};

export default Alerts;
