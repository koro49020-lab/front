import React, { createContext, memo, useCallback, useEffect, useRef, useState } from 'react';

// Shared live-table row behaviour, lifted from Theme8/9 LiveStats so the
// older themes (1, 3, 4, 5, 6, 7) move exactly the same way while keeping
// their own HTML / CSS look:
//   · rank climb     — rows sit at top = index × rowH and slide on re-sort
//                      (Theme8/9 EASE_STEP 420 ms)
//   · row entrance   — slide-in from the right, 35 ms stagger (cap 20 rows)
//   · number tick    — pts / kills drop in when they change (key={value})
//   · ELIMINATED     — wipe across the row on the alive → all-dead edge
//   · recall counter — one bolt per player on Rondo (filled = recall left)
// Presentation (colours, fonts, sizes) is passed in by each theme.

export const EASE_STEP = 'cubic-bezier(0.87, 0, 0.13, 1)';
export const DUR_REORDER = 420; // ms

export const LIVE_ROW_KEYFRAMES = `
@keyframes lrxRowIn { from { opacity: 0; transform: translateX(28px); } to { opacity: 1; transform: translateX(0); } }
@keyframes lrxTick  { from { transform: translateY(-35%); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
@keyframes lrxSpent { 0% { transform: scale(1.35); filter: brightness(1.8); } 100% { transform: scale(1); filter: none; } }
.lrx-row   { animation: lrxRowIn 0.4s cubic-bezier(.2,.8,.2,1) both; }
.lrx-tick  { display: inline-block; animation: lrxTick 0.28s cubic-bezier(.2,.8,.2,1) both; }
.lrx-spent { animation: lrxSpent 0.6s cubic-bezier(.2,.8,.2,1) both; transform-box: fill-box; transform-origin: center; }
@media (prefers-reduced-motion: reduce) {
  .lrx-row, .lrx-tick, .lrx-spent { animation: none; }
}
`;

/** Drop once per overlay — the keyframes above. */
export const LiveRowKeyframes: React.FC = () => <style>{LIVE_ROW_KEYFRAMES}</style>;

/** rAF gate: no reorder transition on the first paint (rows would fly in from 0). */
export function useTransitionReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  return ready;
}

export const reorderTransition = (ready: boolean, prop: 'top' | 'transform' = 'top'): string =>
  ready ? `${prop} ${DUR_REORDER}ms ${EASE_STEP}` : 'none';

/**
 * Rows in a FIXED DOM order (by team id) with their live rank index.
 * Position comes only from `top`, so a re-sort never moves DOM nodes:
 * moving a node restarts its CSS animations (the entrance would replay on
 * every row that changed place).
 */
export function stableRows<T extends { _id?: any }>(teams: T[]): Array<{ team: T; index: number }> {
  return teams
    .map((team, index) => ({ team, index }))
    .sort((a, b) => (String(a.team._id) < String(b.team._id) ? -1 : String(a.team._id) > String(b.team._id) ? 1 : 0));
}

/** Entrance stagger fixed at mount, so a reorder never replays the entrance. */
export function useEntranceDelay(index: number): number {
  return useRef(Math.min(index, 20) * 35).current;
}

/** Fires once on the alive → all-dead edge; a recall back to alive clears it. */
export function useEliminationFlash(isAllDead: boolean | undefined) {
  const wasRef = useRef(!!isAllDead);
  const keyRef = useRef(0);
  const [state, setState] = useState<{ show: boolean; key: number }>({ show: false, key: 0 });
  useEffect(() => {
    const dead = !!isAllDead;
    if (dead && !wasRef.current) {
      keyRef.current += 1;
      setState({ show: true, key: keyRef.current });
    }
    if (!dead && wasRef.current) setState((s) => (s.show ? { ...s, show: false } : s));
    wasRef.current = dead;
  }, [isAllDead]);
  const onDone = useCallback(() => setState((s) => ({ ...s, show: false })), []);
  return { show: state.show, key: state.key, onDone };
}

/** Same in / hold / out lifecycle every theme's ELIMINATED overlay uses. */
function useWipePhase(onDone: () => void) {
  const [phase, setPhase] = useState<'in' | 'out'>('in');
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const rafId = requestAnimationFrame(() => setExpanded(true));
    // rAF can be held back (hidden OBS source gate, busy page); start the wipe anyway
    const startTimer = setTimeout(() => setExpanded(true), 50);
    const outTimer = setTimeout(() => setPhase('out'), 2500);
    const doneTimer = setTimeout(() => onDone(), 3300);
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(startTimer);
      clearTimeout(outTimer);
      clearTimeout(doneTimer);
    };
  }, [onDone]);
  return { phase, expanded: phase === 'in' && expanded };
}

