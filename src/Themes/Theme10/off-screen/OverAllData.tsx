// THEME10 TOTAL POINTS RANKING — overall standings with a column per match.
// NOTE: PublicThemeRenderer owns the single socket. Standings are the shared
// buildOverallStandings (official tie-break, real rank change); pages from
// useRankingPager (8 rows a page).
//
// SUM column: the controller below the 1080 frame (overallSum.ts, saved in
// this browser) folds the ticked matches into ONE column ("M1-12") holding
// each team's points over those matches.
// The other match columns (M13, M14, …) are the matches picked in DisplayHud's
// schedule selection, the same picks Schedule / HighlightSchedule use; with
// none picked, every match of the round (up to 8) — minus the summed ones. A
// match not played yet shows "-". No WWCD column.
//
//                      TOTAL POINTS RANKING
//                  [ROUND DAY n][MATCH n / N]
//   ┌ #1  [players]   [logo] RoW          TOTAL PTS 34 ┐
//   RANK  TEAM     M1-12  M13  M14 …  PLACE  ELIMS  TOTAL PTS
//   ▲ #9  [logo] AUR  123    1    -     5      9      14
import React, { useMemo, useRef, useState } from 'react';
import { buildOverallStandings, isMatchPlayed } from '../../shared/hooks/officialStandings';
import { rankingPageCount, useRankingPager } from '../../shared/hooks/rankingPager';
import { FloatingScheduleControls } from '../../shared/scheduleBox';
import { usePalette } from '../shell';
import {
  Title, Photo, Stage, Slab, TeamMark, useAfter, useSteps, useCountUp, demoTeams, num,
  TEXT_SHADOW, type RoundLike, type MatchLike,
} from '../kit';
import { rangeLabel, setSummed, useSummed } from '../overallSum';
import { RankTable } from './MatchData';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string };
  round?: (RoundLike & { _id?: string }) | null;
  match?: MatchLike | null;
  overallData?: any;
  matches?: MatchLike[];
  matchDatas?: any[];
  selectedScheduleMatches?: string[];
}

const PER_PAGE = 8;
const MAX_COLS = 8;
const BAND = { left: 120, top: 260, w: 1680, h: 220 };
/** #1 band photos: space left above the heads, and each photo's size. */
const PHOTO = { gapTop: 20, w: 190, step: 132, left: 215 };
const SUM_W = 130;

const keyOf = (t: any) => String(t?.teamId ?? t?._id ?? '');
const noOf = (m: any) => num(m?.matchNo ?? m?._matchNo);

/** This team's points in one match ('-' when not played / not in it). */
const pointsIn = (md: any, teamId: string): number | string => {
  if (!md || !isMatchPlayed(md)) return '-';
  const t = (md.teams || []).find((x: any) => keyOf(x) === teamId);
  if (!t) return '-';
  return num(t.placePoints) + (t.players || []).reduce((s: number, p: any) => s + num(p.killNum), 0);
};

/** This team's points over several matches ('-' when it played none of them). */
export const pointsSum = (mds: any[], teamId: string): number | string => {
  let total = 0;
  let any = false;
  for (const md of mds) {
    const v = pointsIn(md, teamId);
    if (typeof v === 'number') { total += v; any = true; }
  }
  return any ? total : '-';
};

/* ---------------- controller (below the 1080 frame) ---------------- */
const btn = (primary: string, on = true): React.CSSProperties => ({
  padding: '7px 10px', border: 0, borderRadius: 6, cursor: 'pointer', font: '700 12px system-ui, sans-serif',
  color: '#fff', background: on ? primary : 'rgba(255,255,255,0.12)',
});

