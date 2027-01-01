import React, { useCallback, useEffect, useState } from 'react';
import { formatPrize, ordinal } from '../../shared/prizeFormat';

/* Theme13 — PRIZE POOL.
   Shows the prize pool entered (or pasted as CSV) on the tournament form:
   tournament.prizePool = { total, currency, places[i] = prize for place
   i + 1, wwcd, mvp (most kills), perChicken × perChickenCount, extras }.
   Styled after the "TOTAL PRIZEPOOL / STAGE WISE DISTRIBUTION" reference,
   without its logos or background (transparent canvas):

     ┌──────────────────────────────────────────┬───────────────────┐
     │ TOTAL PRIZE POOL                          ╲  WWCD        500  │  white header, total in the
     │ RS 15,500                                  ╲ MVP · MOST KILLS │  primary colour; slanted
     │                                             ╲ PER CHICKEN 200×8│  accent slab = special awards
     ├────────── POSITION WISE PRIZEPOOL DISTRIBUTION ───────────────┤  black band
     │ 1ST POSITION. │ 2ND POSITION. │ 3RD POSITION. │ …              │  white cards, attached
     │ RS 5,400      │ RS 3,000      │ RS 2,000      │                │  (1st gets an accent bar)
     └───────────────┴───────────────┴───────────────┴────────────────┘
   Cards: up to 5 in one row, up to 10 in two rows, then rows of 8; a partial
   last row shares the full width. Heights shrink to fit 64 places.
   Colours: accent = tournament primary (default purple). Font: AGENCYB.
   Motion: CSS transitions only. "Preview" (outside the 1920×1080 canvas)
   plays a demo from the sample CSV. */

interface Pool {
  total?: number;
  currency?: string;
  places?: number[];
  wwcd?: number;
  /** MVP = most kills */
  mvp?: number;
  perChicken?: number;
  perChickenCount?: number;
  extras?: { label: string; amount: number }[];
}

interface Tournament {
  _id: string;
  tournamentName: string;
  primaryColor?: string;
  secondaryColor?: string;
  prizePool?: Pool | null;
}

interface Props {
  tournament: Tournament;
}

const FONT = "'AGENCYB', 'Arial Narrow', sans-serif";
const WHITE = '#FFFFFF';
const INK = '#0B0B0E';
const GREY = '#5B5D66';
const LINE = '#E4E4EA';
const DEFAULT_ACCENT = '#4B1FB8';

const DEMO: Pool = {
  currency: 'RS',
  places: [5400, 3000, 2000, 1500, 1000],
  perChicken: 200,
  perChickenCount: 8,
  mvp: 500,
  wwcd: 500,
  total: 15500,
};

/* -------------------- Geometry -------------------- */
const PANEL_W = 1600;
const HEAD_H = 290;
const BAND_H = 54;
const CARDS_MAX_H = 1080 - 40 - HEAD_H - BAND_H - 40;
const CARD_MAX = 200;
const SLAB_X = 0.6; // the awards slab starts at 60% of the header

