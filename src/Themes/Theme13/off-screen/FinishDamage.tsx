// THEME13 FINISH & DAMAGE REPORT: this match's finishes (kills) and damage per
// team as a bar graph. Styled after the BGIS "FINISH & DAMAGE REPORT" screen.
//
//                    FINISH & DAMAGE REPORT
//                           MATCH 1
//      19                                                          ┌─┐
//      ▮ 3607   16                                                 │D│ gold = DAMAGE
//      ▮ ▮      ▮ 3100        …                                    │F│ accent = FINISHES
//      ▮ ▮      ▮ ▮                                                └─┘
//     ┌────┐   ┌────┐                                           (legend)
//     │LOGO│   │LOGO│   white logo card, accent tag strip
//     └TAG─┘   └TAG─┘
//
// Teams are in this match's standings order (computeMatchStandings), so no new
// data. Each series scales to its own best value, like the reference.
// Damage = sum of players' `damage`. It only comes from the API; with no
// damage at all (manual rounds) only the FINISHES bars show.
// Transparent canvas: no stage background, no tournament logo (user's ask).
// Motion: CSS transitions only. PREVIEW (outside the 1920×1080 canvas) replays,
// with demo teams when there is no data.
import React, { useMemo, useState } from 'react';
import { computeMatchStandings } from '../../shared/hooks/officialStandings';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { TwoTone, NoData, usePal, useAfter, demoTeams, num, tagOf } from '../screen';
import { FONT, FONT_HEAD, WHITE, INK, hexA, previewBtn } from '../kit';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string };
  round?: any;
  match?: { matchNo?: number; _matchNo?: number } | null;
  matchData?: { _id?: string; teams?: any[] } | null;
}

/* -------------------- Geometry -------------------- */
export const CHART_L = 60;
export const CHART_R = 1770; // legend sits right of this
const BASE_Y = 870; // bars stand on this line (top of the logo cards)
const BAR_TOP = 330; // the best value's bar reaches up to here
const BAR_MAX = BASE_Y - BAR_TOP;
const CARD_H = 104;
const TAG_H = 36;
const GOLD_HI = '#FFD86A';
const GOLD = '#E2B547';

export interface ReportRow { key: string; tag: string; logo?: string; flag?: string; finishes: number; damage: number }

/** Rows in standings order, with finishes + damage. */
export function reportRows(matchData: { teams?: any[] } | null | undefined): ReportRow[] {
  return (computeMatchStandings(matchData as any) as any[]).map((t, i) => ({
    key: String(t.teamId ?? t._id ?? i),
    tag: tagOf(t),
    logo: t.teamLogo,
    flag: t.teamFlag,
    finishes: num(t.totalKills),
    damage: Math.round(num(t.totalDamage)),
  }));
}

/** Bar height for `v` out of `max` (a 4 px stub for 0 so the column still reads). */
export const barH = (v: number, max: number): number => (max > 0 && v > 0 ? Math.max(8, Math.round((v / max) * BAR_MAX)) : 4);

const demoData = () => ({
  teams: demoTeams(16).map((t, i) => ({
    ...t,
    players: (t.players || []).map((p: any, k: number) => ({ ...p, killNum: Math.max(0, 6 - k - Math.floor(i / 3)), damage: Math.max(40, 1100 - i * 60 - k * 140) })),
  })),
});

