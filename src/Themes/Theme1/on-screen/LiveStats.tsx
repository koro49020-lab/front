import React, { memo, useContext } from 'react';
import SmashPointBar from '../../shared/components/SmashPointBar';
import { useSortedTeams, isPlayerDead, Player, MatchData, SortedTeam } from '../../shared/hooks/unsortteams';
import { useRecallEvents, useRecallsUsed, RecallEvent } from '../../shared/hooks/recallEvents';
import {
  LiveRowKeyframes,
  useTransitionReady,
  reorderTransition,
  useEntranceDelay,
  useEliminationFlash,
  EliminatedWipe,
  RecallLeftContext,
  RecallColumn,
  RecallLegendKey,
  RECALL_COL_W,
  fitRowHeight,
  stableRows,
} from '../../shared/components/liveRowFx';
import TeamRecallOverlay from '../../shared/components/TeamRecallOverlay';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { playerPhoto } from '../../shared/playerPhoto.ts';
import { characterForPlayer } from '../../shared/defaultCharacter';
// NOTE: SocketManager import removed, along with the localMatchData mirror
// state, six manual socket event handlers, and the overallData socket
// listener. PublicThemeRenderer owns the single socket connection, listens
// to 'bulkUpdate', and passes freshly-merged `matchData` / `overallData`
// down as props on every change — this component now reacts to those props
// directly instead of maintaining its own copy.
//
// NOTE: Player / Team / MatchData are imported from useSortedTeams, NOT
// redeclared here — two same-named-but-different-shaped interfaces are
// unrelated types to TypeScript even with an identical name. See
// Theme2/on-screen/LiveStats.tsx for the same pattern.

interface Tournament {
  _id: string;
  tournamentName: string;
  torLogo?: string;
  day?: string;
  primaryColor?: string;
  secondaryColor?: string;
  overlayBg?: string;
}

interface Round {
  _id: string;
  roundName: string;
  apiEnable?: boolean;
}

interface Match {
  _id: string;
  matchName?: string;
  matchNo?: number;
  _matchNo?: number;
}

interface LiveStatsProps {
  tournament: Tournament;
  round?: Round | null;
  match?: Match | null;
  matchData?: MatchData | null;
  overallData?: any;
}

// ─────────────────────────────────────────────
// Health bar — unchanged fill rules (API on: health ratio, off: full).
// ─────────────────────────────────────────────
const HealthBar = memo(({ player, apiEnabled, height }: { player: Player; apiEnabled: boolean; height: number }) => {
  const isDead = isPlayerDead(player);
  const isAlive = [0, 1, 2, 3].includes(player.liveState);
  const isKnocked = player.liveState === 4;
  let barHeight = 0;
  let barColor = '';
  if (!isDead && (isKnocked || isAlive)) {
    const ratio = apiEnabled ? Math.max(0, Math.min(1, player.health / (player.healthMax || 100))) : 1;
    barHeight = ratio * height;
    barColor = isKnocked ? 'bg-red-500' : 'bg-white';
  }
  return (
    <div className="relative w-[10px] bg-gray-600" style={{ height: `${height}px` }}>
      <div className={`absolute bottom-0 w-full transition-all duration-300 ${barColor}`} style={{ height: `${barHeight}px` }} />
    </div>
  );
});
HealthBar.displayName = 'HealthBar';

// ─────────────────────────────────────────────
// TeamRow — Theme1 look; Theme2/8/9 behaviour:
//   rank climb (top transition), entrance, ELIMINATED wipe, RECALLED banner,
//   recall-left bolts (Rondo), pts/kills tick.
// ─────────────────────────────────────────────
interface TeamRowProps {
  team: any;
  index: number;
  rankOffset: number;
  rowHeight: number;
  healthBar: number;
  apiEnabled: boolean;
  grad: string;
  transitionReady: boolean;
  recallEvents: RecallEvent[];
}

