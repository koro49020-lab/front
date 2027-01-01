import React, { useCallback, useEffect, useState } from 'react';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { FONT } from '../kit';

/* Theme13 — PLAYING TEAMS (team slots).
   Built from the "PLAYING TEAMS" reference still: a centred heavy title, then
   the participating teams as white square logo cards, each with a solid
   accent tag bar hanging under its left side.

                         PLAYING TEAMS
     ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐
     │ logo │ │ logo │ │ logo │ │ logo │ │ logo │ │ logo │ │ logo │ │ logo │
     └──────┘ └──────┘ └──────┘ └──────┘ └──────┘ └──────┘ └──────┘ └──────┘
     █ TAG █  █ TAG █  …

   Transparent canvas: no background, no event/sponsor logos — only the teams
   of the current match (matchData.teams, sorted by slot). 8 a row; more
   teams add rows, and the cards shrink so any count up to 32 fits.
   Motion: cards pop in left → right, row by row, then each tag bar wipes in.
   CSS transitions only (cheap in OBS). "Preview slots" (outside the
   1920×1080 canvas) replays it, with 16 dummy teams when there is no data. */

interface Tournament {
  _id: string;
  tournamentName: string;
  primaryColor?: string;
  secondaryColor?: string;
}

interface Team {
  _id: string;
  teamId?: string;
  teamTag: string;
  teamName?: string;
  slot?: number;
  teamLogo: string;
  teamFlag?: string;
}

interface MatchData {
  _id: string;
  teams: Team[];
}

interface SlotsProps {
  tournament: Tournament;
  round?: unknown;
  match?: unknown;
  matchData?: MatchData | null;
}

/* -------------------- Look -------------------- */
const WHITE = '#FFFFFF';
const INK = '#0B0B0E';
/** Title + tags: AGENCYB, like every Theme13 view. */
const SLOT_FONT = "'AGENCYB', 'Arial Narrow', sans-serif";
const DEFAULT_ACCENT = '#5A2CF0'; // the reference's tag purple; tournament primary wins

/* -------------------- Geometry (reference measured at 1920 wide) -------------------- */
const MAX_COLS = 8;
const CARD = 176; // white logo card at full size
const COL_PITCH = 238; // card + gap
const TAG_W = 0.73; // tag bar width, share of the card
const TAG_H = 42;
const ROW_GAP = 62; // under the tag bar, before the next row of cards
const GRID_TOP = 328;
const GRID_BOTTOM = 1050;
const SIDE = 34;
const TITLE_Y = 118; // title centre line

/* -------------------- Timeline (ms) -------------------- */
const T_TITLE = 60;
const T_CARDS = 420;
const CARD_STAGGER = 55;
const ROW_STAGGER = 160;
const TAG_DELAY = 260;

/* ── dummy teams for the preview button ── */
const DEMO_TAGS = ['NOVA', 'TSM', 'FAZE', 'DRX', 'BTR', 'STE', 'IHC', 'GEN', 'T1', 'DPLUS', 'RRQ', '4AM', 'VAMOS', 'HORAA', 'FLC', 'WBG'];
const DEMO: Team[] = DEMO_TAGS.map((t, i) => ({ _id: `d${i}`, teamTag: t, slot: i + 1, teamLogo: '/def_logo.png' }));

/* flip to true after `ms` (two frames later, so the start state paints first) */
function useAfter(ms: number, key: unknown) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(false);
    let r1 = 0;
    let r2 = 0;
    const t = window.setTimeout(() => {
      r1 = requestAnimationFrame(() => {
        r2 = requestAnimationFrame(() => setOn(true));
      });
    }, ms);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, [ms, key]);
  return on;
}

/** Cards per row, rows and scale so `n` teams fit the grid box. */
export function slotGrid(n: number) {
  const cols = Math.max(1, Math.min(MAX_COLS, n));
  const rows = Math.max(1, Math.ceil(n / MAX_COLS));
  const rowH = CARD + TAG_H + ROW_GAP;
  const scale = Math.min(1, (GRID_BOTTOM - GRID_TOP + ROW_GAP) / (rows * rowH));
  return { cols, rows, scale };
}

const Title: React.FC<{ run: number }> = ({ run }) => {
  const on = useAfter(T_TITLE, run);
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: TITLE_Y,
        transform: `translateY(-50%) scale(${on ? 1 : 0.92})`,
        opacity: on ? 1 : 0,
        transition: 'transform 520ms cubic-bezier(.2,1.3,.4,1), opacity 300ms linear',
        textAlign: 'center',
        fontFamily: SLOT_FONT,
        fontWeight: 900,
        fontSize: 84,
        letterSpacing: '0.02em',
        lineHeight: 1,
        color: WHITE,
        textShadow: '0 4px 14px rgba(0,0,0,.55)',
        whiteSpace: 'nowrap',
      }}
    >
      PLAYING TEAMS
    </div>
  );
};

