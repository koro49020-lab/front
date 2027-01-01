// Theme13 — award screens (Champions / 1st Runner Up / 2nd Runner Up / Event MVP),
// built from the user's champ.PNG (a BGIS "CHAMPIONS" break screen):
//
//   [torLogo]   ═══ gold caution tape (tournament name) ═══      [team logo]
//        ═══ second tape crossing the other way ═══
//      🧍   🧍   🧍   🧍   🧍     ← the roster, big, fading out at the waist
//          C H A M P I O N S      ← huge gold-gradient AGENCYB title
//     ░░▒▒▓▓  TEAM NAME  ▓▓▒▒░░    ← gold band, white name
//           214 PTS · 4 WWCD       ← small gold stats line
//
// The canvas itself is transparent (these views are in BACKDROP_VIEWS, so the
// DisplayHud DEFAULT BACKGROUND or the tournament's own background shows
// behind it); only a dark-gold glow sits behind the title.
//
// Motion (state + CSS transitions, so a paused OBS source still lands):
// tapes slide in from opposite sides and then keep crawling; the players rise
// centre-out from dark to full colour; the title slams down and a light
// sweeps across it; the band opens from the centre; the name and stats rise.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FONT, INK, WHITE, previewBtn } from './kit';
import { useAfter } from './screen';
import { TeamLogo } from '../shared/components/TeamLogo';
import { playerPhoto } from '../shared/playerPhoto';
import { characterForPlayer } from '../shared/defaultCharacter';

export const AWARD_GOLD = '#E9C15C';
export const AWARD_GOLD_LIGHT = '#FFE7A3';
export const AWARD_GOLD_DARK = '#B8862B';
/** the title's fill — light top, deep middle band, light bottom, like the reference */
const TITLE_FILL = 'linear-gradient(180deg, #FFEDB0 0%, #F7D37A 38%, #E6B34B 52%, #F2C965 70%, #FFE39A 100%)';
const TAPE_FILL = 'linear-gradient(180deg, #FBE6A6 0%, #F0CF7A 45%, #DDB25A 100%)';
const EASE = 'cubic-bezier(.16,1,.3,1)';

export interface AwardStat { label: string; value: string | number }

export interface AwardSceneProps {
  /** big gold word(s): CHAMPIONS, 1ST RUNNER UP … */
  title: string;
  /** text in the gold band: the team name, or the MVP's name */
  name: string;
  /** people standing behind the title (1 = MVP layout) */
  players: any[];
  teamLogo?: string;
  tournament?: { tournamentName?: string; torLogo?: string } | null;
  round?: { roundName?: string } | null;
  /** small line under the band */
  stats?: AwardStat[];
  /** changes replay the whole sequence */
  run?: unknown;
  testId?: string;
  /** with no players, stand default characters in (demo); false = show none */
  fillEmpty?: boolean;
}

/* ── geometry ── */
const W = 1920;
const TITLE_TOP = 548;
const TITLE_SIZE = 262;
const TITLE_MAX_W = 1540;
const BAND = { y: 846, h: 100, w: 1500 };
const STATS_TOP = 966;

/* ── timeline (ms) ── */
const T_TAPES = 60;
const T_PLAYERS = 320;
const P_STAGGER = 120;
const T_TITLE = 900;
const T_SHINE = 1400;
const T_BAND = 1350;
const T_NAME = 1620;
const T_STATS = 1900;

const photoOf = (p: any) => playerPhoto(p?.picUrl, 'photoLarge') || characterForPlayer(p);