const TeamRowBase = ({ team, index, rankOffset, rowHeight, healthBar, apiEnabled, grad, transitionReady, recallEvents }: TeamRowProps) => {
  const elim = useEliminationFlash(team.isAllDead);
  const entranceDelay = useEntranceDelay(index);
  const recall = useContext(RecallLeftContext);
  const fontSize = Math.max(18, Math.min(24, Math.round(rowHeight * 0.48)));

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: index * rowHeight,
        height: rowHeight,
        transition: reorderTransition(transitionReady),
        zIndex: 1,
      }}
    >
      <div
        className="lrx-row w-full relative flex items-center text-black font-bold border-b-[#000000] border-b-[1px] overflow-visible"
        style={{ height: `${rowHeight}px`, opacity: team.isAllDead && !elim.show ? 0.7 : 1, animationDelay: `${entranceDelay}ms` }}
      >
        <TeamRecallOverlay recallEvents={recallEvents} teamId={String(team._id ?? team.teamId ?? '')} rowHeight={rowHeight} />
        {/* Rank box */}
        <div
          className="absolute w-[40px] flex items-center justify-center text-white"
          style={{ height: `${rowHeight}px`, background: grad, fontSize }}
        >
          {index + rankOffset}
        </div>

        <div className="w-[80px] relative left-[4px] h-[100%] ml-[40px]  bg-white ">
          <TeamLogo logo={team.teamLogo} flag={team.teamFlag} fallback="/def_logo.png" alt="" className="w-full h-full object-contain" />
        </div>

        {/* Team name box */}
        <div
          className="h-full w-[260px] flex items-center relative left-[0px] text-black pl-[10px] bg-white"
          style={{ fontSize }}
        >
          {team.teamTag}
        </div>

        {/* Stats (Alive, [Recall], Points, Kills) */}
        <div className="h-full flex text-white " style={{ background: grad }}>
          {/* Health Bars */}
          <div className="flex gap-[2px] w-[50px] items-center justify-center relative left-[10px] mt-[4px]" style={{ height: `${healthBar}px` }}>
            {team.players.length === 0 ? (
              <div className="text-white text-[20px] font-bold">MISS</div>
            ) : (
              team.players.map((player: Player) => (
                <HealthBar key={player._id} player={player} apiEnabled={apiEnabled} height={healthBar} />
              ))
            )}
          </div>

          {/* Recall left (Rondo) — one bolt per player, same order as the bars */}
          {recall.on && <div style={{ width: 12, flex: 'none' }} />}
          <RecallColumn players={team.players} height={healthBar} dim={team.isAllDead} fill="#ffffff" edge="#0ea5e9" />

          {/* Points */}
          <div className="w-[60px] flex items-center justify-center relative left-[7px] overflow-hidden" style={{ fontSize }}>
            <span key={team.totalPoints} className="lrx-tick">{team.totalPoints}</span>
          </div>

          {/* Kills */}
          <div className="w-[60px] flex items-center justify-center text-yellow-200 overflow-hidden" style={{ fontSize }}>
            <span key={team.totalKills} className="lrx-tick">{team.totalKills}</span>
          </div>
        </div>

        {elim.show && (
          <EliminatedWipe key={elim.key} background={grad} rowHeight={rowHeight} fontFamily="'Righteous', 'AGENCYB', sans-serif" onDone={elim.onDone} />
        )}
      </div>
    </div>
  );
};
// a live tick re-renders only the rows whose team changed
const TeamRow = memo(TeamRowBase);

