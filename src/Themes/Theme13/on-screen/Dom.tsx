import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { manualMode } from '../kit';
import { MatchData, Player } from '../../shared/hooks/unsortteams';
import { useKillMilestones, MilestoneType } from '../../shared/hooks/killMilestones';
import StolenFromStrip from '../../shared/overlays/StolenFromStrip';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { playerPhoto } from '../../shared/playerPhoto.ts';
import { cdnImg } from '../../shared/cdnImage';
import { characterForPlayer } from '../../shared/defaultCharacter';
// NOTE: PublicThemeRenderer owns the single socket connection and passes
// freshly-merged `matchData` down as a prop. Milestone DETECTION is the shared
// useKillMilestones hook — this file maps each milestone to its stat line +
// label and renders the card.
//
// THEME13 milestone card (reference: Downloads\dom.PNG, a BGIS "7 FINISHES /
// RAMPAGE" bug), bottom-left above the Lower third:
//   ┌ player photo on an accent box, the head rising above the gold panel
//   ├ golden-yellow panel: the team logo blended into it in black, faded at
//   │ the edges; the big stat line in ink ("7 FINISHES", "523 DAMAGE" …)
//   └ strip: white box with the player name │ slanted accent band with the
//     milestone label (RAMPAGE, FIRST BLOOD …)
//
// Motion — two steps like Theme8, wipes left → right in, right → left out:
//   1) ink slab with the tournament logo (accent leading edge)
//   2) the card (gold leading edge) — photo rises, stat / name / label settle
//   Close: card retracts, then the slab.
//
// Every achievement the shared detector knows is shown: first blood, 3/5/8
// streaks, grenade, vehicle, 500+ damage, airdrop, 300 m long shot, kill
// stolen. With the game API off (manual round) only the kill-based ones fire.
//
// PREVIEW: a panel BELOW the 1080 frame (y 1092; x > 1920 is cut off by the
// 1920×1400 page): NEXT, PLAY ALL, STOP and one button per achievement, with dummy data.
// The card is drawn at SCALE (1.3×), growing up from its bottom-left corner.

interface Tournament {
  _id?: string;
  tournamentName?: string;
  torLogo?: string;
  primaryColor?: string;
  secondaryColor?: string;
}

interface Round {
  _id?: string;
  roundName?: string;
  apiEnable?: boolean;
}

interface Match {
  _id: string;
  matchName?: string;
  matchNo?: number;
  _matchNo?: number;
}

interface DomProps {
  tournament: Tournament;
  round?: Round | null;
  match?: Match | null;
  matchData?: MatchData | null;
}

export type Shown = {
  key: number;
  type: MilestoneType;
  playerName: string;
  picUrl?: string;
  teamTag: string;
  teamLogo?: string;
  teamFlag?: string;
  /** the achievement's number: kills, damage, airdrops, metres … */
  value: number;
  demo?: boolean;
};

/* ── timing ── */
const DISPLAY_MS = 6000; // card fully on screen
const WIPE_MS = 550;
const T_SLAB = 40; //  1) ink slab + tournament logo
const T_CARD = 1000; // 2) the card
const O_SLAB = 520; // slab closes this long after the card starts closing
const O_DONE = O_SLAB + WIPE_MS + 80;
export const CARD_MS = T_CARD + WIPE_MS + DISPLAY_MS + O_DONE;

/* ── labels (purple band) ── */
export const LABELS: Record<MilestoneType, string> = {
  firstBlood: 'FIRST BLOOD',
  streak3: 'DOMINATION',
  streak5: 'RAMPAGE',
  streak8: 'UNSTOPPABLE',
  grenadeKill: 'GRENADE KILL',
  vehicleKill: 'VEHICLE KILL',
  damage: 'HEAVY HITTER',
  airdrop: 'AIRDROP LOOTED',
  distanceKill: 'LONG SHOT',
  killSteal: 'KILL STOLEN',
};

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** The big line on the gold panel for each achievement. */
export function statLine(type: MilestoneType, value: number): string {
  const n = Math.max(0, Math.round(value || 0));
  switch (type) {
    case 'grenadeKill':
      return `${n} ${plural(n, 'GRENADE FINISH', 'GRENADE FINISHES')}`;
    case 'vehicleKill':
      return `${n} ${plural(n, 'VEHICLE FINISH', 'VEHICLE FINISHES')}`;
    case 'damage':
      return `${n} DAMAGE`;
    case 'airdrop':
      return `${n} ${plural(n, 'AIRDROP', 'AIRDROPS')}`;
    case 'distanceKill':
      return `${n}M FINISH`;
    default:
      return `${n} ${plural(n, 'FINISH', 'FINISHES')}`;
  }
}