const SlotCard: React.FC<{ team: Team; at: number; size: number; accent: string; run: number }> = ({ team, at, size, accent, run }) => {
  const card = useAfter(at, run);
  const tag = useAfter(at + TAG_DELAY, run);
  const label = (team.teamTag || team.teamName || '').toUpperCase();
  const tagW = Math.round(size * TAG_W);
  const tagH = Math.round(TAG_H * (size / CARD));
  const fontSize = Math.round(tagH * (label.length <= 4 ? 0.74 : label.length <= 6 ? 0.62 : 0.5));
  const pad = Math.round(size * 0.12);
  return (
    <div style={{ width: size, flex: 'none' }}>
      <div
        style={{
          width: size,
          height: size,
          background: WHITE,
          boxSizing: 'border-box',
          padding: pad,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 10px 22px rgba(0,0,0,.35)',
          transform: card ? 'translateY(0) scale(1)' : 'translateY(24px) scale(.85)',
          opacity: card ? 1 : 0,
          transition: 'transform 480ms cubic-bezier(.2,1.35,.4,1), opacity 220ms linear',
        }}
      >
        <TeamLogo logo={team.teamLogo} flag={team.teamFlag} alt={team.teamName || label} fallback={'/def_logo.png'} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
      </div>
      <div
        style={{
          width: tagW,
          height: tagH,
          background: accent,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: SLOT_FONT,
          fontWeight: 900,
          fontSize,
          letterSpacing: '0.03em',
          lineHeight: 1,
          color: WHITE,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          clipPath: tag ? 'inset(0 0 0 0)' : 'inset(0 100% 0 0)',
          transition: 'clip-path 380ms cubic-bezier(.65,0,.25,1)',
        }}
      >
        {label}
      </div>
    </div>
  );
};

const bySlot = (a: Team, b: Team) => (Number(a.slot) || 999) - (Number(b.slot) || 999);

const Slots: React.FC<SlotsProps> = ({ tournament, matchData }) => {
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const realTeams = matchData?.teams ?? [];
  const teams = (realTeams.length ? [...realTeams].sort(bySlot) : demo ? DEMO : []).slice(0, 32);

  const preview = useCallback(() => {
    setDemo(true);
    setRun((r) => r + 1);
  }, []);

  const accent = tournament?.primaryColor || DEFAULT_ACCENT;
  const { cols, rows, scale } = slotGrid(teams.length);
  const size = Math.round(CARD * scale);
  const gap = Math.round((COL_PITCH - CARD) * scale);
  const rowPitch = Math.round((CARD + TAG_H + ROW_GAP) * scale);
  const rowList = Array.from({ length: rows }, (_, r) => teams.slice(r * cols, r * cols + cols));

  return (
    <div style={{ width: 1920, height: 1080, position: 'relative', overflow: 'visible', fontFamily: FONT, fontWeight: 700 }}>
      {teams.length > 0 ? (
        <div key={`run-${run}`}>
          <Title run={run} />
          {rowList.map((list, r) => {
            const rowW = list.length * size + (list.length - 1) * gap;
            const x0 = Math.max(SIDE, (1920 - rowW) / 2);
            return (
              <div key={r} style={{ position: 'absolute', left: x0, top: GRID_TOP + r * rowPitch, display: 'flex', gap }}>
                {list.map((team, c) => (
                  <SlotCard
                    key={String(team._id ?? team.teamId ?? r * cols + c)}
                    team={team}
                    at={T_CARDS + r * ROW_STAGGER + c * CARD_STAGGER}
                    size={size}
                    accent={accent}
                    run={run}
                  />
                ))}
              </div>
            );
          })}
        </div>
      ) : (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: 120,
            transform: 'translateX(-50%)',
            background: WHITE,
            borderLeft: `10px solid ${accent}`,
            padding: '16px 28px',
            fontSize: 30,
            letterSpacing: '0.14em',
            color: INK,
          }}
        >
          NO MATCH DATA
        </div>
      )}

      {/* ── preview control — outside the 1920×1080 canvas ── */}
      <button
        type="button"
        onClick={preview}
        style={{
          position: 'absolute',
          left: 1940,
          top: 356,
          padding: '10px 16px',
          background: INK,
          color: WHITE,
          border: `2px solid ${accent}`,
          fontFamily: FONT,
          fontWeight: 700,
          fontSize: 18,
          letterSpacing: '0.1em',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        ▶ PREVIEW SLOTS
      </button>
    </div>
  );
};

export default Slots;