const LiveStats: React.FC<LiveStatsProps> = ({ tournament, round, match, matchData, overallData }) => {
  // Purely derived from props now — no local mirror state, no socket
  // subscription. matchData/overallData come straight from
  // PublicThemeRenderer's 'bulkUpdate' merge.
  const localMatchData = matchData || null;

  // 'liveUntilDead': previous total points + this match's kills, for every team
  // (alive or out), re-sorted on each kill; no placement points during the game.
  const sortedTeams: SortedTeam[] = useSortedTeams(localMatchData, overallData, 'liveUntilDead');
  // Shared per-player recall detection — isRondoMap-gated internally.
  const recallEvents = useRecallEvents(matchData, match);
  // Recall left (Rondo): server recallsUsed per player, same as Theme2/8/9.
  const recallInfo = useRecallsUsed(matchData, match, recallEvents);

  if (!localMatchData) {
    return (
      <svg width="1920" height="1080" viewBox="0 0 1920 1080" fill="none" xmlns="http://www.w3.org/2000/svg">
        <text x="1600" y="350" fontFamily="Arial" fontSize="24" fill="white">No match data</text>
      </svg>
    );
  }



  const topTeam = sortedTeams[0];
  const remainingTeams = sortedTeams.slice(1);
  // Whole-pixel rows sized so rows + legend + Smash bar fit under the list
  // top (250) — no scaleY squash, so text stays sharp (Theme8 fit).
  const rowHeight = fitRowHeight(remainingTeams.length, 1080 - 250 - 30 - 40 - 12, 50, 28);
  const healthBarHeight = Math.round(rowHeight * 0.8);
  const grad = `linear-gradient(135deg, ${tournament.primaryColor || '#000'}, ${tournament.secondaryColor || '#333'})`;
  const panelW = 400 + (recallInfo.on ? RECALL_COL_W + 12 : 0);

  return (
    <RecallLeftContext.Provider value={recallInfo}>
    <div className="w-[1920px] h-[1080px]  flex justify-end relative   top-[0px]">
      <LiveRowKeyframes />
      
      {/* Debug Status Overlay */}
 
      {/* Black Box with Player Photos */}
    <div
  className="h-[220px] top-[0px] right-0 relative"
  style={{
    width: panelW,
    background: `linear-gradient(135deg, ${tournament.primaryColor || '#000'}, ${tournament.secondaryColor || '#333'})`,

  }}
>
  {/* Players behind */}
  {topTeam && topTeam.players.map((player: Player, index: number) => (
    <div
      key={player._id}
      className="absolute w-[200px] h-[200px]"
      style={{
        left: `${-25 + index * 85}px`,
        top: '50%',
        transform: 'translateY(-50%)',
        zIndex: 1, // players behind
      }}
    >
      <img
        src={
          playerPhoto(player.picUrl) ||
        characterForPlayer(player)
        }
        alt={player.playerName}
        className="w-full h-full"
        onError={(e) => {
          const target = e.target as HTMLImageElement;
          target.src = characterForPlayer(player);
        }}
      />
    </div>
  ))}

  {/* Gradient overlay */}
  <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/70 to-black z-10 h-[100px] top-[120px]" />

  {/* Top team info box */}
  {topTeam && (
    <div className='absolute w-[100%] h-[40px] top-[180px] z-20 font-[righteous] text-[1.5rem] flex items-center'>
      {/* Rank */}
      <div className='text-white relative left-[20px] w-[30px]'>1</div>
      
      {/* Team Logo */}
      <div className='w-[40px]  relative left-[20px]'>
        <TeamLogo logo={topTeam.teamLogo} flag={topTeam.teamFlag} fallback="/def_logo.png" alt={topTeam.teamTag} className="w-full h-full " />
      </div>
      <div className='w-[1px] h-[90%] bg-white relative left-[22px]'></div>
      {/* Team Tag */}
      <div className=' relative left-[30px] flex-1 text-white'>{topTeam.teamTag}</div>
      
      {/* Health bars */}
      <div className="flex gap-[2px] w-[40px] items-center justify-center relative left-[-10px]">
        {topTeam.players.length === 0 ? (
          <div className="text-white text-[100px] font-bold">MISS</div>
        ) : (
          topTeam.players.map((player: Player) => {
            const isDead = isPlayerDead(player);
            const isAlive = [0, 1, 2, 3].includes(player.liveState);
            const isKnocked = player.liveState === 4;
            const useApiHealth = round?.apiEnable === true;

            let barHeight = 0;
            let barColor = "";

            if (useApiHealth) {
              // API enabled - use full health system
              if (isDead) {
                barHeight = 0;
                barColor = "";
              } else if (isKnocked) {
                const healthRatio = Math.max(0, Math.min(1, player.health / (player.healthMax || 100)));
                barHeight = healthRatio * 30;
                barColor = "bg-red-500";
              } else if (isAlive) {
                const healthRatio = Math.max(0, Math.min(1, player.health / (player.healthMax || 100)));
                barHeight = healthRatio * 30;
                barColor = "bg-white";
              }
            } else {
              // API disabled - use simple bHasDied system
              if (isDead) {
                barHeight = 0;
                barColor = "";
              } else if (isKnocked) {
                barHeight = 30;
                barColor = "bg-red-500";
              } else if (isAlive) {
                barHeight = 30;
                barColor = "bg-white";
              }
            }

            return (
              <div key={player._id} className="relative w-[8px] h-[30px] bg-gray-600">
                <div
                  className={`absolute bottom-0 w-full transition-all duration-300 ${barColor}`}
                  style={{ height: `${barHeight}px` }}
                />
              </div>
            );
          })
        )}
      </div>
      
      {/* Points */}
      <div className='text-white relative left-[-2px] w-[40px] text-center'>{(topTeam as any).totalPoints}</div>
      
      {/* Kills */}
      <div className='text-white relative left-[12px] w-[40px] text-center mr-[20px]'>{topTeam.totalKills}</div>
    </div>
  )}
</div>


      {/* Golden Bar with Column Labels */}
      <div style={{ width: panelW }} className="absolute top-[220px] right-0 h-[30px] text-[1.1rem] font-[Righteous]
                      bg-gradient-to-r from-[#FFD700] via-[#FFA500] to-[#FFD700] 
                      flex items-center justify-between px-4 font-bold text-black text-sm">
        <span>#</span>
        <span>TEAM NAME</span>
        <span className="relative left-[50px]">ALIVE</span>
        {recallInfo.on && <span className="relative left-[40px]">RECALL</span>}
        <span className="relative left-[28px]">PTS</span>
        <span className='relative left-[4px]'>KILLS</span>
      </div>

     {/* Team Rows — absolute rows that slide to their new place (rank climb) */}
<div className="absolute right-0 top-[250px]" style={{ width: panelW }}>

  <div>
  <TeamList
    teams={remainingTeams}
    matchId={localMatchData?._id ?? null}
    rowHeight={rowHeight}
    healthBar={healthBarHeight}
    apiEnabled={round?.apiEnable === true}
    grad={grad}
    recallEvents={recallEvents}
  />

  {/* Legend below the last team */}
  <div className="w-full h-[30px] font-[Righteous] bg-gradient-to-r from-[#FFD700] via-[#FFA500] to-[#FFD700] flex justify-center items-center text-black font-bold">
    ALIVE <span className='bg-white w-[20px] h-[20px] ml-[5px] border border-black'></span>
    <div className='flex items-center ml-[20px]'>
      KNOCK <span className='bg-red-500 w-[20px] h-[20px] ml-[5px] border border-black'></span>
    </div>
    <div className='flex items-center ml-[20px]'>
      DEAD <span className='bg-[#282828] w-[20px] h-[20px] ml-[5px] border border-black'></span>
    </div>
    {recallInfo.on && (
      <div className='flex items-center ml-[20px]'>
        <RecallLegendKey size={20} edge="#000" fill="#0ea5e9" spentEdge="#000" />
      </div>
    )}
  </div>

  {/* Smash Point: shown only when set for this match (shared/components/SmashPointBar). */}
  <SmashPointBar match={match} tournament={tournament} height={40} />

  </div>

</div>

    </div>
    </RecallLeftContext.Provider>
  );
};

// List — rAF gate so rows don't fly in on first paint; matchId in the key
// remounts every row on a match switch (no ELIMINATED / RECALLED leaks).
const TeamList = ({
  teams,
  matchId,
  rowHeight,
  healthBar,
  apiEnabled,
  grad,
  recallEvents,
}: {
  teams: SortedTeam[];
  matchId: string | null;
  rowHeight: number;
  healthBar: number;
  apiEnabled: boolean;
  grad: string;
  recallEvents: RecallEvent[];
}) => {
  const transitionReady = useTransitionReady();
  return (
    <div style={{ position: 'relative', width: '100%', height: teams.length * rowHeight }}>
      {stableRows(teams).map(({ team, index }) => (
        <TeamRow
          key={`${matchId ?? 'nomatch'}:${team._id}`}
          team={team}
          index={index}
          rankOffset={2}
          rowHeight={rowHeight}
          healthBar={healthBar}
          apiEnabled={apiEnabled}
          grad={grad}
          transitionReady={transitionReady}
          recallEvents={recallEvents}
        />
      ))}
    </div>
  );
};

export default LiveStats;
