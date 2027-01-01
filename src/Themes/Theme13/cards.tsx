/* ============================================================================
   THEME13 · player stat cards — the BGIS "TOP PLAYERS" look (reference: the
   user's "top 5.PNG"), shared by MatchFragrs (this match) and OverallFrags
   (all games).
   ----------------------------------------------------------------------------
     PlayerStatCard  white photo box (team logo top-left) · grey name bar ·
                     stats box (accent gradient for the hero #1, dark for the
                     rest), top-left corner cut. Two-step animation:
                       1  rises as a solid accent slab with "#rank" on it
                       2  at STEP2 the slab lifts off upward: photo rises,
                          name bar wipes in, rows slide in and count up
     StatRow         one "LABEL ……… 27:02" line that counts up
     TitleBlock      big white title + grey subtitle, dropping in
     topFiveLeft     x of card i (0 = hero)
   ========================================================================== */
import React from 'react';
import { motion } from 'framer-motion';
import { TeamLogo } from '../shared/components/TeamLogo';
import { WHITE, FONT_HEAD, mix, hexA } from './kit';
import { Photo, useCountUp, EASE } from './screen';

export const CUT = 22;
export const STEP2 = 0.95; // s — when the slabs lift and the content starts
export const STATS_BG = '#150F2E';
export const NAME_BG = '#E4E4E8';
export const clip = `polygon(${CUT}px 0, 100% 0, 100% 100%, 0 100%, 0 ${CUT}px)`;

export interface CardGeom { top: number; w: number; photo: number; name: number; row: number; label: number; value: number; nameSize: number }
export const HERO: CardGeom & { left: number } = { left: 46, top: 184, w: 452, photo: 395, name: 66, row: 88, label: 28, value: 54, nameSize: 40 };
export const CARD: CardGeom & { left: number; gap: number } = { left: 541, top: 326, w: 298, gap: 42, photo: 300, name: 56, row: 68, label: 23, value: 40, nameSize: 29 };
const PAD = 10;

export const topFiveLeft = (i: number): number => (i === 0 ? HERO.left : CARD.left + (i - 1) * (CARD.w + CARD.gap));