export const SumController = ({ primary, all, summed, onChange, onPreview }: {
  primary: string;
  all: { id: string; no: number; played: boolean }[];
  summed: string[];
  onChange: (ids: string[]) => void;
  onPreview: () => void;
}) => {
  const set = new Set(summed);
  const label = rangeLabel(all.filter((x) => set.has(x.id)).map((x) => x.no));
  const lab: React.CSSProperties = { font: '600 12px system-ui, sans-serif', color: 'rgba(255,255,255,0.7)', padding: '0 4px' };
  const sep = <span style={{ width: 1, height: 24, background: 'rgba(255,255,255,0.2)', margin: '0 4px' }} />;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, padding: '0 6px' }}>
      <span style={lab} title="Ticked matches become ONE column with each team's points summed; the other matches keep a column each">SUM INTO ONE COLUMN</span>
      {all.map((x) => (
        <button
          key={x.id}
          type="button"
          onClick={() => onChange(set.has(x.id) ? summed.filter((id) => id !== x.id) : [...summed, x.id])}
          style={{ ...btn(primary, set.has(x.id)), opacity: x.played || set.has(x.id) ? 1 : 0.55 }}
          title={x.played ? 'Played' : 'Not played yet'}
        >
          M{x.no}
        </button>
      ))}
      {!all.length && <span style={lab}>no matches in this round</span>}
      {sep}
      <button type="button" onClick={() => onChange(all.filter((x) => x.played).map((x) => x.id))} style={btn(primary, false)} title="Sum every played match">ALL PLAYED</button>
      <button type="button" onClick={() => onChange([])} style={btn(primary, false)} title="No sum column">CLEAR</button>
      <span style={{ font: '700 13px system-ui, sans-serif', color: '#fff', minWidth: 64, textAlign: 'center' }}>{label || 'NO SUM'}</span>
      {sep}
      <button type="button" onClick={onPreview} style={btn(primary, false)} title="Replay the opening (demo data when there is no match yet)">▶ PREVIEW</button>
    </span>
  );
};