/* -------------------- Colour -------------------- */
type RGB = [number, number, number];
const toRgb = (hex: string): RGB => {
  let h = (hex || '').replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  return Number.isNaN(n) ? [75, 31, 184] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a: RGB, b: RGB, t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;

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

const cardPad = (w: number) => Math.round(Math.min(34, w * 0.09));

/** One amount size and one label size for every card, from the longest of each (so the cards line up). */
export function cardTextSizes(places: number[], currency: string, w: number, h: number) {
  const inner = w - cardPad(w) * 2;
  const digits = Math.max(1, ...places.map((v) => formatPrize(v, currency).length)) + currency.length * 0.5;
  const label = `${ordinal(Math.max(1, places.length))} POSITION.`.length;
  return {
    amount: Math.round(Math.min(h * 0.44, inner / (digits * 0.36))), // AGENCYB digits are narrow
    labelSize: Math.round(Math.min(h * 0.17, inner / (label * 0.45), 38)),
  };
}

/** Card rows for `n` places: cards per full row, rows, card height. */
export function cardGrid(n: number) {
  if (n <= 0) return { cols: 0, rows: 0, cardH: 0 };
  const cols = n <= 5 ? n : n <= 10 ? Math.ceil(n / 2) : n <= 40 ? 8 : 10;
  const rows = Math.ceil(n / cols);
  const cardH = Math.min(CARD_MAX, Math.floor(CARDS_MAX_H / rows));
  return { cols, rows, cardH };
}

/** The special awards, in the order they are listed on the slab. */
export function awardLines(p: Pool): { label: string; amount: number; times?: number }[] {
  const out: { label: string; amount: number; times?: number }[] = [];
  if (Number(p.wwcd) > 0) out.push({ label: 'WWCD', amount: Number(p.wwcd) });
  if (Number(p.mvp) > 0) out.push({ label: 'MVP · MOST KILLS', amount: Number(p.mvp) });
  if (Number(p.perChicken) > 0) out.push({ label: 'PER CHICKEN', amount: Number(p.perChicken), times: Number(p.perChickenCount) || undefined });
  (p.extras || []).forEach((e) => Number(e.amount) > 0 && e.label && out.push({ label: String(e.label).toUpperCase(), amount: Number(e.amount) }));
  return out;
}

const Money: React.FC<{ value: number; currency: string; size: number; color: string; curColor?: string }> = ({ value, currency, size, color, curColor }) => (
  <div style={{ display: 'flex', alignItems: 'baseline', gap: Math.round(size * 0.12), lineHeight: 1, whiteSpace: 'nowrap' }}>
    <span style={{ fontSize: Math.round(size * 0.42), color: curColor || color, letterSpacing: '0.04em' }}>{currency}</span>
    <span style={{ fontSize: size, color, letterSpacing: '0.01em', fontVariantNumeric: 'tabular-nums' }}>{formatPrize(value, currency)}</span>
  </div>
);

const PlaceCard: React.FC<{
  place: number; value: number; currency: string; w: number; h: number; amount: number; labelSize: number;
  accent: string; dark: string; first: boolean; last: boolean; at: number; run: number;
}> = ({ place, value, currency, w, h, amount, labelSize, accent, dark, first, last, at, run }) => {
  const on = useAfter(at, run);
  const label = `${ordinal(place)} POSITION.`;
  const pad = cardPad(w);
  return (
    <div
      data-testid="pp-place-body"
      style={{
        position: 'relative',
        width: w,
        height: h,
        flex: 'none',
        boxSizing: 'border-box',
        background: WHITE,
        borderRight: last ? 'none' : `2px solid ${LINE}`,
        padding: `${Math.round(h * 0.14)}px ${pad}px ${Math.round(h * 0.12)}px`,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        overflow: 'hidden',
        clipPath: on ? 'inset(0 0 0 0)' : 'inset(0 0 100% 0)',
        transition: 'clip-path 480ms cubic-bezier(.65,0,.25,1)',
      }}
    >
      {first && <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 10, background: accent }} />}
      {first && (
        <div style={{ position: 'absolute', right: -Math.round(h * 0.1), top: -Math.round(h * 0.2), fontSize: Math.round(h * 1.1), lineHeight: 1, color: accent, opacity: 0.07 }}>1</div>
      )}
      <div style={{ fontSize: labelSize, color: first ? accent : GREY, letterSpacing: '0.03em', lineHeight: 1, whiteSpace: 'nowrap' }}>{label}</div>
      <div style={{ transform: on ? 'translateY(0)' : 'translateY(30%)', opacity: on ? 1 : 0, transition: 'transform 520ms cubic-bezier(.2,1.3,.4,1) 120ms, opacity 260ms linear 120ms' }}>
        <Money value={value} currency={currency} size={amount} color={first ? accent : dark} curColor={GREY} />
      </div>
    </div>
  );
};

