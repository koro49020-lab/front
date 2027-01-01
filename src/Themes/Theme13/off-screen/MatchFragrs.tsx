// THEME13 · TOP 5 FRAGGERS (this match) — BGIS "TOP PLAYERS" style
// (reference: the user's "top 5.PNG").
//
//                        TOP PLAYERS
//                          MATCH 1
//   ┌╱────────────┐
//   │ logo        │  ┌╱────────┐ ┌╱────────┐ ┌╱────────┐ ┌╱────────┐
//   │   photo #1  │  │ photo #2│ │ photo #3│ │ photo #4│ │ photo #5│
//   ├  NAME       ┤  ├ NAME    ┤ ├ NAME    ┤ ├ NAME    ┤ ├ NAME    ┤
//   │FINISHES    9│  │FINISHES │ │ …       │ │ …       │ │ …       │   #1: accent box
//   │SURV. TIME  …│  │SURV.TIME│ │         │ │         │ │         │   #2–#5: dark box
//   │DAMAGE      …│  │DAMAGE   │ │         │ │         │ │         │
//   │KNOCKS      …│  │KNOCKS   │ │         │ │         │ │         │
//
// The cards + 2-step animation live in ../cards.tsx (shared with OverallFrags).
// The order is the shared single-match Fragger Score (buildFraggerPool +
// computeFraggerScores + compareFraggerScore), as in every other theme.
// Manual event (round API off): FINISHES and KILL SHARE only.
//
// No background of its own: the canvas is transparent, so the DisplayHud
// DEFAULT BACKGROUND (or the tournament's own background) shows behind it.
import React, { useMemo, useState } from 'react';
import { MatchData } from '../../shared/hooks/unsortteams';
import { buildFraggerPool, computeFraggerScores, compareFraggerScore } from '../../shared/hooks/fraggerScore';
import { cdnImg } from '../../shared/cdnImage';
import { manualMode, WHITE, FONT, previewBtn } from '../kit';
import { NoData, usePal, useAfter, num } from '../screen';
import { PlayerStatCard, TitleBlock, StatDef, STEP2, mmss, topFiveLeft } from '../cards';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string };
  round?: { apiEnable?: boolean; roundName?: string } | null;
  match?: { matchNo?: number; _matchNo?: number } | null;
  matchData?: MatchData | null;
}

interface Fragger {
  key: string;
  playerName: string;
  picUrl?: string;
  teamTag: string;
  teamLogo?: string;
  teamFlag?: string;
  kills: number;
  damage: number;
  knocks: number;
  survival: number;
  teamKills: number;
}

const DEMO: Fragger[] = [
  { name: 'WFXGOTENN', tag: 'WF', k: 9, s: 1622, d: 1571, n: 10, t: 19 },
  { name: 'IQOORNTXPAIN09', tag: 'RNTX', k: 7, s: 1581, d: 1325, n: 9, t: 12 },
  { name: 'IQOOXOGATTANKI', tag: 'OG', k: 7, s: 1631, d: 1216, n: 5, t: 11 },
  { name: 'WFXSPRAYGOD', tag: 'WF', k: 6, s: 1693, d: 1212, n: 5, t: 19 },
  { name: 'IQOOSOULLEGITT', tag: 'SOUL', k: 6, s: 1296, d: 671, n: 4, t: 10 },
].map((x, i) => ({ key: `demo${i}`, playerName: x.name, picUrl: '', teamTag: x.tag, teamLogo: '/def_logo.png', kills: x.k, damage: x.d, knocks: x.n, survival: x.s, teamKills: x.t }));

const MatchFragrs: React.FC<Props> = ({ tournament, round, match, matchData }) => {
  const pal = usePal(tournament);
  const manual = manualMode(round);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const real = useMemo<Fragger[]>(() => {
    if (!matchData?.teams?.length) return [];
    const scored = computeFraggerScores(buildFraggerPool([matchData] as any)).sort(compareFraggerScore);
    return scored.slice(0, 5).map((p: any) => {
      const teamKills =
        (matchData.teams as any[])
          .find((t: any) => t.teamTag === p.teamTag)
          ?.players?.reduce((s: number, pl: any) => s + num(pl.killNum), 0) || 0;
      return {
        key: String(p.key ?? p._id),
        playerName: p.playerName,
        picUrl: p.picUrl ?? p.latestPlayerRaw?.picUrl,
        teamTag: p.teamTag,
        teamLogo: p.teamLogo,
        teamFlag: p.teamFlag,
        kills: num(p.totalKills),
        damage: num(p.totalDamage),
        knocks: num(p.totalKnockouts),
        survival: num(p.totalSurvivalTime),
        teamKills,
      };
    });
  }, [matchData]);

  const players = real.length ? real : demo ? DEMO : [];
  const playKey = `${run}-${players.map((p) => p.key).join('|')}`;
  const head = useAfter(100, playKey);
  const step2 = useAfter(STEP2 * 1000, playKey);
  const matchNo = match?.matchNo ?? match?._matchNo;

  const statsFor = (f: Fragger): StatDef[] =>
    manual
      ? [
          { label: 'FINISHES', value: f.kills },
          { label: 'KILL SHARE', value: f.teamKills > 0 ? (f.kills / f.teamKills) * 100 : 0, fmt: (v) => `${Math.round(v)}%` },
        ]
      : [
          { label: 'FINISHES', value: f.kills },
          { label: 'SURV. TIME', value: f.survival, fmt: mmss },
          { label: 'DAMAGE', value: f.damage },
          { label: 'KNOCKS', value: f.knocks },
        ];

  return (
    <div data-testid="t13-frag-root" style={{ width: 1920, height: 1080, position: 'relative', overflow: 'visible', fontFamily: FONT, color: WHITE, background: 'transparent' }}>
      {tournament?.torLogo && (
        <img src={cdnImg(tournament.torLogo, 'torLogo')} alt="" style={{ position: 'absolute', right: 48, top: 34, height: 70, maxWidth: 240, objectFit: 'contain', zIndex: 5 }} />
      )}
      {!players.length ? (
        <NoData text="WAITING FOR MATCH DATA" pal={pal} />
      ) : (
        <>
          <TitleBlock title="TOP PLAYERS" sub={matchNo != null ? `MATCH ${matchNo}` : String(round?.roundName || '').toUpperCase()} on={head} playKey={playKey} />
          {players.map((f, i) => (
            <PlayerStatCard key={`f-${playKey}-${f.key}`} f={f} rank={i + 1} stats={statsFor(f)} accent={pal.gold} step2={step2} hero={i === 0} order={i} left={topFiveLeft(i)} />
          ))}
        </>
      )}
      <button type="button" onClick={() => { setDemo(true); setRun((r) => r + 1); }} style={previewBtn(20, 1100)}>▶ PREVIEW TOP PLAYERS</button>
    </div>
  );
};

export default MatchFragrs;
