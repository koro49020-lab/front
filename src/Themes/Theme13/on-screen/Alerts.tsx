/* ============================================================================
   THEME13 · Team ELIMINATED alert — two phases (ref: Downloads\eli.PNG)
   ----------------------------------------------------------------------------
   Structure from the reference, top centre:

      ┌────────────┐▌ ▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄◣         dark strip
      │#7          │▌   6 FINISHES                              (slanted end)
      │   [LOGO]   │▌ ██████████████████████████████████████
      │            │▌ ██  ELIMINATED                    ▨▨▨▨█   accent band
      └────────────┘▌ ██████████████████████████████████████
        white box   accent-light bar

   phase 1 — who did it (killfeed via the desktop relay, as Theme10):
             white box = KILLER logo, strip = "KILLER ▸▸▸ VICTIM", band =
             ELIMINATED + the victim's logo greyed at its right end,
             "BY PLAYER" tab under the band. Zone death: zone mark + "ZONE".
             No killfeed (relay down, previews off a route) → phase 2 only.
   phase 2 — the eliminated team: white box flips to its logo with "#rank",
             strip = "N FINISHES", tab = TEAM NAME · PLACE PTS · TOTAL PTS.

   Motion — Theme10's 3 steps on a 45° slant (1 black slab, 2 panels, 3
   content), with these changes: the accent bar drops in from the top with a
   glow, the panels wipe in one after another (box → strip → band), the white
   box FLIPS (rotateY) to change logo between phases, a light glint sweeps the
   band and ELIMINATED punches in on every phase, and closing wipes everything
   off to the RIGHT instead of rewinding.

   Font: AGENCYB only (Theme13 rule). The dummy-data PREVIEW panel sits below the 1080 frame.
   ========================================================================== */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toAlertTeam, type AlertTeamView, type DeadTeamListEntry, type MatchData } from '../../shared/hooks/unsortteams';
import { useEliminationCredit, type EliminationCredit } from '../../shared/hooks/eliminationCredit';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { FONT, WHITE, palette, previewBtn, mix, hexA, type Theme13Palette } from '../kit';

interface AlertsProps {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string; [k: string]: any };
  round?: { apiEnable?: boolean } | null;
  match?: { _id: string } | null;
  matchData?: MatchData | null;
  deadTeamList?: DeadTeamListEntry[];
}

/** What the card needs of the eliminated team. */
export interface AlertView {
  teamName: string;
  teamTag?: string;
  teamLogo?: string;
  teamFlag?: string;
  totalKills: number;
  teamRank: number | string;
  placePoints?: number;
}

export type AlertPhase = 'killer' | 'stats';
export interface AlertCardData { key: number; team: AlertView; credit: EliminationCredit | null }

/* ── timing (ms) ── */
const STEP_MS = 200; //     between the three opening steps
const WIPE_MS = 380; //     one slanted wipe
const OPEN_MS = STEP_MS * 2 + WIPE_MS;
const CLOSE_MS = STEP_MS * 2 + WIPE_MS + 160;
const PHASE1_MS = 3200; //  who killed who
const PHASE2_MS = 3800; //  finishes + placement
const SWAP_MS = 380; //     content out → in (the box flip)
const GAP_MS = 300; //      between two alerts
const EASE = 'cubic-bezier(.7,0,.2,1)';

/* ── geometry (1920×1080) ── */
const BOX_W = 232;
const BAR_W = 10;
const COL_W = 560;
const W = BOX_W + BAR_W + COL_W;
const STRIP_H = 54;
const BAND_H = 106;
const H = STRIP_H + BAND_H;
const LEFT = Math.round((1920 - W) / 2);
const TOP = 130;
const LOGO = 112;
const DEF_LOGO = '/def_logo.png';
const GOLD_DEFAULT = '#E2B547';