const PrizePool: React.FC<Props> = ({ tournament }) => {
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);
  const preview = useCallback(() => {
    setDemo(true);
    setRun((r) => r + 1);
  }, []);

  const real = tournament?.prizePool;
  const hasReal =
    !!real &&
    ((Number(real.total) || 0) > 0 || (real.places || []).some((v) => Number(v) > 0) || awardLines(real).length > 0);
  const pool = hasReal ? real! : demo ? DEMO : null;

  const accent = tournament?.primaryColor || DEFAULT_ACCENT;
  const rgb = toRgb(accent);
  const dark = mix(rgb, [0, 0, 0], 0.45);
  const light = mix(rgb, [255, 255, 255], 0.22);

  const headOn = useAfter(60, run);
  const totalOn = useAfter(320, run);
  const slabOn = useAfter(520, run);
  const bandOn = useAfter(700, run);

  const places = (pool?.places || []).map((v) => Number(v) || 0).filter((v, i, a) => v > 0 || a.slice(i).some((x) => Number(x) > 0));
  const currency = String(pool?.currency || 'USD').toUpperCase();
  const awards = pool ? awardLines(pool) : [];
  const awardsSum = awards.reduce((a, x) => a + x.amount * (x.times || 1), 0);
  const total = Number(pool?.total) || places.reduce((a, b) => a + b, 0) + awardsSum;

  const grid = cardGrid(places.length);
  const rowsList: number[][] = Array.from({ length: grid.rows }, (_, r) => places.slice(r * grid.cols, r * grid.cols + grid.cols));
  const cardsH = grid.rows * grid.cardH;
  const panelH = HEAD_H + BAND_H + cardsH;
  const top = Math.max(30, Math.round((1080 - panelH) / 2));
  const left = (1920 - PANEL_W) / 2;

  // the total fits the white part of the header (left of the slab)
  const totalText = formatPrize(total, currency);
  const headW = PANEL_W * (awards.length ? SLAB_X : 0.86) - 90;
  const totalSize = Math.min(150, Math.floor(headW / ((totalText.length + currency.length * 0.5) * 0.5)));
  const awardSize = Math.min(46, Math.floor((HEAD_H - 60) / Math.max(1, awards.length) / 1.55));

  return (
    <div style={{ width: 1920, height: 1080, position: 'relative', overflow: 'visible', fontFamily: FONT, fontWeight: 700 }}>
      {pool ? (
        <div key={`run-${run}`} style={{ position: 'absolute', left, top, width: PANEL_W, filter: 'drop-shadow(0 24px 40px rgba(0,0,0,.45))' }}>
          {/* ── header: white, total in the primary colour ── */}
          <div
            style={{
              position: 'relative',
              height: HEAD_H,
              background: `repeating-linear-gradient(135deg, rgba(0,0,0,.025) 0 2px, transparent 2px 16px), linear-gradient(180deg, #FFFFFF, #F1F1F5)`,
              overflow: 'hidden',
              clipPath: headOn ? 'inset(0 0 0 0)' : 'inset(0 100% 0 0)',
              transition: 'clip-path 620ms cubic-bezier(.65,0,.25,1)',
            }}
          >
            <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 14, background: accent }} />
            <div style={{ position: 'absolute', left: 64, top: 34, fontSize: 54, lineHeight: 1, color: INK, letterSpacing: '0.05em' }}>TOTAL PRIZE POOL</div>
            <div
              data-testid="pp-total"
              style={{
                position: 'absolute',
                left: 60,
                bottom: 22,
                color: accent,
                transform: totalOn ? 'translateY(0)' : 'translateY(24px)',
                opacity: totalOn ? 1 : 0,
                transition: 'transform 560ms cubic-bezier(.2,1.3,.4,1), opacity 260ms linear',
              }}
            >
              <Money value={total} currency={currency} size={totalSize} color={accent} />
            </div>

            {/* ── slanted accent slab: the special awards ── */}
            <div
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                right: 0,
                width: PANEL_W * (1 - SLAB_X) + 80,
                background: `repeating-linear-gradient(135deg, rgba(255,255,255,.07) 0 3px, transparent 3px 18px), linear-gradient(120deg, ${light}, ${accent} 55%, ${dark})`,
                clipPath: 'polygon(80px 0, 100% 0, 100% 100%, 0 100%)',
                transform: slabOn ? 'translateX(0)' : 'translateX(105%)',
                transition: 'transform 640ms cubic-bezier(.65,0,.25,1)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: Math.round(awardSize * 0.35),
                padding: '0 56px 0 130px',
                boxSizing: 'border-box',
              }}
            >
              {awards.map((a) => (
                <div key={a.label} data-testid="pp-award" style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, lineHeight: 1, whiteSpace: 'nowrap' }}>
                  <span style={{ fontSize: Math.round(awardSize * 0.62), color: 'rgba(255,255,255,.82)', letterSpacing: '0.06em', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.label}</span>
                  <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <Money value={a.amount} currency={currency} size={awardSize} color={WHITE} curColor="rgba(255,255,255,.75)" />
                    {a.times ? <span style={{ fontSize: Math.round(awardSize * 0.6), color: 'rgba(255,255,255,.82)' }}>× {a.times}</span> : null}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* ── black band ── */}
          {places.length > 0 && (
            <div
              style={{
                height: BAND_H,
                background: INK,
                color: WHITE,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 26,
                letterSpacing: '0.34em',
                lineHeight: 1,
                whiteSpace: 'nowrap',
                clipPath: bandOn ? 'inset(0 0 0 0)' : 'inset(0 50% 0 50%)',
                transition: 'clip-path 520ms cubic-bezier(.65,0,.25,1)',
              }}
            >
              POSITION WISE PRIZEPOOL DISTRIBUTION
            </div>
          )}

          {/* ── white position cards, attached ── */}
          {rowsList.map((list, r) => {
            const w = PANEL_W / list.length;
            // sizes from the narrowest cards (full rows), the same on every card
            const sizes = cardTextSizes(places, currency, PANEL_W / grid.cols, grid.cardH);
            return (
              <div key={r} style={{ display: 'flex', borderTop: r ? `2px solid ${LINE}` : 'none' }}>
                {list.map((v, c) => {
                  const place = r * grid.cols + c + 1;
                  return (
                    <PlaceCard
                      key={place}
                      place={place}
                      value={v}
                      currency={currency}
                      w={w}
                      h={grid.cardH - (r ? 2 : 0)}
                      amount={sizes.amount}
                      labelSize={sizes.labelSize}
                      accent={accent}
                      dark={dark}
                      first={place === 1}
                      last={c === list.length - 1}
                      at={860 + r * 160 + c * 70}
                      run={run}
                    />
                  );
                })}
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
            letterSpacing: '0.1em',
            color: INK,
            whiteSpace: 'nowrap',
          }}
        >
          NO PRIZE POOL · ADD IT ON THE TOURNAMENT FORM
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
        ▶ PREVIEW PRIZE POOL
      </button>
    </div>
  );
};

export default PrizePool;