/* ---------------- the screen ---------------- */
const OverAllData: React.FC<Props> = ({ tournament, round, match, overallData, matches = [], matchDatas = [], selectedScheduleMatches }) => {
  const pal = usePalette(tournament?.primaryColor, tournament?.secondaryColor);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const roundKey = String(round?._id ?? 'round');
  const summedIds = useSummed(roundKey);

  // every match of the round + its match data (by matchId, else by index), in match order
  const merged = useMemo(() => {
    const byId = new Map(matchDatas.filter((d) => d?.matchId != null).map((d) => [String(d.matchId), d]));
    return matches
      .map((m, i) => ({ m, md: byId.get(String(m._id)) ?? (matchDatas[i]?.matchId == null ? matchDatas[i] : undefined) }))
      .sort((a, b) => noOf(a.m) - noOf(b.m));
  }, [matches, matchDatas]);

  // the summed matches (one column) and the rest (a column each)
  const { sumCols, columns } = useMemo(() => {
    const sumSet = new Set(summedIds);
    const sums = merged.filter((z) => sumSet.has(String(z.m._id)));
    const rest = merged.filter((z) => !sumSet.has(String(z.m._id)));
    const picked = selectedScheduleMatches?.length ? rest.filter((z) => selectedScheduleMatches.includes(String(z.m._id))) : rest;
    return { sumCols: sums, columns: picked.slice(0, MAX_COLS) };
  }, [merged, summedIds, selectedScheduleMatches]);

  const real = useMemo(() => buildOverallStandings(matchDatas as any, overallData) as any[], [matchDatas, overallData]);
  const demoMds = useMemo(() => [demoTeams(16), demoTeams(16).reverse()].map((teams, i) => ({ _id: `dm${i}`, matchNo: i + 1, teams })), []);
  const rows: any[] = real.length ? real : demo ? (buildOverallStandings(demoMds as any) as any[]) : [];
  const cols = real.length ? columns : demo ? demoMds.map((md) => ({ m: { matchNo: md.matchNo }, md })) : [];
  const sums = real.length ? sumCols : [];
  const sumLabel = rangeLabel(sums.map((z) => noOf(z.m)));
  const sumMds = sums.map((z) => z.md);

  const pages = rankingPageCount('Theme10', 'OverAllData', rows.length);
  const page = useRankingPager('OverAllData', pages, 15_000);
  const pageRows = rows.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
  const leader = rows[0];

  // the leader's roster (photos) from the latest match it played
  const leaderTeam = useMemo(() => {
    if (!leader) return null;
    const id = keyOf(leader);
    const src = real.length ? matchDatas : demoMds;
    for (let i = src.length - 1; i >= 0; i--) {
      const t = (src[i]?.teams || []).find((x: any) => keyOf(x) === id && x.players?.length);
      if (t) return t;
    }
    return null;
  }, [leader, real.length, matchDatas, demoMds]);

  const key = `${run}-${page}`;
  const head = useAfter(80, key);
  const s = useSteps(300, key);
  const totalOn = useAfter(1100, key);
  const total = useCountUp(num(leader?.totalScore), totalOn, 1100);

  const hasSum = !!sumLabel;
  const colW = Math.max(62, Math.min(110, Math.floor((hasSum ? 600 : 730) / Math.max(1, cols.length))));
  const widths = [...(hasSum ? [SUM_W] : []), ...cols.map(() => colW), 120, 120, 160];
  const heads = [...(hasSum ? [sumLabel] : []), ...cols.map((c: any) => `M${noOf(c.m)}`), 'PLACE', 'ELIMS', 'TOTAL PTS'];
  const onPreview = () => { if (!real.length) setDemo(true); setRun((r) => r + 1); };
  const ctlList = merged.map((z) => ({ id: String(z.m._id), no: noOf(z.m), played: !!z.md && isMatchPlayed(z.md) }));

  return (
    <div ref={canvasRef} style={{ position: 'relative', width: 1920, height: 1080 }}>
      <Stage pal={pal}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 40, display: 'flex', justifyContent: 'center' }}>
          <Title white="TOTAL POINTS" colour="RANKING" pal={pal} round={round} match={match} total={matches.length} on={head} size={120} />
        </div>

        {leader && (
          <Slab w={BAND.w} h={BAND.h} s={s} offset={0} bg={`linear-gradient(90deg, ${pal.dark} 0%, ${pal.block} 55%, ${pal.dark} 100%)`} style={{ left: BAND.left, top: BAND.top }}>
            <span style={{ position: 'absolute', left: 40, top: 40, fontSize: 130, lineHeight: 1, color: '#fff', fontStyle: 'italic', textShadow: TEXT_SHADOW }}>#1</span>
            {(leaderTeam?.players || []).slice(0, 4).map((p: any, i: number) => (
              <Photo key={p._id ?? i} url={p.picUrl} on={s[2]} delay={i * 100} fade={false} style={{ position: 'absolute', left: PHOTO.left + i * PHOTO.step, bottom: 0, width: PHOTO.w, height: BAND.h - PHOTO.gapTop }} />
            ))}
            <div style={{ position: 'absolute', left: PHOTO.left + 3 * PHOTO.step + PHOTO.w + 30, top: 0, bottom: 0, display: 'flex', alignItems: 'center' }}>
              <TeamMark logo={leader.teamLogo} flag={leader.teamFlag} tag={leader.teamTag} size={110} font={100} />
            </div>
            <div style={{ position: 'absolute', right: 50, top: 0, bottom: 0, display: 'flex', alignItems: 'center', gap: 22, color: '#fff', textShadow: TEXT_SHADOW }}>
              <span style={{ fontSize: 76, lineHeight: 1 }}>TOTAL PTS</span>
              <span style={{ fontSize: 110, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{Math.round(total)}</span>
            </div>
          </Slab>
        )}

        {rows.length > 0 && (
          <RankTable
            pal={pal}
            run={key}
            left={BAND.left}
            top={BAND.top + BAND.h + 24}
            w={BAND.w}
            rowH={60}
            heads={heads}
            colW={widths}
            showChange
            fullName
            rows={pageRows.map((t) => ({
              key: keyOf(t),
              rank: num(t.rank),
              change: t.rankChange ?? null,
              team: t,
              cells: [
                ...(hasSum ? [pointsSum(sumMds, keyOf(t))] : []),
                ...cols.map((c: any) => pointsIn(c.md, keyOf(t))),
                num(t.totalPlacePoints), num(t.totalKills), num(t.totalScore),
              ],
            }))}
          />
        )}
      </Stage>
      <FloatingScheduleControls anchorRef={canvasRef} primary={pal.block} showSize={false} caption="OVERALL">
        <SumController primary={pal.block} all={ctlList} summed={summedIds} onChange={(ids) => setSummed(roundKey, ids)} onPreview={onPreview} />
      </FloatingScheduleControls>
    </div>
  );
};

export default OverAllData;