/* ── palette + type ── */
const INK = '#0B0B0E';
const WHITE = '#FFFFFF';
const GOLD_TOP = '#FFD23F';
const GOLD_MID = '#F6C11B';
const GOLD_BOT = '#E9AE08';
const FONT = "'AGENCYB', 'Arial Narrow', sans-serif";

/* ── geometry (the card box) ── */
const CARD_LEFT = 0;
const CARD_W = 720;
const HEAD = 104; // room above the gold panel for the player's head
const GOLD_H = 164;
const STRIP_H = 66;
const CARD_H = HEAD + GOLD_H + STRIP_H; // 334
/** The whole card is drawn at this scale (grows up from its bottom-left corner). */
export const SCALE = 1.3;
const CARD_BOTTOM = 1080 - 132 - 70; // above Theme13's Lower (132 px) + the kill-stolen strip
const CARD_TOP = CARD_BOTTOM - CARD_H; // unscaled box; scaled with transformOrigin left bottom
const PHOTO_W = 220;
const NAME_W = 390;
const BAND_CUT = 30;

function toRgb(hex: string): [number, number, number] {
  let h = (hex || '').replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [90, 44, 240];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const mix = (hex: string, to: [number, number, number], t: number) => {
  const c = toRgb(hex);
  return `rgb(${c.map((v, i) => Math.round(v + (to[i] - v) * t)).join(',')})`;
};

const KEYFRAMES = `
@keyframes t13dRise  { from { transform: translateY(46px); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes t13dSlide { from { transform: translateX(-34px); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes t13dPunch { 0% { transform: scale(1.35); opacity: 0; } 60% { transform: scale(.96); opacity: 1; } 100% { transform: none; } }
@keyframes t13dLogo  { from { transform: scale(1.15) translateX(30px); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes t13dPop   { 0% { transform: scale(.4); opacity: 0; } 70% { transform: scale(1.1); opacity: 1; } 100% { transform: none; } }
@keyframes t13dGlint { from { transform: translateX(-140px) skewX(-20deg); } to { transform: translateX(${CARD_W + 140}px) skewX(-20deg); } }
@keyframes t13dEdge  { 0%, 85% { opacity: 1; } 100% { opacity: 0; } }
.t13d-tlogo { animation: t13dPop .5s cubic-bezier(.34,1.56,.64,1) .25s both; }
.t13d-photo { animation: t13dRise .6s cubic-bezier(.2,.8,.2,1) .15s both; }
.t13d-stat  { animation: t13dPunch .55s cubic-bezier(.2,.8,.2,1) .3s both; }
.t13d-logo  { animation: t13dLogo .9s cubic-bezier(.2,.8,.2,1) .1s both; }
.t13d-name  { animation: t13dSlide .45s cubic-bezier(.2,.8,.2,1) .45s both; }
.t13d-label { animation: t13dSlide .45s cubic-bezier(.2,.8,.2,1) .55s both; }
.t13d-glint { animation: t13dGlint 1.1s cubic-bezier(.4,0,.2,1) .7s both; }
@media (prefers-reduced-motion: reduce) {
  .t13d-tlogo, .t13d-photo, .t13d-stat, .t13d-logo, .t13d-name, .t13d-label, .t13d-glint { animation: none; }
}
`;

/* ─────────────────────────────────────────────
   The card
   ───────────────────────────────────────────── */
export const MilestoneCard: React.FC<{ data: Shown; primary: string }> = ({ data, primary }) => {
  const label = LABELS[data.type];
  const stat = statLine(data.type, data.value);
  const name = (data.playerName || '').toUpperCase();
  const nameSize = name.length <= 14 ? 40 : name.length <= 20 ? 32 : 26;
  const statSize = stat.length <= 10 ? 104 : stat.length <= 14 ? 84 : 66;
  const labelSize = label.length <= 10 ? 50 : 42;
  const photoBg = `linear-gradient(180deg, ${mix(primary, [0, 0, 0], 0.15)}, ${mix(primary, [0, 0, 0], 0.55)})`;
  const band = `linear-gradient(90deg, ${mix(primary, [0, 0, 0], 0.1)}, ${primary} 60%, ${mix(primary, [255, 255, 255], 0.12)})`;

  return (
    <div data-testid="t13-dom-card" style={{ position: 'absolute', inset: 0, fontFamily: FONT, fontWeight: 700, lineHeight: 1 }}>
      {/* ── gold panel ── */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: HEAD,
          width: CARD_W,
          height: GOLD_H,
          overflow: 'hidden',
          background: `linear-gradient(180deg, ${GOLD_TOP}, ${GOLD_MID} 55%, ${GOLD_BOT})`,
        }}
      >
        {/* team logo in black, blended and faded into the gold */}
        <div
          className="t13d-logo"
          style={{
            position: 'absolute',
            left: PHOTO_W + 60,
            right: -40,
            top: -40,
            bottom: -40,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            mixBlendMode: 'multiply',
            WebkitMaskImage: 'radial-gradient(ellipse 55% 60% at 50% 50%, #000 35%, transparent 75%)',
            maskImage: 'radial-gradient(ellipse 55% 60% at 50% 50%, #000 35%, transparent 75%)',
          }}
        >
          <TeamLogo
            logo={data.teamLogo}
            flag={data.teamFlag}
            fallback={'/def_logo.png'}
            alt=""
            data-testid="t13-dom-bglogo"
            style={{ height: 250, width: 'auto', maxWidth: 360, objectFit: 'contain', filter: 'brightness(0)', opacity: 0.2 }}
          />
        </div>
        {/* soft light at the top, shade at the foot */}
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(255,255,255,.28), rgba(255,255,255,0) 35%, rgba(0,0,0,0) 75%, rgba(0,0,0,.12))' }} />
        {/* glint */}
        <div className="t13d-glint" style={{ position: 'absolute', top: -20, bottom: -20, left: 0, width: 80, background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.6), rgba(255,255,255,0))' }} />
        {/* the big stat */}
        <div
          style={{
            position: 'absolute',
            left: PHOTO_W + 16,
            right: 20,
            top: 0,
            bottom: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <span data-testid="t13-dom-stat" className="t13d-stat" style={{ fontSize: statSize, color: INK, letterSpacing: '0.02em', whiteSpace: 'nowrap', paddingTop: 8 }}>
            {stat}
          </span>
        </div>
      </div>

      {/* ── player photo: accent box, head rising above the gold ── */}
      <div style={{ position: 'absolute', left: 0, top: HEAD + 44, width: PHOTO_W, height: GOLD_H - 44, background: photoBg }} />
      <div style={{ position: 'absolute', left: 0, top: 0, width: PHOTO_W, height: HEAD + GOLD_H, overflow: 'hidden', display: 'flex', justifyContent: 'center', alignItems: 'flex-end' }}>
        <img
          className="t13d-photo"
          src={playerPhoto(data.picUrl) || characterForPlayer(data)}
          alt={data.playerName}
          style={{ display: 'block', height: HEAD + GOLD_H - 8, width: 'auto', maxWidth: PHOTO_W + 60, objectFit: 'contain', objectPosition: 'bottom center', filter: 'drop-shadow(0 6px 12px rgba(0,0,0,.35))' }}
          onError={(e) => {
            (e.target as HTMLImageElement).src = characterForPlayer(data);
          }}
        />
      </div>

      {/* ── strip: name │ label ── */}
      <div style={{ position: 'absolute', left: 0, top: HEAD + GOLD_H, width: CARD_W, height: STRIP_H }}>
        <div style={{ position: 'absolute', left: 0, top: 0, width: NAME_W, height: STRIP_H, background: WHITE, display: 'flex', alignItems: 'center', gap: 12, padding: '0 40px 0 14px', boxSizing: 'border-box' }}>
          <div style={{ width: 44, height: 44, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <TeamLogo logo={data.teamLogo} flag={data.teamFlag} fallback={'/def_logo.png'} alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          </div>
          <span
            data-testid="t13-dom-name"
            className="t13d-name"
            style={{ fontSize: nameSize, color: INK, letterSpacing: '0.03em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', paddingTop: 4 }}
          >
            {name}
          </span>
        </div>
        <div
          style={{
            position: 'absolute',
            left: NAME_W - BAND_CUT,
            right: 0,
            top: 0,
            height: STRIP_H,
            background: band,
            clipPath: `polygon(${BAND_CUT}px 0, 100% 0, 100% 100%, 0 100%)`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            paddingLeft: BAND_CUT,
            boxSizing: 'border-box',
          }}
        >
          <span data-testid="t13-dom-label" className="t13d-label" style={{ fontSize: labelSize, color: WHITE, letterSpacing: '0.06em', whiteSpace: 'nowrap', paddingTop: 5 }}>
            {label}
          </span>
        </div>
      </div>
    </div>
  );
};

/* ─────────────────────────────────────────────
   Wipe layer — width grows/shrinks from the left; leading edge rides along
   ───────────────────────────────────────────── */
const WipeLayer: React.FC<{ open: boolean; edge: string; top?: number; children: React.ReactNode }> = ({ open, edge, top = 0, children }) => (
  <div
    style={{
      position: 'absolute',
      left: 0,
      top,
      bottom: 0,
      width: open ? CARD_W : 0,
      overflow: 'hidden',
      transition: `width ${WIPE_MS}ms cubic-bezier(.65,0,.25,1)`,
    }}
  >
    <div style={{ position: 'absolute', left: 0, top: -top, width: CARD_W, height: CARD_H }}>{children}</div>
    <div
      key={open ? 'in' : 'out'}
      style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 12, background: edge, transform: 'skewX(-10deg)', opacity: 0, animation: `t13dEdge ${WIPE_MS}ms linear` }}
    />
  </div>
);

/* ─────────────────────────────────────────────
   Demo data for the preview button
   ───────────────────────────────────────────── */
const DEMO: { type: MilestoneType; value: number }[] = [
  { type: 'streak5', value: 7 },
  { type: 'firstBlood', value: 1 },
  { type: 'streak3', value: 3 },
  { type: 'streak8', value: 8 },
  { type: 'grenadeKill', value: 2 },
  { type: 'vehicleKill', value: 1 },
  { type: 'damage', value: 523 },
  { type: 'airdrop', value: 2 },
  { type: 'distanceKill', value: 312 },
  { type: 'killSteal', value: 4 },
];
const MANUAL_TYPES = new Set<MilestoneType>(['firstBlood', 'streak3', 'streak5', 'streak8']);
const DEMO_PLAYER = { playerName: 'IQOORNTXPAIN09', picUrl: '', teamTag: 'DMY', teamLogo: '/def_logo.png' };

const btn = (primary: string, main: boolean): React.CSSProperties => ({
  padding: '9px 14px',
  background: main ? primary : INK,
  color: WHITE,
  border: `2px solid ${primary}`,
  fontFamily: FONT,
  fontWeight: 700,
  fontSize: 17,
  letterSpacing: '0.08em',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
});

/* ─────────────────────────────────────────────
   Dom
   ───────────────────────────────────────────── */
const Dom: React.FC<DomProps> = React.memo(({ tournament, round, match, matchData }) => {
  const manual = manualMode(round);
  const [shown, setShown] = useState<Shown | null>(null);
  const [o1, setO1] = useState(false); // slab + tournament logo
  const [o2, setO2] = useState(false); // card
  const [cardOn, setCardOn] = useState(false);
  const timersRef = useRef<number[]>([]);
  const keyRef = useRef(0);
  const demoIdxRef = useRef(0);

  const clearTimers = () => {
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current = [];
  };
  const later = (fn: () => void, ms: number) => timersRef.current.push(window.setTimeout(fn, ms));

  const showCard = useCallback((data: Omit<Shown, 'key'>) => {
    clearTimers();
    keyRef.current += 1;
    setO1(false);
    setO2(false);
    setCardOn(false);
    setShown({ ...data, key: keyRef.current });
    later(() => setO1(true), T_SLAB);
    later(() => {
      setCardOn(true);
      setO2(true);
    }, T_CARD);
    const outAt = T_CARD + WIPE_MS + DISPLAY_MS;
    later(() => setO2(false), outAt);
    later(() => setO1(false), outAt + O_SLAB);
    later(() => setShown(null), outAt + O_DONE);
  }, []);

  useEffect(() => () => clearTimers(), []);

  const milestone = useKillMilestones(matchData, match, {
    cardMs: CARD_MS,
    damageThreshold: 500,
    distanceThreshold: manual ? 0 : 300,
  });

  useEffect(() => {
    if (!milestone) return;
    if (manual && !MANUAL_TYPES.has(milestone.type)) return;
    const p = milestone.player as Player & { playerName?: string; picUrl?: string };
    // killSteal's value is the kill distance: show the player's finishes instead
    const value = milestone.type === 'killSteal' ? p.killNum || 0 : milestone.value ?? p.killNum ?? 0;
    showCard({
      type: milestone.type,
      playerName: p.playerName || '',
      picUrl: p.picUrl,
      teamTag: milestone.teamTag,
      teamLogo: milestone.teamLogo,
      teamFlag: milestone.teamFlag,
      value,
    });
  }, [milestone, showCard, manual]);

  const demoOrder = useMemo(() => (manual ? DEMO.filter((d) => MANUAL_TYPES.has(d.type)) : DEMO), [manual]);
  const playAllRef = useRef<number[]>([]);
  const stopPlayAll = () => {
    playAllRef.current.forEach((t) => clearTimeout(t));
    playAllRef.current = [];
  };
  useEffect(() => () => stopPlayAll(), []);

  const playDemo = useCallback((d: { type: MilestoneType; value: number }) => showCard({ ...DEMO_PLAYER, ...d, demo: true }), [showCard]);
  const triggerDemo = useCallback(() => {
    stopPlayAll();
    const d = demoOrder[demoIdxRef.current % demoOrder.length];
    demoIdxRef.current += 1;
    playDemo(d);
  }, [playDemo, demoOrder]);
  const playAll = useCallback(() => {
    stopPlayAll();
    demoOrder.forEach((d, i) => playAllRef.current.push(window.setTimeout(() => playDemo(d), i * (CARD_MS + 300))));
  }, [playDemo, demoOrder]);
  const stopDemo = useCallback(() => {
    stopPlayAll();
    clearTimers();
    setO1(false);
    setO2(false);
    setCardOn(false);
    setShown(null);
  }, []);

  const primary = tournament.primaryColor || '#5A2CF0';

  return (
    <div style={{ width: 1920, height: 1080, position: 'relative', overflow: 'visible' }}>
      <style>{KEYFRAMES}</style>

      {/* KILL STOLEN: who made the knock (renders only for that event) */}
      {matchData && !shown?.demo && (
        <StolenFromStrip
          event={milestone}
          visible={o2}
          top={CARD_TOP + CARD_H + 8}
          left={CARD_LEFT}
          width={NAME_W}
          primary={tournament.primaryColor}
          secondary={tournament.secondaryColor}
        />
      )}

      {shown && (
        <div
          key={shown.key}
          data-testid="t13-dom-box"
          style={{
            position: 'absolute',
            left: CARD_LEFT,
            top: CARD_TOP,
            width: CARD_W,
            height: CARD_H,
            transform: `scale(${SCALE})`,
            transformOrigin: 'left bottom',
            zIndex: 2,
            pointerEvents: 'none',
            filter: 'drop-shadow(0 12px 22px rgba(0,0,0,.4))',
          }}
        >
          {/* step 1 — ink slab with the tournament logo (gold + strip area only) */}
          <WipeLayer open={o1} edge={primary} top={HEAD}>
            <div
              style={{
                position: 'absolute',
                left: 0,
                top: HEAD,
                width: CARD_W,
                height: GOLD_H + STRIP_H,
                background: `linear-gradient(135deg, ${INK}, ${mix(primary, [0, 0, 0], 0.7)})`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 6, background: GOLD_MID }} />
              <img
                className="t13d-tlogo"
                src={cdnImg(tournament.torLogo, 'torLogo') || '/def_logo.png'}
                alt=""
                style={{ maxWidth: 300, maxHeight: 170, objectFit: 'contain', display: 'block' }}
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/def_logo.png';
                }}
              />
            </div>
          </WipeLayer>
          {/* step 2 — the card */}
          <WipeLayer open={o2} edge={GOLD_TOP}>
            {cardOn && <MilestoneCard data={shown} primary={primary} />}
          </WipeLayer>
        </div>
      )}

      {/* ── preview panel — BELOW the 1080 frame (PublicThemeRenderer's page is 1920×1400 with
           overflow hidden, so anything right of x 1920 is cut off; y 1080–1400 is visible, off air) ── */}
      <div
        data-testid="t13-dom-preview"
        style={{
          position: 'absolute',
          left: 20,
          top: 1092,
          width: 1880,
          boxSizing: 'border-box',
          padding: '12px 16px',
          background: 'rgba(11,11,14,.92)',
          border: `2px solid ${primary}`,
          fontFamily: FONT,
          fontWeight: 700,
          color: WHITE,
          pointerEvents: 'auto',
        }}
      >
        <div style={{ fontSize: 20, letterSpacing: '0.12em', marginBottom: 10 }}>DOM PREVIEW · DUMMY DATA · BELOW THE 1080 FRAME (NOT ON AIR)</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" onClick={triggerDemo} style={btn(primary, true)}>
            ▶ PREVIEW MILESTONE
          </button>
          <button type="button" onClick={playAll} style={btn(primary, true)}>
            ▶ PLAY ALL
          </button>
          <button type="button" onClick={stopDemo} style={btn(primary, false)}>
            ■ STOP
          </button>
          {demoOrder.map((d) => (
            <button
              key={d.type}
              type="button"
              onClick={() => {
                stopPlayAll();
                playDemo(d);
              }}
              style={btn(primary, false)}
            >
              {LABELS[d.type]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
});

export default Dom;