/* ── slanted wipe: before (left of the box) → open → after (right of it) ── */
type WipeState = 'before' | 'open' | 'after';
export const wipeClip = (s: WipeState, w: number, h: number): string => {
  const far = w + h + 2;
  const [l, r] = s === 'open' ? [0, far] : s === 'after' ? [far, far] : [-h - 2, 0];
  return `polygon(${l}px 0px, ${r}px 0px, ${r - h}px ${h}px, ${l - h}px ${h}px)`;
};
const wipe = (s: WipeState, w: number, h: number, delay = 0): React.CSSProperties => ({
  clipPath: wipeClip(s, w, h),
  WebkitClipPath: wipeClip(s, w, h),
  transition: `clip-path ${WIPE_MS}ms ${EASE} ${delay}ms, -webkit-clip-path ${WIPE_MS}ms ${EASE} ${delay}ms`,
});

/** Shrinks a line's font so long tags / names stay on one line. */
const fitSize = (text: string, base: number, maxChars: number, min = 20): number =>
  Math.max(min, Math.round(base * Math.min(1, maxChars / Math.max(1, text.length))));

const KEYFRAMES = `
@keyframes t13aArrow { 0%,100% { opacity:.3; transform:translateX(0) } 50% { opacity:1; transform:translateX(5px) } }
.t13a-arrow { animation: t13aArrow .9s ease-in-out infinite; }
@keyframes t13aGlint { 0% { transform: translateX(-160px) skewX(-24deg); opacity: 0 } 15% { opacity: .85 } 100% { transform: translateX(${COL_W + 160}px) skewX(-24deg); opacity: 0 } }
.t13a-glint { animation: t13aGlint 760ms cubic-bezier(.3,.6,.2,1) 120ms both; }
@keyframes t13aPunch { 0% { transform: scale(1.18); opacity: 0; letter-spacing: .12em } 55% { transform: scale(.97); opacity: 1 } 100% { transform: scale(1); letter-spacing: .02em } }
.t13a-punch { animation: t13aPunch 520ms cubic-bezier(.2,.8,.2,1) both; }
@keyframes t13aBar { 0% { filter: brightness(1) } 35% { filter: brightness(1.9) } 100% { filter: brightness(1) } }
.t13a-bar { animation: t13aBar 600ms ease-out both; }
`;

const Arrows = ({ color }: { color: string }) => (
  <span style={{ display: 'inline-flex', gap: 3, margin: '0 14px', alignItems: 'center' }} aria-hidden>
    {[0, 1, 2].map((i) => (
      <svg key={i} width="14" height="20" viewBox="0 0 14 20" className="t13a-arrow" style={{ animationDelay: `${i * 0.14}s` }}>
        <path d="M0 0 L14 10 L0 20 L4 10 Z" fill={color} />
      </svg>
    ))}
  </span>
);

const ZoneMark = ({ size = LOGO }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
    <circle cx="50" cy="50" r="40" fill="rgba(59,139,255,.18)" stroke="#2F7BFF" strokeWidth="6" />
    <circle cx="50" cy="50" r="22" fill="none" stroke="#0B1B3A" strokeWidth="4" strokeDasharray="8 6" />
  </svg>
);

