// Theme13 — one builder for the three team award views (Champions, 1st Runner
// Up, 2nd Runner Up). The team is row `rank` of the shared overall standings
// (pickStandingTeam, Total Score first), the same pick the old views used.
import React, { useMemo } from 'react';
import { pickStandingTeam } from '../shared/hooks/officialStandings';
import { AwardScene, AwardFrame, demoRoster, useAwardPreview, AwardStat } from './awards';
import { num } from './screen';
import { playerKey } from './kit';
import { isDefaultPhoto } from '../shared/defaultCharacter';

export interface AwardTeamProps {
  tournament: any;
  round?: any;
  overallData?: any;
  matchData?: any;
  matchDatas?: any[];
}

const DEMO = [
  { teamName: 'DUMMY ESPORTS', teamTag: 'DMY', teamLogo: '/def_logo.png', wwcd: 4, totalKills: 118, total: 214, players: demoRoster(['VIPER', 'SHADOW', 'KRYPTO', 'NEXUS']) },
  { teamName: 'NOVA GAMING', teamTag: 'NOVA', teamLogo: '/def_logo.png', wwcd: 2, totalKills: 97, total: 187, players: demoRoster(['ORION', 'JINX', 'RAVEN', 'ZED']) },
  { teamName: 'TEAM STORM', teamTag: 'STRM', teamLogo: '/def_logo.png', wwcd: 1, totalKills: 91, total: 171, players: demoRoster(['BOLT', 'ASH', 'MAVE', 'KAI']) },
];

export function teamStats(t: any): AwardStat[] {
  return [
    { label: 'TOTAL PTS', value: num(t?.total) },
    { label: 'WWCD', value: num(t?.wwcd) },
    { label: 'FINISHES', value: num(t?.totalKills) },
  ];
}

/** The team's players who really played (appear in its matchData entries),
 *  at most 4: players with a photo of their own first, then the rest (they get
 *  their default character); within each, most games then most finishes. */
export function playedWithPhoto(team: any, matchDatas: any[], max = 4): any[] {
  const roster = new Map<string, any>();
  for (const p of team?.players || []) roster.set(playerKey(p), p);
  const sameTeam = (t: any) =>
    team?.teamId != null ? t?.teamId != null && String(t.teamId) === String(team.teamId) : !!team?.teamTag && t?.teamTag === team.teamTag;
  const seen = new Map<string, { p: any; games: number; kills: number }>();
  for (const md of matchDatas || []) {
    for (const t of md?.teams || []) {
      if (!sameTeam(t)) continue;
      for (const q of t?.players || []) {
        const k = playerKey(q);
        if (!k) continue;
        const cur = seen.get(k) || { p: { ...(roster.get(k) || {}), ...q }, games: 0, kills: 0 };
        cur.games += 1;
        cur.kills += num(q.killNum);
        // keep a real photo from any match (or the current roster)
        const pic = [q.picUrl, cur.p.picUrl, roster.get(k)?.picUrl].find((u) => !isDefaultPhoto(u));
        cur.p = { ...cur.p, ...q, picUrl: pic || q.picUrl };
        seen.set(k, cur);
      }
    }
  }
  // The server sends Champions / Runner-Up views NO per-match list (its
  // VIEWS_NEEDING_ALL_MATCH_DATAS has only EventMvp among the awards), so
  // matchDatas is usually empty here. The overall roster is then the source:
  // the backend builds it from the round's MatchData players
  // (overall.controller aggregateOverallTeams), so it holds only players who
  // are in the match data, with their latest photo.
  if (seen.size === 0) {
    for (const p of team?.players || []) {
      const k = playerKey(p);
      if (!k || seen.has(k)) continue;
      seen.set(k, { p, games: num(p.matchesPlayed) || 1, kills: num(p.killNum) });
    }
  }
  // players with their own photo first; the rest (still players who played)
  // fill up to `max` and show their default character (AwardScene's photoOf)
  const real = (e: { p: any }) => (isDefaultPhoto(e.p.picUrl) ? 0 : 1);
  return Array.from(seen.values())
    .sort((a, b) => real(b) - real(a) || b.games - a.games || b.kills - a.kills)
    .slice(0, max)
    .map((e) => e.p);
}

export function makeAwardTeam(rank: number, title: string, testId: string) {
  const View: React.FC<AwardTeamProps> = ({ tournament, round, overallData, matchDatas = [] }) => {
    const team = useMemo(() => pickStandingTeam(matchDatas as any, overallData as any, rank), [overallData, matchDatas]);
    const hasData = !!(overallData && team);
    const { run, useDemo, preview } = useAwardPreview(hasData);
    const t: any = useDemo ? DEMO[rank] : hasData ? team : null;
    return (
      <AwardFrame has={!!t} empty="NO OVERALL DATA" label={title} onPreview={preview}>
        {t && (
          <AwardScene
            key={`${run}-${useDemo ? 'demo' : 'live'}`}
            title={title}
            name={t.teamName || t.teamTag || ''}
            players={useDemo ? (t.players || []).slice(0, 4) : playedWithPhoto(t, matchDatas)}
            teamLogo={t.teamLogo}
            tournament={tournament}
            round={round}
            stats={teamStats(t)}
            run={run}
            testId={testId}
          />
        )}
      </AwardFrame>
    );
  };
  View.displayName = `Theme13Award(${title})`;
  return View;
}