const WIPE_IN = 'cubic-bezier(0.22, 1, 0.36, 1)';
const WIPE_OUT = 'cubic-bezier(0.55, 0, 1, 0.45)';

export const eliminatedFontSize = (rowHeight: number) => Math.max(18, Math.round(rowHeight * 0.6));

export interface EliminatedWipeProps {
  rowHeight: number;
  /** Panel colour / gradient — the theme's own. */
  background: string;
  color?: string;
  fontFamily?: string;
  clipPath?: string;
  borderLeft?: string;
  onDone: () => void;
}

/** HTML ELIMINATED wipe — big text (0.6 × row height). */
export const EliminatedWipe = memo(
  ({ rowHeight, background, color = '#ffffff', fontFamily = "'AGENCYB', 'Agency FB', sans-serif", clipPath, borderLeft, onDone }: EliminatedWipeProps) => {
    const { phase, expanded } = useWipePhase(onDone);
    return (
      <div style={{ position: 'absolute', inset: 0, height: rowHeight, zIndex: 20, overflow: 'hidden', pointerEvents: 'none' }}>
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            height: '100%',
            width: expanded ? '100%' : '0%',
            background,
            borderLeft,
            boxSizing: 'border-box',
            clipPath,
            transition: phase === 'in' ? `width 1.5s ${WIPE_IN}` : `width 0.6s ${WIPE_OUT}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          <span
            style={{
              fontFamily,
              fontSize: eliminatedFontSize(rowHeight),
              fontWeight: 700,
              lineHeight: 1,
              color,
              letterSpacing: '0.25em',
              paddingLeft: '0.25em',
              textShadow: '0 2px 8px rgba(0,0,0,0.75), 0 0 2px rgba(0,0,0,0.9)',
              opacity: expanded ? 1 : 0,
              transition: phase === 'in' ? 'opacity 0.4s ease 0.8s' : 'opacity 0.3s ease',
              whiteSpace: 'nowrap',
            }}
          >
            ELIMINATED
          </span>
        </div>
      </div>
    );
  }
);
EliminatedWipe.displayName = 'EliminatedWipe';

export interface EliminatedWipeSvgProps {
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  fontFamily?: string;
  fontSize?: number;
  onDone: () => void;
}

/** SVG ELIMINATED wipe (Theme3) — same timings as the HTML one. */
export const EliminatedWipeSvg = memo(({ x, y, width, height, fill, fontFamily = 'AGENCYB, Arial', fontSize, onDone }: EliminatedWipeSvgProps) => {
  const { phase, expanded } = useWipePhase(onDone);
  const fs = fontSize ?? eliminatedFontSize(height);
  return (
    <g style={{ pointerEvents: 'none' }}>
      <rect
        x={x}
        y={y}
        height={height}
        width={expanded ? width : 0}
        fill={fill}
        style={{ transition: phase === 'in' ? `width 1.5s ${WIPE_IN}` : `width 0.6s ${WIPE_OUT}` }}
      />
      <text
        x={x + width / 2}
        y={y + height / 2}
        dominantBaseline="central"
        textAnchor="middle"
        fontFamily={fontFamily}
        fontSize={fs}
        fontWeight="bold"
        fill="white"
        letterSpacing={Math.round(fs * 0.2)}
        style={{
          opacity: expanded ? 1 : 0,
          transition: phase === 'in' ? 'opacity 0.4s ease 0.8s' : 'opacity 0.3s ease',
          filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.8))',
        }}
      >
        ELIMINATED
      </text>
    </g>
  );
});
EliminatedWipeSvg.displayName = 'EliminatedWipeSvg';

// ─────────────────────────────────────────────
// Recall counter (Rondo) — same rule as Theme2/8/9.
// ─────────────────────────────────────────────
export const RECALLS_PER_PLAYER = 1;
export const recallKey = (p: any): string => String(p?.uId ?? p?._id ?? p?.playerName ?? '');

export interface RecallLeftInfo {
  on: boolean;
  used: Record<string, number>;
}
export const RecallLeftContext = createContext<RecallLeftInfo>({ on: false, used: {} });

export const recallAvailable = (info: RecallLeftInfo, player: any): boolean =>
  (info.used[recallKey(player)] || 0) < RECALLS_PER_PLAYER;

export const BOLT_PATH = 'M7 0 H16 L11.5 12 H16 L4 32 L6.5 17 H0.5 Z'; // 16×32 box

export interface RecallBoltColors {
  fill?: string;
  edge?: string;
  spentFill?: string;
  spentEdge?: string;
}

/** HTML bolt: filled = recall still available, outline = used (pops once on flip). */
export const RecallBolt = ({
  available,
  width,
  height,
  fill = '#0EA5E9',
  edge = '#0369A1',
  spentFill = 'rgba(255,255,255,0.08)',
  spentEdge = 'rgba(160,160,170,0.8)',
}: { available: boolean; width: number; height: number } & RecallBoltColors) => (
  <div
    key={available ? 'a' : 'u'}
    className={available ? undefined : 'lrx-spent'}
    style={{ width, height, flex: 'none', filter: available ? `drop-shadow(0 0 3px ${fill})` : 'none' }}
  >
    <svg width={width} height={height} viewBox="0 0 16 32" preserveAspectRatio="none" style={{ display: 'block' }} aria-hidden>
      <path
        d={BOLT_PATH}
        fill={available ? fill : spentFill}
        stroke={available ? edge : spentEdge}
        strokeWidth={1.2}
        strokeLinejoin="miter"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  </div>
);

/** SVG bolt for SVG-drawn rows (Theme3). */
export const RecallBoltSvg = ({
  available,
  x,
  y,
  width,
  height,
  fill = '#0EA5E9',
  edge = '#0369A1',
  spentFill = 'rgba(255,255,255,0.08)',
  spentEdge = 'rgba(200,200,210,0.85)',
}: { available: boolean; x: number; y: number; width: number; height: number } & RecallBoltColors) => (
  <g transform={`translate(${x}, ${y})`}>
    <g key={available ? 'a' : 'u'} className={available ? undefined : 'lrx-spent'}>
      <svg width={width} height={height} viewBox="0 0 16 32" preserveAspectRatio="none" overflow="visible">
        <path
          d={BOLT_PATH}
          fill={available ? fill : spentFill}
          stroke={available ? edge : spentEdge}
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </g>
  </g>
);

/** Bolt width that fits `n` players in `colWidth`. */
export const boltWidth = (colWidth: number, n: number, gap = 2) =>
  Math.max(8, Math.min(14, Math.floor((colWidth - 8 - (Math.max(1, n) - 1) * gap) / Math.max(1, n))));

/** Default width of the Rondo RECALL column. */
export const RECALL_COL_W = 56;

/**
 * RECALL column for one row (Rondo only — renders nothing elsewhere):
 * one bolt per player, same order as the health bars.
 */
export const RecallColumn = ({
  players,
  height,
  width = RECALL_COL_W,
  dim,
  style,
  ...colors
}: {
  players: any[];
  height: number;
  width?: number;
  dim?: boolean;
  style?: React.CSSProperties;
} & RecallBoltColors) => {
  const info = React.useContext(RecallLeftContext);
  if (!info.on) return null;
  const bw = boltWidth(width, players.length);
  return (
    <div
      style={{
        width,
        flex: 'none',
        alignSelf: 'stretch',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        opacity: dim ? 0.5 : 1,
        position: 'relative',
        zIndex: 3,
        ...style,
      }}
    >
      {players.map((p: any) => (
        <RecallBolt key={p._id ?? recallKey(p)} available={recallAvailable(info, p)} width={bw} height={height} {...colors} />
      ))}
    </div>
  );
};

/** Legend swatch: one filled + one spent bolt. */
export const RecallLegendKey = ({ size = 18, label = 'RECALL', ...colors }: { size?: number; label?: string } & RecallBoltColors) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
    {label}
    <span style={{ display: 'inline-flex', gap: 2 }}>
      <RecallBolt available width={Math.round(size / 2)} height={size} {...colors} />
      <RecallBolt available={false} width={Math.round(size / 2)} height={size} {...colors} />
    </span>
  </span>
);

/** Whole-pixel row height so header + rows + footer always fit (no scaleY squash). */
export function fitRowHeight(rows: number, available: number, max: number, min = 24): number {
  return Math.max(min, Math.min(max, Math.floor(available / Math.max(1, rows))));
}

// ─── Fixed column layout ─────────────────────────────────────────────
// Health bars in the live tables: wider than the old 10 px slivers.
export const HEALTH_BAR_W = 16;
export const HEALTH_BAR_GAP = 3;

export interface LiveCol { left: number; width: number; center: number }

/**
 * Lay out row columns left-to-right with fixed widths (0 = column hidden),
 * so a row's columns add up to the panel exactly and the header labels can
 * be centred over the same numbers instead of hand-tuned offsets.
 */
export function layoutCols<K extends string>(cols: Array<[K, number]>): Record<K, LiveCol> & { total: number } {
  const out = {} as Record<K, LiveCol> & { total: number };
  let x = 0;
  for (const [key, width] of cols) {
    out[key] = { left: x, width, center: x + width / 2 };
    x += width;
  }
  out.total = x;
  return out;
}