/* ── the card (presentation only; exported for tests / screenshots) ── */
export function AlertCard({
  card, phase, s1, s2, s3, contentOn, leaving, pal = palette(null), gold = GOLD_DEFAULT,
}: {
  card: AlertCardData;
  phase: AlertPhase;
  s1: boolean;
  s2: boolean;
  s3: boolean;
  contentOn: boolean;
  leaving: boolean;
  pal?: Theme13Palette;
  gold?: string;
}) {
  const { team, credit } = card;
  const on = s3 && contentOn;
  const st = (open: boolean): WipeState => (open ? 'open' : leaving ? 'after' : 'before');

  const victimTag = String(team.teamTag || team.teamName || '').toUpperCase();
  const victimName = String(team.teamName || team.teamTag || '').toUpperCase();
  const killerTag = credit?.kind === 'team' ? String(credit.teamTag || credit.teamName || '').toUpperCase() : 'ZONE';
  const by = credit?.kind === 'team' && credit.playerName ? `BY ${String(credit.playerName).toUpperCase()}` : '';
  const kills = Number(team.totalKills) || 0;
  const place = Number(team.placePoints) || 0;
  const rank = team.teamRank !== undefined && team.teamRank !== null && team.teamRank !== '' && Number(team.teamRank) !== 0 ? `#${team.teamRank}` : '';
  const killerPhase = phase === 'killer';

  const inkStrip = mix(pal.deep, '#000000', 0.25);
  const rankInk = mix(pal.gold, '#000000', 0.45);
  const slide = (dx = -30): React.CSSProperties => ({
    opacity: on ? 1 : 0,
    transform: on ? 'none' : `translateX(${dx}px) skewX(-8deg)`,
    transition: `opacity 300ms ${EASE}, transform 300ms ${EASE}`,
  });

  return (
    <div style={{ position: 'absolute', left: LEFT, top: TOP, width: W, height: H, fontFamily: FONT, fontWeight: 700, lineHeight: 1 }}>
      {/* step 1 — black slab, dropped down-left (Theme10's black base) */}
      <div style={{ position: 'absolute', left: -12, top: 12, width: W, height: H, background: 'rgba(0,0,0,.82)', ...wipe(st(s1), W, H) }} />

      {/* white box */}
      <div style={{ position: 'absolute', left: 0, top: 0, width: BOX_W, height: H, background: WHITE, perspective: 700, ...wipe(st(s2), BOX_W, H) }}>
        <div
          style={{
            position: 'absolute', inset: 0,
            transform: on ? 'rotateY(0deg)' : 'rotateY(90deg)',
            transition: `transform ${SWAP_MS - 40}ms ${on ? 'cubic-bezier(.2,.8,.2,1)' : 'cubic-bezier(.7,0,1,.5)'}`,
          }}
        >
          {!killerPhase && rank && (
            <span data-testid="t12-alert-rank" style={{ position: 'absolute', left: 14, top: 10, fontSize: 40, color: rankInk, letterSpacing: '0.02em' }}>{rank}</span>
          )}
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', paddingTop: killerPhase ? 0 : 14 }}>
            {killerPhase && credit?.kind !== 'team' ? (
              <ZoneMark />
            ) : (
              <TeamLogo
                logo={killerPhase && credit?.kind === 'team' ? credit.teamLogo : team.teamLogo}
                flag={killerPhase && credit?.kind === 'team' ? credit.teamFlag : team.teamFlag}
                fallback={DEF_LOGO}
                alt=""
                style={{ width: LOGO, height: LOGO, objectFit: 'contain', display: 'block' }}
              />
            )}
          </div>
        </div>
      </div>

      {/* accent-light bar: drops from the top with a glow, flashes on each phase */}
      <div
        key={`bar-${phase}`}
        className={on ? 't13a-bar' : undefined}
        style={{
          position: 'absolute', left: BOX_W, top: 0, width: BAR_W, height: H, background: gold,
          boxShadow: `0 0 18px ${hexA(gold, 0.75)}`,
          transform: s1 && !(leaving && !s2) ? 'scaleY(1)' : 'scaleY(0)', transformOrigin: 'top',
          transition: `transform 360ms ${EASE} ${s1 ? 120 : 0}ms`,
        }}
      />

      {/* dark strip with the slanted end */}
      <div style={{ position: 'absolute', left: BOX_W + BAR_W, top: 0, width: COL_W * 0.8, height: STRIP_H, clipPath: 'polygon(0 0, 100% 0, calc(100% - 38px) 100%, 0 100%)' }}>
        <div style={{ position: 'absolute', inset: 0, background: inkStrip, ...wipe(st(s2), COL_W * 0.8, STRIP_H, 70) }}>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', padding: '4px 50px 0 40px', color: WHITE, whiteSpace: 'nowrap', overflow: 'hidden', ...slide() }}>
            {killerPhase ? (
              <>
                <span style={{ fontSize: fitSize(killerTag, 38, 10), letterSpacing: '0.04em' }}>{killerTag}</span>
                <Arrows color={gold} />
                <span style={{ fontSize: fitSize(victimTag, 38, 10), letterSpacing: '0.04em' }}>{victimTag}</span>
              </>
            ) : (
              <span data-testid="t13-alert-finishes" style={{ fontSize: 40, letterSpacing: '0.04em' }}>
                {kills} {kills === 1 ? 'FINISH' : 'FINISHES'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* accent band: ELIMINATED */}
      <div style={{ position: 'absolute', left: BOX_W + BAR_W, top: STRIP_H, width: COL_W, height: BAND_H, overflow: 'hidden', ...wipe(st(s2), COL_W, BAND_H, 140) }}>
        <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(90deg, ${mix(pal.gold, '#000000', 0.3)} 0%, ${pal.gold} 60%, ${mix(pal.gold, '#000000', 0.2)} 100%)` }} />
        {/* the reference's light diagonal hatching at the right end */}
        <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 170, background: 'repeating-linear-gradient(-55deg, rgba(255,255,255,0) 0 10px, rgba(255,255,255,.14) 10px 13px)', WebkitMaskImage: 'linear-gradient(90deg, transparent, #000 70%)', maskImage: 'linear-gradient(90deg, transparent, #000 70%)' }} />
        {on && <div key={`glint-${phase}`} className="t13a-glint" style={{ position: 'absolute', top: -10, bottom: -10, left: 0, width: 90, background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.55), rgba(255,255,255,0))' }} />}
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', padding: '6px 30px 0 30px', ...slide(-40) }}>
          <span key={`el-${phase}`} className={on ? 't13a-punch' : undefined} style={{ display: 'inline-block', fontSize: 96, color: WHITE, letterSpacing: '0.02em', textShadow: '0 4px 14px rgba(0,0,0,.35)', transformOrigin: 'left center' }}>
            ELIMINATED
          </span>
          {killerPhase && (
            <div style={{ marginLeft: 'auto', width: 86, height: 86, flex: 'none', position: 'relative' }}>
              <TeamLogo logo={team.teamLogo} flag={team.teamFlag} fallback={DEF_LOGO} alt="" style={{ width: 86, height: 86, objectFit: 'contain', display: 'block', filter: 'grayscale(1) brightness(.9) drop-shadow(0 3px 6px rgba(0,0,0,.5))' }} />
            </div>
          )}
        </div>
      </div>

      {/* phase 1: the finishing player */}
      {killerPhase && by && (
        <div style={{ position: 'absolute', left: BOX_W + BAR_W + 24, top: H + 8, height: 44, maxWidth: 460, padding: '4px 28px 0', background: inkStrip, display: 'flex', alignItems: 'center', clipPath: 'polygon(0 0, 100% 0, calc(100% - 18px) 100%, 18px 100%)', ...slide(-20) }}>
          <span style={{ fontSize: fitSize(by, 30, 22), color: gold, letterSpacing: '0.05em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{by}</span>
        </div>
      )}

      {/* phase 2: name · place pts · total */}
      {!killerPhase && (
        <div style={{ position: 'absolute', left: BOX_W + BAR_W + 24, top: H + 8, height: 44, display: 'flex', clipPath: 'polygon(0 0, 100% 0, calc(100% - 18px) 100%, 18px 100%)', ...slide(-20) }}>
          <div style={{ background: inkStrip, display: 'flex', alignItems: 'center', padding: '4px 22px 0 30px', maxWidth: 300 }}>
            <span data-testid="t12-alert-name" style={{ fontSize: fitSize(victimName, 30, 18), color: WHITE, letterSpacing: '0.05em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{victimName}</span>
          </div>
          <div style={{ background: WHITE, display: 'flex', alignItems: 'center', gap: 8, padding: '4px 18px 0' }}>
            <span style={{ fontSize: 22, color: rankInk, letterSpacing: '0.05em' }}>PLACE PTS</span>
            <span style={{ fontSize: 32, color: rankInk }}>{place}</span>
          </div>
          <div style={{ background: gold, display: 'flex', alignItems: 'center', gap: 8, padding: '4px 34px 0 18px' }}>
            <span style={{ fontSize: 22, color: '#111', letterSpacing: '0.05em' }}>TOTAL</span>
            <span data-testid="t13-alert-total" style={{ fontSize: 32, color: '#111' }}>{kills + place}</span>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── the three steps: in 1 → 2 → 3, out 3 → 2 → 1 ── */
function useThreeStep(open: boolean): [boolean, boolean, boolean] {
  const [s, setS] = useState<[boolean, boolean, boolean]>([false, false, false]);
  useEffect(() => {
    const t: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, fn: () => void) => t.push(setTimeout(fn, ms));
    if (open) {
      at(16, () => setS([true, false, false]));
      at(16 + STEP_MS, () => setS([true, true, false]));
      at(16 + STEP_MS * 2, () => setS([true, true, true]));
    } else {
      setS((cur) => [cur[0], cur[1], false]);
      at(STEP_MS, () => setS((cur) => [cur[0], false, false]));
      at(STEP_MS * 2 + 160, () => setS([false, false, false]));
    }
    return () => t.forEach(clearTimeout);
  }, [open]);
  return s;
}

/* ── the overlay ── */
type Queued = { entry: DeadTeamListEntry; demo?: AlertCardData };

const toView = (t: AlertTeamView): AlertView => ({
  teamName: t.teamName || t.teamTag,
  teamTag: t.teamTag,
  teamLogo: t.teamLogo,
  teamFlag: t.teamFlag,
  totalKills: t.totalKills,
  teamRank: t.teamRank,
  placePoints: t.placePoints,
});

const Alerts: React.FC<AlertsProps> = ({ tournament, matchData, deadTeamList }) => {
  const pal = useMemo(() => palette(tournament), [tournament]);
  const gold = tournament?.secondaryColor || GOLD_DEFAULT;
  const credits = useEliminationCredit(matchData);
  const resolveRef = useRef(credits.resolve);
  resolveRef.current = credits.resolve;
  const mdRef = useRef(matchData);
  mdRef.current = matchData;

  const [card, setCard] = useState<AlertCardData | null>(null);
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [phase, setPhase] = useState<AlertPhase>('stats');
  const [contentOn, setContentOn] = useState(true);
  const [s1, s2, s3] = useThreeStep(open);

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

  /** Plays a card through its phases, then frees the queue. */
  const play = useCallback((c: AlertCardData) => {
    clearTimers();
    const phases: [AlertPhase, number][] = c.credit ? [['killer', PHASE1_MS], ['stats', PHASE2_MS]] : [['stats', PHASE2_MS + 700]];
    setCard(c);
    setPhase(phases[0][0]);
    setContentOn(true);
    setLeaving(false);
    setOpen(true);
    let t = OPEN_MS;
    phases.forEach(([, hold], i) => {
      t += hold;
      const next = phases[i + 1];
      if (next) {
        later(t, () => setContentOn(false));
        later(t + SWAP_MS, () => { setPhase(next[0]); setContentOn(true); });
        t += SWAP_MS * 2;
      }
    });
    later(t, () => { setLeaving(true); setOpen(false); });
    later(t + CLOSE_MS, () => {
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
    play({ key: keyRef.current, team: toView(team), credit });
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
    setOpen(false);
    setCard(null);
    shownRef.current = new Set((deadTeamList || []).map((t) => String(t.teamId)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchData?._id]);

  // First list seen (OBS refresh mid-game): already-dead teams are history.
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

  // Preview with the dummy data from the panel outside the frame.
  const triggerDemo = useCallback((d: DemoData, mode: DemoMode) => {
    const credit: EliminationCredit | null = mode === 'team'
      ? { kind: 'team', teamId: 'demo-killer', teamTag: d.killerTag, teamName: d.killerName, teamLogo: d.killerLogo || DEF_LOGO, playerName: d.player }
      : mode === 'zone' ? { kind: 'zone' } : null;
    queueRef.current = []; // a preview replaces whatever previews are waiting
    queueRef.current.push({
      entry: { teamId: 'demo-victim' },
      demo: {
        key: 0,
        team: {
          teamName: d.victimName, teamTag: d.victimTag, teamLogo: d.victimLogo || DEF_LOGO,
          teamRank: num(d.rank), totalKills: num(d.kills), placePoints: num(d.placePts),
        },
        credit,
      },
    });
    pumpRef.current();
  }, []);

  return (
    <div style={{ width: 1920, height: 1080, position: 'relative', overflow: 'visible', fontFamily: FONT }}>
      <style>{KEYFRAMES}</style>
      {card && (
        <div style={{ pointerEvents: 'none' }}>
          <AlertCard key={card.key} card={card} phase={phase} s1={s1} s2={s2} s3={s3} contentOn={contentOn} leaving={leaving} pal={pal} gold={gold} />
        </div>
      )}
      <DemoPanel teams={(matchData?.teams as any[]) || []} onPlay={triggerDemo} />
    </div>
  );
};

/* ── dummy-data preview panel (below the 1920×1080 frame, y 1090) ── */
type DemoMode = 'team' | 'zone' | 'stats';
export interface DemoData {
  killerTag: string; killerName: string; killerLogo: string; player: string;
  victimTag: string; victimName: string; victimLogo: string;
  kills: string; rank: string; placePts: string;
}
const DEMO_DEFAULT: DemoData = {
  killerTag: 'XTREME', killerName: 'XTREME ESPORTS', killerLogo: '', player: 'VIPER',
  victimTag: 'GODL', victimName: 'GODLIKE ESPORTS', victimLogo: '',
  kills: '6', rank: '7', placePts: '3',
};
const num = (s: string): number => Math.max(0, Math.round(Number(s) || 0));

const PANEL_BG = '#0B0709';
const DEMO_TOP = 1090;
const field: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '6px 8px', background: '#1d1a22', color: WHITE,
  border: '1px solid #3a3444', fontFamily: FONT, fontSize: 18, letterSpacing: '0.04em',
};

export function DemoPanel({ teams, onPlay }: { teams: any[]; onPlay: (d: DemoData, mode: DemoMode) => void }) {
  const [d, setD] = useState<DemoData>(DEMO_DEFAULT);
  const set = (k: keyof DemoData) => (e: React.ChangeEvent<HTMLInputElement>) => setD((cur) => ({ ...cur, [k]: e.target.value }));
  const real = teams.filter((t) => t && (t.teamTag || t.teamName));

  // "fill from a live team": tag, name and logo (and, for the killer, its first player)
  const pick = (side: 'killer' | 'victim') => (e: React.ChangeEvent<HTMLSelectElement>) => {
    const t = real[Number(e.target.value)];
    if (!t) return;
    setD((cur) => side === 'killer'
      ? { ...cur, killerTag: t.teamTag || t.teamName, killerName: t.teamName || t.teamTag, killerLogo: t.teamLogo || '', player: t.players?.[0]?.playerName || cur.player }
      : { ...cur, victimTag: t.teamTag || t.teamName, victimName: t.teamName || t.teamTag, victimLogo: t.teamLogo || '', kills: String(t.players?.reduce((s: number, p: any) => s + (Number(p.killNum) || 0), 0) ?? cur.kills) });
    e.target.value = '';
  };

  const row = (label: string, k: keyof DemoData, testId?: string, w?: number) => (
    <label style={{ display: 'block', flex: w ? 'none' : 1, width: w, minWidth: 0 }}>
      <span style={{ display: 'block', fontSize: 14, color: 'rgba(255,255,255,.55)', letterSpacing: '0.08em', marginBottom: 2, whiteSpace: 'nowrap' }}>{label}</span>
      <input data-testid={testId} value={d[k]} onChange={set(k)} style={field} />
    </label>
  );
  const teamSelect = (side: 'killer' | 'victim') => real.length > 0 && (
    <select defaultValue="" onChange={pick(side)} style={{ ...field, fontSize: 16 }}>
      <option value="">— fill from a live team —</option>
      {real.map((t, i) => <option key={String(t._id ?? t.teamId ?? i)} value={i}>{t.teamTag || t.teamName}</option>)}
    </select>
  );
  const btn = (label: string, mode: DemoMode, bg: string) => (
    <button type="button" onClick={() => onPlay(d, mode)} style={{ ...previewBtn(0, 0), position: 'static', flex: 1, background: bg }}>
      {label}
    </button>
  );
  const group = (title: string, width: number, children: React.ReactNode) => (
    <div style={{ width, flex: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ fontSize: 16, color: GOLD_DEFAULT, letterSpacing: '0.1em' }}>{title}</div>
      {children}
    </div>
  );
  const line = (children: React.ReactNode) => <div style={{ display: 'flex', gap: 8 }}>{children}</div>;

  // Below the 1080 frame (y 1090): the overlay page is 1920×1400 with overflow
  // hidden, so anything right of x 1920 is cut off and never seen.
  return (
    <div data-testid="t13-alert-demo" style={{ position: 'absolute', left: 20, top: DEMO_TOP, width: 1880, boxSizing: 'border-box', padding: '12px 16px', background: PANEL_BG, border: '2px solid #2a2433', fontFamily: FONT, color: WHITE, pointerEvents: 'auto', display: 'flex', gap: 24 }}>
      {group('ALERT PREVIEW · DUMMY DATA', 300, (
        <>
          <span style={{ fontSize: 15, color: 'rgba(255,255,255,.55)', lineHeight: 1.3 }}>Edit the fields, then play. Real eliminations in a game are not affected.</span>
          <button type="button" onClick={() => setD(DEMO_DEFAULT)} style={{ ...field, cursor: 'pointer', fontSize: 15 }}>RESET DUMMY DATA</button>
        </>
      ))}
      {group('KILLER TEAM', 480, (
        <>
          {teamSelect('killer')}
          {line(<>{row('TAG', 'killerTag', undefined, 160)}{row('PLAYER (BY …)', 'player')}</>)}
          {row('LOGO URL (empty = default)', 'killerLogo')}
        </>
      ))}
      {group('ELIMINATED TEAM', 480, (
        <>
          {teamSelect('victim')}
          {line(<>{row('TAG', 'victimTag', undefined, 160)}{row('NAME', 'victimName')}</>)}
          {row('LOGO URL (empty = default)', 'victimLogo')}
        </>
      ))}
      {group('NUMBERS + PLAY', 500, (
        <>
          {line(<>{row('FINISHES', 'kills', 't13-demo-kills')}{row('RANK #', 'rank')}{row('PLACE PTS', 'placePts')}</>)}
          {line(<>{btn('▶ BY TEAM', 'team', '#2a1660')}{btn('▶ BY ZONE', 'zone', '#12305c')}{btn('▶ STATS ONLY', 'stats', '#333')}</>)}
          <span style={{ fontSize: 14, color: 'rgba(255,255,255,.45)' }}>BY TEAM / BY ZONE play both phases; STATS ONLY plays phase 2.</span>
        </>
      ))}
    </div>
  );
}

export default Alerts;