/* ── caution tape ── */
const Tape: React.FC<{ text: string; top: number; angle: number; from: 'left' | 'right'; on: boolean; delay: number; h?: number; dim?: number }> = ({ text, top, angle, from, on, delay, h = 76, dim = 1 }) => {
  const words = Array.from({ length: 14 }, (_, i) => i);
  const hazard = (
    <span
      style={{
        display: 'inline-block',
        width: h * 1.5,
        height: h * 0.62,
        margin: `0 ${h * 0.35}px`,
        verticalAlign: 'middle',
        background: `repeating-linear-gradient(-55deg, ${INK} 0 ${h * 0.16}px, transparent ${h * 0.16}px ${h * 0.32}px)`,
      }}
    />
  );
  return (
    <div
      data-testid="t13-aw-tape"
      style={{
        position: 'absolute',
        left: -400,
        top,
        width: W + 800,
        height: h,
        transform: `rotate(${angle}deg) translateX(${on ? 0 : from === 'left' ? -900 : 900}px)`,
        transformOrigin: 'center',
        opacity: on ? dim : 0,
        transition: `transform 900ms ${EASE} ${delay}ms, opacity 400ms linear ${delay}ms`,
        background: TAPE_FILL,
        // tight shadow only: a wide one darkens the tape underneath where they cross
        boxShadow: '0 2px 3px rgba(0,0,0,.25), inset 0 2px 0 rgba(255,255,255,.55), inset 0 -3px 0 rgba(120,80,20,.35)',
        overflow: 'hidden',
      }}
    >
      <div
        className="t13aw-crawl"
        style={{
          whiteSpace: 'nowrap',
          lineHeight: `${h}px`,
          fontFamily: FONT,
          fontWeight: 700,
          fontSize: h * 0.62,
          letterSpacing: '0.04em',
          color: '#17120A',
          animation: `t13aw-crawl-${from} 40s linear infinite`,
        }}
      >
        {words.map((i) => (
          <React.Fragment key={i}>
            <span>{text}</span>
            {hazard}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};

/* ── one player photo ── */
const Person: React.FC<{ p: any; left: number; bottom: number; w: number; h: number; z: number; on: boolean; delay: number }> = ({ p, left, bottom, w, h, z, on, delay }) => (
  <div
    data-testid="t13-aw-player"
    style={{
      position: 'absolute',
      left,
      top: bottom - h,
      width: w,
      height: h,
      zIndex: z,
      opacity: on ? 1 : 0,
      transform: on ? 'none' : 'translateY(120px)',
      filter: on ? 'brightness(1) drop-shadow(0 12px 24px rgba(0,0,0,.5))' : 'brightness(.15)',
      transition: `opacity 400ms linear ${delay}ms, transform 900ms ${EASE} ${delay}ms, filter 700ms ease ${delay + 250}ms`,
      WebkitMaskImage: 'linear-gradient(180deg, #000 72%, transparent 100%)',
      maskImage: 'linear-gradient(180deg, #000 72%, transparent 100%)',
    }}
  >
    <img
      src={photoOf(p)}
      alt=""
      draggable={false}
      onError={(e) => {
        const img = e.target as HTMLImageElement;
        const fb = characterForPlayer(p);
        if (!img.src.endsWith(fb)) img.src = fb;
      }}
      style={{ width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'bottom center', display: 'block' }}
    />
  </div>
);

/** the big gold title, shrunk to fit TITLE_MAX_W */
const GoldTitle: React.FC<{ text: string; on: boolean; shine: boolean }> = ({ text, on, shine }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);
  useLayoutEffect(() => {
    const measure = () => {
      const w = ref.current?.scrollWidth || 0;
      setFit(w > TITLE_MAX_W ? TITLE_MAX_W / w : 1);
    };
    measure();
    const fonts = (document as any).fonts;
    if (fonts?.ready) fonts.ready.then(measure).catch(() => {});
  }, [text]);
  const txt: React.CSSProperties = {
    fontFamily: FONT,
    fontWeight: 700,
    fontSize: TITLE_SIZE,
    lineHeight: 1,
    letterSpacing: '0.03em',
    whiteSpace: 'nowrap',
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    color: 'transparent',
    WebkitTextFillColor: 'transparent',
  };
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        width: W,
        top: TITLE_TOP,
        display: 'flex',
        justifyContent: 'center',
        zIndex: 20,
        opacity: on ? 1 : 0,
        transform: on ? 'none' : 'translateY(-40px) scale(1.35)',
        transition: `opacity 250ms linear, transform 650ms cubic-bezier(.22,1.4,.36,1)`,
      }}
    >
      <div style={{ position: 'relative', transform: `scale(${fit})`, transformOrigin: 'center top' }}>
        <div
          ref={ref}
          data-testid="t13-aw-title"
          style={{ ...txt, backgroundImage: TITLE_FILL, filter: 'drop-shadow(0 6px 0 rgba(90,60,10,.55)) drop-shadow(0 14px 22px rgba(0,0,0,.55))' }}
        >
          {text}
        </div>
        {/* light sweep */}
        <div
          aria-hidden
          style={{
            ...txt,
            position: 'absolute',
            inset: 0,
            backgroundImage: 'linear-gradient(105deg, transparent 40%, rgba(255,255,255,.95) 50%, transparent 60%)',
            backgroundSize: '300% 100%',
            backgroundRepeat: 'no-repeat',
            backgroundPosition: shine ? '0% 0' : '100% 0',
            transition: shine ? 'background-position 1100ms ease-in-out' : 'none',
            pointerEvents: 'none',
          }}
        >
          {text}
        </div>
      </div>
    </div>
  );
};

