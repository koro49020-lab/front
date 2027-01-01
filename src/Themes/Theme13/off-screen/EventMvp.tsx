// Theme13 Event MVP — in the gold award look (see ../awards.tsx): the MVP
// alone and big behind a gold "EVENT MVP", the name in the gold band, the
// event numbers under it.
// MVP = top of computeFraggerScores(buildFraggerPool(matchDatas)) sorted by
// compareFraggerScore (pooled from matchDatas, not overallData: the backend's
// overall maxKillDistance is a running sum). Totals are event-cumulative.
import React, { useMemo } from 'react';
import { buildFraggerPool, computeFraggerScores, compareFraggerScore } from '../../shared/hooks/fraggerScore';
import { manualMode } from '../kit';
import { num } from '../screen';
import { AwardScene, AwardFrame, useAwardPreview, AwardStat } from '../awards';

interface EventMvpProps {
  tournament: any;
  round?: any;
  overallData?: any;
  matches?: any[];
  matchDatas?: any[];
}

const same = (p: any) => (q: any) => (p.uId && q.uId === p.uId) || (p._id && q._id === p._id) || (!p.uId && !p._id && q.playerName === p.playerName);

/** the player's team totals across the event + best single game (manual stats) */
export function teamNumbers(p: any, matchDatas: any[]): { teamKills: number; teamPoints: number; bestGame: number } {
  let teamKills = 0;
  let teamPoints = 0;
  let bestGame = 0;
  for (const md of matchDatas || []) {
    for (const t of md?.teams || []) {
      const me = (t?.players || []).find(same(p));
      const ofTeam = (p.teamId && String(t.teamId) === String(p.teamId)) || (!!p.teamTag && t.teamTag === p.teamTag) || !!me;
      if (me) bestGame = Math.max(bestGame, num(me.killNum));
      if (!ofTeam) continue;
      const k = (t?.players || []).reduce((s: number, q: any) => s + num(q.killNum), 0);
      teamKills += k;
      teamPoints += k + num(t.placePoints);
    }
  }
  return { teamKills, teamPoints, bestGame };
}

/** matches a player appears in */
export function countMatches(p: any, matchDatas: any[]): number {
  if (num(p.matchesPlayed) > 0) return num(p.matchesPlayed);
  return (matchDatas || []).filter((md: any) => (md?.teams || []).some((t: any) => (t?.players || []).some(same(p)))).length;
}

const DEMO = {
  _id: 'd1', playerName: 'VIPER', teamName: 'DUMMY ESPORTS', teamTag: 'DMY', teamLogo: '/def_logo.png',
  killNum: 47, numericDamage: 9120, knockouts: 52, assists: 14, matches: 12, teamKills: 141, teamPoints: 201, bestGame: 7,
};

export function mvpStats(p: any, manual: boolean): AwardStat[] {
  const m = Math.max(1, num(p.matches));
  if (manual) {
    return [
      { label: 'K/D', value: (num(p.killNum) / m).toFixed(2) },
      { label: 'MATCHES', value: num(p.matches) },
      { label: 'BEST GAME', value: num(p.bestGame) },
      { label: 'TEAM KILLS', value: num(p.teamKills) },
      { label: 'TEAM PTS', value: num(p.teamPoints) },
    ];
  }
  return [
    { label: 'FINISHES', value: num(p.killNum) },
    { label: 'KNOCKS', value: num(p.knockouts) },
    { label: 'DAMAGE', value: Math.round(num(p.numericDamage)).toLocaleString('en-US') },
    { label: 'ASSISTS', value: num(p.assists) },
    { label: 'MATCHES', value: num(p.matches) },
  ];
}

const EventMvp: React.FC<EventMvpProps> = ({ tournament, round, matchDatas = [] }) => {
  const mvp = useMemo(() => {
    if (!matchDatas.length) return null;
    const top: any = computeFraggerScores(buildFraggerPool(matchDatas)).sort(compareFraggerScore)[0];
    if (!top) return null;
    return {
      ...top,
      killNum: top.totalKills,
      numericDamage: top.totalDamage,
      assists: top.totalAssists,
      knockouts: top.totalKnockouts,
      matches: countMatches(top, matchDatas),
      ...teamNumbers(top, matchDatas),
    };
  }, [matchDatas]);

  const hasData = !!mvp;
  const { run, useDemo, preview } = useAwardPreview(hasData);
  const p: any = useDemo ? DEMO : mvp;
  const manual = manualMode(round);
  const tag = String(p?.teamTag || p?.teamName || '').toUpperCase();

  return (
    <AwardFrame has={!!p} empty="NO OVERALL DATA AVAILABLE" label="EVENT MVP" onPreview={preview}>
      {p && (
        <AwardScene
          key={`${run}-${useDemo ? 'demo' : 'live'}`}
          title="EVENT MVP"
          name={tag ? `${tag} ${p.playerName}` : p.playerName}
          players={[p]}
          teamLogo={p.teamLogo}
          tournament={tournament}
          round={round}
          stats={mvpStats(p, manual)}
          run={run}
          testId="t13-emvp-root"
        />
      )}
    </AwardFrame>
  );
};

export default EventMvp;
