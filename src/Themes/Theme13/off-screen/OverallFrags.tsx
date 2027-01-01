// THEME13 · OVERALL TOP 5 FRAGGERS (all games) — the same BGIS "TOP PLAYERS"
// look as MatchFragrs (../cards.tsx), filled with whole-event numbers.
//
//                     OVERALL TOP PLAYERS
//                  GRAND FINALS · ALL 6 GAMES
//   hero #1 (accent stats box) + #2–#5 (dark stats box), rows:
//     API on  → FINISHES · K/D · DAMAGE · KNOCKS · AVG. SURV.
//     API off → FINISHES · K/D · MATCHES
//   FINISHES / DAMAGE / KNOCKS = summed over every game played; K/D = finishes
//   per game played; AVG. SURV. = survival per game played.
//
// The order is the shared Fragger Score pooled over matchDatas
// (buildFraggerPool + computeFraggerScores + compareFraggerScore), as before.
// No background of its own (transparent): the DisplayHud DEFAULT BACKGROUND
// shows behind it. PREVIEW sits below the 1080 frame.
import React, { useMemo, useState } from 'react';
import { buildFraggerPool, computeFraggerScores, compareFraggerScore } from '../../shared/hooks/fraggerScore';
import { cdnImg } from '../../shared/cdnImage';
import { manualMode, killsPerMatch, WHITE, FONT, previewBtn } from '../kit';
import { NoData, usePal, useAfter, num } from '../screen';
import { PlayerStatCard, TitleBlock, StatDef, STEP2, mmss, topFiveLeft } from '../cards';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string };
  round?: { apiEnable?: boolean; roundName?: string; day?: string } | null;
  match?: any;
  overallData?: any;
  matchDatas?: any[];
}

interface Overall {
  key: string;
  playerName: string;
  picUrl?: string;
  teamTag: string;
  teamLogo?: string;
  teamFlag?: string;
  kills: number;
  damage: number;
  knocks: number;
  survival: number; // summed
  games: number;
}

const DEMO: Overall[] = [
  { name: 'WFXGOTENN', tag: 'WF', k: 31, d: 5420, n: 29, s: 9120, g: 6 },
  { name: 'IQOORNTXPAIN09', tag: 'RNTX', k: 27, d: 4980, n: 25, s: 8710, g: 6 },
  { name: 'IQOOXOGATTANKI', tag: 'OG', k: 24, d: 4410, n: 21, s: 9335, g: 6 },
  { name: 'WFXSPRAYGOD', tag: 'WF', k: 22, d: 4105, n: 20, s: 8840, g: 6 },
  { name: 'IQOOSOULLEGITT', tag: 'SOUL', k: 20, d: 3655, n: 17, s: 7980, g: 6 },
].map((x, i) => ({ key: `demo${i}`, playerName: x.name, picUrl: '', teamTag: x.tag, teamLogo: '/def_logo.png', kills: x.k, damage: x.d, knocks: x.n, survival: x.s, games: x.g }));

// 5 rows with the API on → slimmer rows so the cards still fit in 1080
const HERO_ROW_5 = 76;
const CARD_ROW_5 = 60;

const OverallFrags: React.FC<Props> = ({ tournament, round, matchDatas = [] }) => {
  const pal = usePal(tournament);
  const manual = manualMode(round);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const real = useMemo<Overall[]>(() => {
    if (!matchDatas.length) return [];
    const scored = computeFraggerScores(buildFraggerPool(matchDatas as any)).sort(compareFraggerScore);
    return scored.slice(0, 5).map((p: any) => ({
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
      games: num(p.appearances),
    }));
  }, [matchDatas]);

  const players = real.length ? real : demo ? DEMO : [];
  const playKey = `${run}-${players.map((p) => p.key).join('|')}`;
  const head = useAfter(100, playKey);
  const step2 = useAfter(STEP2 * 1000, playKey);
  const games = real.length ? Math.max(0, ...real.map((p) => p.games)) : demo ? 6 : 0;
  const sub = [String(round?.roundName || '').toUpperCase(), games ? `ALL ${games} GAME${games === 1 ? '' : 'S'}` : ''].filter(Boolean).join(' · ');

  const statsFor = (f: Overall): StatDef[] =>
    manual
      ? [
          { label: 'FINISHES', value: f.kills },
          { label: 'K/D', value: f.games > 0 ? f.kills / f.games : 0, fmt: (v) => killsPerMatch(v * (f.games || 1), f.games || 1) },
          { label: 'MATCHES', value: f.games },
        ]
      : [
          { label: 'FINISHES', value: f.kills },
          { label: 'K/D', value: f.games > 0 ? f.kills / f.games : 0, fmt: (v) => killsPerMatch(v * (f.games || 1), f.games || 1) },
          { label: 'DAMAGE', value: f.damage },
          { label: 'KNOCKS', value: f.knocks },
          { label: 'AVG. SURV.', value: f.games > 0 ? f.survival / f.games : 0, fmt: mmss },
        ];

  return (
    <div data-testid="t13-ofrag-root" style={{ width: 1920, height: 1080, position: 'relative', overflow: 'visible', fontFamily: FONT, color: WHITE, background: 'transparent' }}>
      {tournament?.torLogo && (
        <img src={cdnImg(tournament.torLogo, 'torLogo')} alt="" style={{ position: 'absolute', right: 48, top: 34, height: 70, maxWidth: 240, objectFit: 'contain', zIndex: 5 }} />
      )}
      {!players.length ? (
        <NoData text="NO OVERALL DATA AVAILABLE" pal={pal} />
      ) : (
        <>
          <TitleBlock title="OVERALL TOP PLAYERS" sub={sub} on={head} playKey={playKey} />
          {players.map((f, i) => (
            <PlayerStatCard
              key={`f-${playKey}-${f.key}`}
              f={f}
              rank={i + 1}
              stats={statsFor(f)}
              accent={pal.gold}
              step2={step2}
              hero={i === 0}
              order={i}
              left={topFiveLeft(i)}
              rowH={manual ? undefined : i === 0 ? HERO_ROW_5 : CARD_ROW_5}
            />
          ))}
        </>
      )}
      <button type="button" onClick={() => { setDemo(true); setRun((r) => r + 1); }} style={previewBtn(20, 1100)}>▶ PREVIEW OVERALL TOP PLAYERS</button>
    </div>
  );
};

export default OverallFrags;