export const AwardScene: React.FC<AwardSceneProps> = ({ title, name, players, teamLogo, tournament, round, stats = [], run, testId = 't13-aw-root', fillEmpty = true }) => {
  const tapes = useAfter(T_TAPES, run);
  const people = useAfter(T_PLAYERS, run);
  const titleOn = useAfter(T_TITLE, run);
  const shine = useAfter(T_SHINE, run);
  const band = useAfter(T_BAND, run);
  const nameOn = useAfter(T_NAME, run);
  const statsOn = useAfter(T_STATS, run);

  const tour = String(tournament?.tournamentName || 'TOURNAMENT').toUpperCase();
  const tape2 = String(round?.roundName ? `${tour}  ${round.roundName}` : tour).toUpperCase();

  const list = (players || []).slice(0, 5);
  const shown = list.length || !fillEmpty ? list : [{ _id: 'x1', playerName: 'A' }, { _id: 'x2', playerName: 'B' }, { _id: 'x3', playerName: 'C' }, { _id: 'x4', playerName: 'D' }];
  const solo = shown.length === 1;
  // team screens: big photos (4 players ≈ 600×880, heads near the top like the reference)
  const PW = solo ? 760 : 600;
  const PH = solo ? 900 : 880;
  const bottom = solo ? 880 : 870;
  const step = solo ? 0 : Math.min(420, 1700 / Math.max(1, shown.length));
  const mid = (shown.length - 1) / 2;
  const startX = W / 2 - PW / 2 - mid * step;

  return (
    <div data-testid={testId} style={{ position: 'absolute', inset: 0, width: W, height: 1080, overflow: 'hidden', fontFamily: FONT, fontWeight: 700 }}>
      <style>{`
        @keyframes t13aw-crawl-left { from { transform: translateX(0) } to { transform: translateX(-50%) } }
        @keyframes t13aw-crawl-right { from { transform: translateX(-50%) } to { transform: translateX(0) } }
      `}</style>

      {/* tapes behind everything */}
      <Tape text={tour} top={150} angle={-13} from="left" on={tapes} delay={0} />
      <Tape text={tape2} top={300} angle={10} from="right" on={tapes} delay={140} />
      <Tape text={tour} top={70} angle={4} from="left" on={tapes} delay={260} h={48} />

      {/* players */}
      {shown.map((p, i) => {
        const off = Math.abs(i - mid);
        return (
          <Person
            key={p?._id || p?.uId || i}
            p={p}
            left={startX + i * step}
            bottom={bottom}
            w={PW}
            h={PH}
            z={10 - Math.round(off * 2)}
            on={people}
            delay={Math.round(off * P_STAGGER)}
          />
        );
      })}

      {/* dark-gold glow behind the title and band */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: 560,
          zIndex: 15,
          background: 'linear-gradient(0deg, rgba(58,40,10,.96) 0%, rgba(44,31,9,.82) 38%, rgba(30,21,6,.45) 68%, transparent 100%)',
          opacity: people ? 1 : 0,
          transition: 'opacity 600ms linear 200ms',
          pointerEvents: 'none',
        }}
      />

      <GoldTitle text={title} on={titleOn} shine={shine} />

      {/* gold name band */}
      <div
        data-testid="t13-aw-band"
        style={{
          position: 'absolute',
          left: (W - BAND.w) / 2,
          top: BAND.y,
          width: BAND.w,
          height: BAND.h,
          zIndex: 21,
          background: `linear-gradient(90deg, rgba(201,152,52,0) 0%, rgba(201,152,52,.88) 14%, ${AWARD_GOLD} 50%, rgba(201,152,52,.88) 86%, rgba(201,152,52,0) 100%)`,
          clipPath: band ? 'inset(0 0% 0 0%)' : 'inset(0 50% 0 50%)',
          transition: `clip-path 700ms ${EASE}`,
        }}
      >
        <div aria-hidden style={{ position: 'absolute', left: '10%', right: '10%', top: 0, height: 2, background: 'linear-gradient(90deg, transparent, rgba(255,240,190,.95), transparent)' }} />
        <div aria-hidden style={{ position: 'absolute', left: '10%', right: '10%', bottom: 0, height: 2, background: 'linear-gradient(90deg, transparent, rgba(120,80,20,.9), transparent)' }} />
        <div
          data-testid="t13-aw-name"
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: WHITE,
            fontSize: 82,
            letterSpacing: '0.04em',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textShadow: '0 3px 0 rgba(90,58,10,.75), 0 6px 16px rgba(0,0,0,.45)',
            opacity: nameOn ? 1 : 0,
            transform: nameOn ? 'none' : 'translateY(24px)',
            transition: `opacity 350ms linear, transform 600ms ${EASE}`,
          }}
        >
          {String(name || '').toUpperCase()}
        </div>
      </div>

      {/* stats line */}
      {stats.length > 0 && (
        <div
          data-testid="t13-aw-stats"
          style={{
            position: 'absolute',
            left: 0,
            width: W,
            top: STATS_TOP,
            zIndex: 21,
            display: 'flex',
            justifyContent: 'center',
            gap: 44,
            opacity: statsOn ? 1 : 0,
            transform: statsOn ? 'none' : 'translateY(16px)',
            transition: `opacity 400ms linear, transform 600ms ${EASE}`,
          }}
        >
          {stats.map((s, i) => (
            <div key={s.label} style={{ display: 'flex', alignItems: 'baseline', gap: 12, whiteSpace: 'nowrap' }}>
              {i > 0 && <span aria-hidden style={{ width: 8, height: 8, marginRight: 32, transform: 'rotate(45deg) translateY(-6px)', background: AWARD_GOLD, display: 'inline-block' }} />}
              <span style={{ fontSize: 52, color: AWARD_GOLD_LIGHT, textShadow: '0 3px 10px rgba(0,0,0,.6)' }}>{s.value}</span>
              <span style={{ fontSize: 30, letterSpacing: '0.08em', color: 'rgba(255,255,255,.85)' }}>{s.label}</span>
            </div>
          ))}
        </div>
      )}

      {/* logos */}
      {tournament?.torLogo && (
        <img src={tournament.torLogo} alt="" style={{ position: 'absolute', left: 36, top: 26, height: 120, maxWidth: 220, objectFit: 'contain', zIndex: 30, opacity: tapes ? 1 : 0, transition: 'opacity 500ms linear 300ms' }} />
      )}
      {teamLogo && (
        <div style={{ position: 'absolute', right: 40, top: 26, width: 130, height: 130, zIndex: 30, opacity: nameOn ? 1 : 0, transition: 'opacity 500ms linear' }}>
          <TeamLogo logo={teamLogo} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', filter: 'drop-shadow(0 4px 10px rgba(0,0,0,.6))' }} />
        </div>
      )}
    </div>
  );
};