export function mmss(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export interface StatDef { label: string; value: number; fmt?: (v: number) => string }

export interface CardPlayer {
  key: string;
  playerName: string;
  picUrl?: string;
  teamLogo?: string;
  teamFlag?: string;
}

export const StatRow: React.FC<{ stat: StatDef; on: boolean; delay: number; last: boolean; h: number; label: number; value: number }> = ({ stat, on, delay, last, h, label, value }) => {
  const v = useCountUp(stat.value, on, 900);
  const shown = stat.fmt ? stat.fmt(on ? v : 0) : String(Math.round(v));
  return (
    <motion.div
      initial={{ opacity: 0, x: -28 }}
      animate={on ? { opacity: 1, x: 0 } : { opacity: 0, x: -28 }}
      transition={{ duration: 0.45, ease: EASE, delay }}
      style={{
        height: h,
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
      <span style={{ fontSize: label, letterSpacing: '0.03em' }}>{stat.label}</span>
      <span style={{ fontSize: value, fontVariantNumeric: 'tabular-nums' }}>{shown}</span>
    </motion.div>
  );
};

export const PlayerStatCard: React.FC<{
  f: CardPlayer; rank: number; stats: StatDef[]; accent: string; step2: boolean; hero: boolean; left: number; order: number;
  /** override row height (more rows → slimmer rows) */
  rowH?: number;
}> = ({ f, rank, stats, accent, step2, hero, left, order, rowH }) => {
  const g = hero ? HERO : CARD;
  const row = rowH ?? g.row;
  const statsH = PAD * 2 + stats.length * row;
  const h = g.photo + g.name + statsH;
  const d = order * 0.12; // #1 first, then #2…#5
  return (
    <motion.div
      data-testid={hero ? 't13-frag-hero' : 't13-frag-card'}
      initial={{ clipPath: 'inset(100% 0 0 0)', y: 40 }}
      animate={{ clipPath: 'inset(0% 0 0 0)', y: 0 }}
      transition={{ duration: 0.55, ease: EASE, delay: 0.25 + d }}
      style={{ position: 'absolute', left, top: g.top, width: g.w, height: h, filter: 'drop-shadow(0 14px 26px rgba(0,0,0,.45))' }}
    >
      <div style={{ position: 'absolute', inset: 0, clipPath: clip, overflow: 'hidden' }}>
        {/* photo + team logo */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: g.photo, background: WHITE, overflow: 'hidden' }}>
          <Photo url={f.picUrl} on={step2} delay={(STEP2 + d) * 1000} style={{ position: 'absolute', left: 10, right: 10, bottom: 0, width: g.w - 20, height: g.photo - 12, filter: 'none' }} />
          <motion.div
            initial={{ opacity: 0, x: -12 }}
            animate={step2 ? { opacity: 1, x: 0 } : { opacity: 0, x: -12 }}
            transition={{ duration: 0.4, ease: EASE, delay: 0.35 + d }}
            style={{ position: 'absolute', left: hero ? 22 : 14, top: hero ? 26 : 18, width: hero ? 80 : 56, height: hero ? 48 : 34, zIndex: 2 }}
          >
            <TeamLogo logo={f.teamLogo} flag={f.teamFlag} fallback="/def_logo.png" alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', objectPosition: 'left center' }} />
          </motion.div>
        </div>
        {/* name bar */}
        <motion.div
          initial={{ clipPath: 'inset(0 100% 0 0)' }}
          animate={step2 ? { clipPath: 'inset(0 0% 0 0)' } : { clipPath: 'inset(0 100% 0 0)' }}
          transition={{ duration: 0.45, ease: EASE, delay: 0.1 + d }}
          style={{ position: 'absolute', left: 0, right: 0, top: g.photo, height: g.name, background: NAME_BG, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: g.nameSize, color: '#1A1530', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: g.w - 24 }}>
            {String(f.playerName || '').toUpperCase()}
          </span>
        </motion.div>
        {/* stats — #1 on the accent, the rest on dark */}
        <div
          style={{
            position: 'absolute', left: 0, right: 0, top: g.photo + g.name, bottom: 0, paddingTop: PAD,
            background: hero
              ? `linear-gradient(180deg, ${mix(accent, '#FFFFFF', 0.12)} 0%, ${accent} 45%, ${mix(accent, '#000000', 0.3)} 100%)`
              : STATS_BG,
            boxShadow: `inset 0 0 0 1px ${hexA(WHITE, 0.08)}`,
          }}
        >
          {stats.map((s, k) => (
            <StatRow key={s.label} stat={s} on={step2} delay={0.25 + d + k * 0.08} last={k === stats.length - 1} h={row} label={g.label} value={g.value} />
          ))}
        </div>
        {/* step 1: the accent slab with the rank, lifting off in step 2 */}
        <motion.div
          data-slab="1"
          initial={{ scaleY: 1 }}
          animate={step2 ? { scaleY: 0 } : { scaleY: 1 }}
          transition={{ duration: 0.55, ease: [0.7, 0, 0.2, 1], delay: d }}
          style={{
            position: 'absolute', inset: 0, transformOrigin: 'top', zIndex: 5,
            background: `linear-gradient(160deg, ${mix(accent, '#FFFFFF', 0.35)} 0%, ${accent} 45%, ${mix(accent, '#000000', 0.45)} 100%)`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: hero ? 220 : 150, lineHeight: 1, color: hexA(WHITE, 0.18) }}>#{rank}</span>
        </motion.div>
      </div>
    </motion.div>
  );
};

export const TitleBlock: React.FC<{ title: string; sub: string; on: boolean; top?: number; playKey: string }> = ({ title, sub, on, top = 62, playKey }) => (
  <motion.div
    key={`h-${playKey}`}
    initial={{ opacity: 0, y: -30 }}
    animate={on ? { opacity: 1, y: 0 } : { opacity: 0, y: -30 }}
    transition={{ duration: 0.55, ease: EASE }}
    style={{ position: 'absolute', left: 0, right: 0, top, textAlign: 'center', fontFamily: FONT_HEAD, fontWeight: 800, lineHeight: 1 }}
  >
    <div style={{ fontSize: 88, color: WHITE, textShadow: '0 6px 24px rgba(0,0,0,.45)' }}>{title}</div>
    {sub && (
      <motion.div
        initial={{ clipPath: 'inset(0 50% 0 50%)' }}
        animate={on ? { clipPath: 'inset(0 0% 0 0%)' } : { clipPath: 'inset(0 50% 0 50%)' }}
        transition={{ duration: 0.5, ease: EASE, delay: 0.25 }}
        style={{ marginTop: 10, fontSize: 34, color: hexA(WHITE, 0.6), letterSpacing: '0.04em' }}
      >
        {sub}
      </motion.div>
    )}
  </motion.div>
);
