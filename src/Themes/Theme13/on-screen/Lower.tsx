// Theme13 Lower third: the BGIS-style bottom-left map bug (ref Downloads\lower12.PNG).
//
//    ┌──────────┬──────────────────────────┐
//    │  [logo]  │   GRAND FINALS - M1      │  ← grey line: round name + match no.
//    │ (accent) │       RONDO              │  ← big map name in the accent shade
//    │          │   ───────────            │  ← accent line under it
//    └──────────┴──────────────────────────┘
//
// Sits flush in the canvas's bottom-left corner (no gap, no rounded corner).
// Behind the white panel: the selected map's picture in black & white, faded
// (same pictures as Theme2's Lower / Schedule).
//
// Left: accent block with the tournament logo. Right: white panel.
// No map on the match → the big line shows MATCH n/N instead.
// PublicThemeRenderer passes tournament / round / match / totalMatches.
import React from 'react';
import { motion } from 'framer-motion';
import { FONT_HEAD, WHITE, mix } from '../kit';
import { cdnImg, siteImg } from '../../shared/cdnImage';

// Same map pictures Theme2's Lower / Schedule use.
const getMapImage = (mapName?: string): string | null => {
  switch (mapName?.trim().toLowerCase()) {
    case 'erangel': return siteImg('/schedulePic/erag.avif');
    case 'miramar': return siteImg('/schedulePic/miramar.avif');
    case 'sanhok': return siteImg('/schedulePic/sanhok.jpg');
    case 'rondo': return siteImg('/schedulePic/rondo1.avif');
    case 'bermuda': return 'https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761360885/bermuda_axt2w0.jpg';
    case 'alpine': return 'https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761361515/alpine_wfchbf.jpg';
    case 'nexterra': return 'https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761361420/nexterra_v0ivox.jpg';
    case 'purgatory': return 'https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761361420/purgatory1_frijhy.jpg';
    case 'kalahari': return 'https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761361420/kalahari_jrhc4o.jpg';
    default: return null;
  }
};

interface Tournament { _id?: string; tournamentName?: string; torLogo?: string; primaryColor?: string; secondaryColor?: string }
interface Round { _id?: string; roundName?: string; day?: string }
interface Match { _id?: string; matchName?: string; matchNo?: number; _matchNo?: number; map?: string }

interface LowerProps {
  tournament: Tournament;
  round?: Round | null;
  match?: Match | null;
  totalMatches?: number;
}

const ease = [0.16, 1, 0.3, 1] as const;
const DEFAULT_ACCENT = '#5A2CF0'; // same purple as the slots view; tournament primary wins
/** AGENCYB, like every Theme13 view. */
const BIG_FONT = "'AGENCYB', 'Arial Narrow', sans-serif";
const H = 132;

const Lower: React.FC<LowerProps> = ({ tournament, round, match, totalMatches }) => {
  const accent = tournament?.primaryColor || DEFAULT_ACCENT;
  const roundName = String(round?.roundName || tournament?.tournamentName || '').toUpperCase();
  const no = match?.matchNo ?? match?._matchNo;
  const matchText = no != null ? `MATCH ${no}${totalMatches ? `/${totalMatches}` : ''}` : String(match?.matchName || '').toUpperCase();
  const map = String(match?.map || '').trim().toUpperCase();
  const top = [roundName, no != null ? `M${no}` : ''].filter(Boolean).join(' - ');
  const big = map || matchText;
  const mapImage = getMapImage(match?.map);

  return (
    <div style={{ width: 1920, height: 1080, position: 'relative' }}>
      <motion.div
        data-testid="t13-lower"
        initial={{ clipPath: 'inset(0 100% 0 0)' }}
        animate={{ clipPath: 'inset(0 0% 0 0)' }}
        transition={{ duration: 0.6, ease }}
        style={{
          position: 'absolute', left: 0, bottom: 0, height: H,
          display: 'flex', alignItems: 'stretch',
          overflow: 'hidden',
          boxShadow: '0 -4px 20px rgba(0,0,0,.3)',
        }}
      >
        {/* accent logo block */}
        <div style={{
          width: 150, flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: `linear-gradient(160deg, ${mix(accent, '#000000', 0.15)} 0%, ${mix(accent, '#000000', 0.55)} 100%)`,
        }}>
          {tournament?.torLogo && (
            <motion.img
              src={cdnImg(tournament.torLogo, 'torLogo')}
              alt=""
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, ease, delay: 0.35 }}
              style={{ display: 'block', maxHeight: H - 24, maxWidth: 124, objectFit: 'contain', filter: 'drop-shadow(0 2px 6px rgba(0,0,0,.4))' }}
            />
          )}
        </div>
        {/* white panel */}
        <div style={{
          position: 'relative', minWidth: 300, padding: '0 34px', background: WHITE, overflow: 'hidden',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4,
        }}>
          {mapImage && (
            <img
              data-testid="t13-lower-map"
              src={mapImage}
              alt=""
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'grayscale(1)', opacity: 0.3, pointerEvents: 'none' }}
            />
          )}
          {top && (
            <span style={{ position: 'relative', fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 28, lineHeight: 1, color: '#000000', letterSpacing: '0.03em', whiteSpace: 'nowrap' }}>
              {top}
            </span>
          )}
          {top && (
            <motion.div
              data-testid="t13-lower-line"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.5, ease, delay: 0.45 }}
              style={{ position: 'relative', width: '70%', height: 3, background: accent, margin: '2px 0' }}
            />
          )}
          {big && (
            <motion.span
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease, delay: 0.3 }}
              style={{ position: 'relative', fontFamily: BIG_FONT, fontWeight: 900, fontSize: 62, lineHeight: 1.05, color: mix(accent, '#000000', 0.35), letterSpacing: '0.01em', whiteSpace: 'nowrap' }}
            >
              {big}
            </motion.span>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default Lower;