/** shared outer frame: the scene (or an empty message) + PREVIEW below the canvas */
export const AwardFrame: React.FC<{ has: boolean; empty: string; label: string; onPreview: () => void; children?: React.ReactNode }> = ({ has, empty, label, onPreview, children }) => (
  <div style={{ width: W, height: 1080, position: 'relative', overflow: 'visible', fontFamily: FONT, fontWeight: 700 }}>
    {has ? (
      children
    ) : (
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, letterSpacing: '0.24em', color: 'rgba(255,255,255,.7)' }}>{empty}</div>
    )}
    <button type="button" onClick={onPreview} style={{ ...previewBtn(20, 1100), border: `2px solid ${AWARD_GOLD}` }}>
      ▶ PREVIEW {label}
    </button>
  </div>
);

/** demo roster for the preview buttons (default characters) */
export const demoRoster = (names: string[]) => names.map((n, i) => ({ _id: `demo-${i}`, playerName: n }));

/** replay + demo state used by every award view */
export function useAwardPreview(hasData: boolean) {
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);
  useEffect(() => { if (hasData) setDemo(false); }, [hasData]);
  const preview = () => {
    if (!hasData) setDemo(true);
    setRun((r) => r + 1);
  };
  return { run, useDemo: !hasData && demo, preview };
}