/* -------------------- One team column -------------------- */
const Column: React.FC<{
  r: ReportRow; x: number; w: number; i: number; on: boolean; maxF: number; maxD: number; showDamage: boolean; accent: string; light: string; dark: string;
}> = ({ r, x, w, i, on, maxF, maxD, showDamage, accent, light, dark }) => {
  const cardW = Math.max(30, w - Math.min(14, w * 0.12));
  const barW = Math.round(Math.min(40, w * (showDamage ? 0.24 : 0.34)));
  const gap = Math.round(Math.min(10, w * 0.06));
  const valSize = Math.round(Math.min(40, Math.max(18, w * 0.34)));
  const tagSize = Math.round(Math.min(28, cardW / (Math.max(2, r.tag.length) * 0.5)));
  const delay = 200 + i * 60;
  const bar = (v: number, max: number, bg: string, testId: string) => {
    const h = barH(v, max);
    return (
      <div style={{ position: 'relative', width: barW, height: h }}>
        <div
          data-testid={testId}
          data-value={v}
          style={{
            position: 'absolute', inset: 0, background: bg, transformOrigin: 'bottom',
            transform: on ? 'scaleY(1)' : 'scaleY(0)', transition: `transform 700ms cubic-bezier(.2,.8,.2,1) ${delay}ms`,
            boxShadow: '0 0 18px rgba(0,0,0,.35)',
          }}
        />
        <span
          style={{
            position: 'absolute', left: '50%', bottom: h + 8, transform: 'translateX(-50%) rotate(180deg)', writingMode: 'vertical-rl',
            fontSize: valSize, lineHeight: 1, color: WHITE, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums',
            textShadow: '0 3px 10px rgba(0,0,0,.6)', opacity: on ? 1 : 0, transition: `opacity 300ms linear ${delay + 550}ms`,
          }}
        >
          {v}
        </span>
      </div>
    );
  };
  return (
    <div data-testid="fd-col" style={{ position: 'absolute', left: x, top: 0, width: w, height: 1080 }}>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 1080 - BASE_Y, display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap }}>
        {bar(r.finishes, maxF, `linear-gradient(180deg, ${light}, ${accent} 60%, ${dark})`, 'fd-fin')}
        {showDamage && bar(r.damage, maxD, `linear-gradient(180deg, ${GOLD_HI}, ${GOLD})`, 'fd-dmg')}
      </div>
      <div
        style={{
          position: 'absolute', left: (w - cardW) / 2, top: BASE_Y, width: cardW,
          opacity: on ? 1 : 0, transform: on ? 'translateY(0)' : 'translateY(30px)',
          transition: `opacity 300ms linear ${i * 60}ms, transform 500ms cubic-bezier(.2,1.2,.4,1) ${i * 60}ms`,
        }}
      >
        <div style={{ height: CARD_H, background: WHITE, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 10, boxSizing: 'border-box' }}>
          <TeamLogo logo={r.logo} flag={r.flag} fallback="/def_logo.png" alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
        </div>
        <div style={{ height: TAG_H, background: accent, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <span style={{ fontSize: tagSize, lineHeight: 1, color: WHITE, whiteSpace: 'nowrap' }}>{r.tag}</span>
        </div>
      </div>
    </div>
  );
};

/* -------------------- Legend (right edge) -------------------- */
const Legend: React.FC<{ showDamage: boolean; accent: string; light: string; on: boolean }> = ({ showDamage, accent, light, on }) => {
  const item = (label: string, bg: string) => (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <span style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)', fontSize: 30, lineHeight: 1, letterSpacing: '0.08em', color: WHITE }}>{label}</span>
      <span style={{ width: 28, height: 66, background: bg }} />
    </div>
  );
  return (
    <div
      data-testid="fd-legend"
      style={{
        position: 'absolute', left: CHART_R + 30, bottom: 1080 - BASE_Y - TAG_H - CARD_H, width: 70, padding: '24px 0',
        background: hexA(INK, 0.55), display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 40,
        opacity: on ? 1 : 0, transition: 'opacity 400ms linear 300ms',
      }}
    >
      {showDamage && item('DAMAGE', `linear-gradient(180deg, ${GOLD_HI}, ${GOLD})`)}
      {item('FINISHES', `linear-gradient(180deg, ${light}, ${accent})`)}
    </div>
  );
};

const FinishDamage: React.FC<Props> = ({ tournament, match, matchData }) => {
  const pal = usePal(tournament);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);
  const real = useMemo(() => reportRows(matchData), [matchData]);
  const rows = real.length ? real : demo ? reportRows(demoData()) : [];
  const head = useAfter(120, run);
  const on = useAfter(350, `${run}-${rows.length}`);

  const maxF = Math.max(0, ...rows.map((r) => r.finishes));
  const maxD = Math.max(0, ...rows.map((r) => r.damage));
  const showDamage = maxD > 0;
  const colW = rows.length ? (CHART_R - CHART_L) / rows.length : 0;
  const matchNo = match?.matchNo ?? match?._matchNo;

  return (
    <div data-testid="fd-root" style={{ width: 1920, height: 1080, position: 'relative', overflow: 'visible', fontFamily: FONT, color: WHITE, background: 'transparent' }}>
      {rows.length === 0 ? (
        <NoData text="NO MATCH DATA" pal={pal} />
      ) : (
        <>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 70, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
            <TwoTone white="FINISH & DAMAGE" colour="REPORT" pal={pal} size={104} on={head} align="center" />
            {matchNo != null && (
              <span style={{ fontFamily: FONT_HEAD, fontSize: 44, lineHeight: 1, letterSpacing: '0.06em', color: hexA(WHITE, 0.72), opacity: head ? 1 : 0, transition: 'opacity 400ms linear 200ms' }}>
                MATCH {matchNo}
              </span>
            )}
          </div>
          {rows.map((r, i) => (
            <Column
              key={r.key} r={r} i={i} x={CHART_L + i * colW} w={colW} on={on} maxF={maxF} maxD={maxD} showDamage={showDamage}
              accent={pal.gold} light={pal.lilac} dark={pal.violet}
            />
          ))}
          <Legend showDamage={showDamage} accent={pal.gold} light={pal.lilac} on={on} />
        </>
      )}
      <button type="button" onClick={() => { if (!real.length) setDemo(true); setRun((r) => r + 1); }} style={previewBtn(20, 1100)}>▶ PREVIEW FINISH &amp; DAMAGE</button>
    </div>
  );
};

export default FinishDamage;
