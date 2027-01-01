import SmashPointBar from '../../shared/components/SmashPointBar';
import React, { useMemo, memo, useContext } from 'react';
import { FaChevronRight } from 'react-icons/fa';
import { useSortedTeams, isPlayerDead, Player, MatchData, SortedTeam } from '../../shared/hooks/unsortteams';
import { useRecallEvents, useRecallBanner, useRecallsUsed, RecallEvent } from '../../shared/hooks/recallEvents';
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
  HEALTH_BAR_W,
  HEALTH_BAR_GAP,
  layoutCols,
} from '../../shared/components/liveRowFx';
import RecalledOverlay from '../../shared/components/RecalledOverlay';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { playerPhoto } from '../../shared/playerPhoto.ts';
import { characterForPlayer } from '../../shared/defaultCharacter';

// Fixed row columns (px). They add up to the panel: 400, or 456 on Rondo
// where the RECALL column is shown. Header labels use the same numbers.
const rowCols = (recallOn: boolean) =>
  layoutCols([
    ['rank', 54],
    ['tag', 156],
    ['alive', 76],
    ['recall', recallOn ? RECALL_COL_W : 0],
    ['pts', 57],
    ['kills', 57],
  ]);
// NOTE: Player / Team / MatchData are imported from useSortedTeams, NOT
// redeclared here — two same-named-but-different-shaped interfaces are
// unrelated types to TypeScript even with an identical name. See
// Theme2/on-screen/LiveStats.tsx for the same pattern.
// NOTE: SocketManager import removed, along with mergeMatchPatch /
// mergePlayers and the six socket handlers (handleLiveUpdate,
// handleMatchDataUpdated, handlePlayerStatsUpdated, handleTeamPointsUpdated,
// handleTeamStatsUpdated, handleBulkTeamUpdate) plus the local matchData
// mirror state they all wrote into. PublicThemeRenderer owns the single
// socket connection, listens to 'bulkUpdate', and passes freshly-merged
// `matchData` down as a prop on every change — this component now just
// reacts to that prop directly, same as the Alerts.tsx / Dom.tsx
// conversions in this theme.
// ─────────────────────────────────────────────
// Interfaces
// ─────────────────────────────────────────────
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
  map?: string;
}

interface LiveStatsProps {
  tournament: Tournament;
  round?: Round | null;
  match?: Match | null;
  matchData?: MatchData | null;
  overallData?: any;
}

// ELIMINATED wipe = shared EliminatedWipe (liveRowFx): same 1.5s wipe /
// 2.5s hold / 3.3s done as Theme2/8/9, text 0.6 × row height.


// RecalledOverlay is now the shared component
// (front/src/Themes/shared/components/RecalledOverlay.tsx) — same green
// left-to-right wipe, self-timed, identical across every theme's LiveStats.

// ─────────────────────────────────────────────
// PlayerHealthBar
// ─────────────────────────────────────────────
interface HealthBarProps {
  player: Player;
  apiEnabled: boolean;
  baseHealthBar: number;
}

const PlayerHealthBar = memo(
  ({ player, apiEnabled, baseHealthBar }: HealthBarProps) => {
    const isDead = isPlayerDead(player);
    const isKnocked = player.liveState === 4;

    let barHeight = 0;
    let barColor = '';

    if (!isDead) {
      barHeight = apiEnabled
        ? Math.max(0, Math.min(1, player.health / (player.healthMax || 100))) * baseHealthBar
        : baseHealthBar;
      barColor = isKnocked ? 'bg-red-500' : 'bg-[#0dd10d]';
    }

    return (
      <div
        className="relative flex-shrink-0 bg-gray-600"
        style={{ width: HEALTH_BAR_W, height: `${baseHealthBar}px` }}
      >
        <div
          className={`absolute bottom-0 w-full transition-all duration-300 ${barColor}`}
          style={{ height: `${barHeight}px` }}
        />
      </div>
    );
  },
  (prev, next) =>
    prev.player.health === next.player.health &&
    prev.player.healthMax === next.player.healthMax &&
    prev.player.liveState === next.player.liveState &&
    prev.player.bHasDied === next.player.bHasDied &&
    prev.apiEnabled === next.apiEnabled &&
    prev.baseHealthBar === next.baseHealthBar
);
PlayerHealthBar.displayName = 'PlayerHealthBar';

// ─────────────────────────────────────────────
// AnimatedTeamRow
// No memo — index changes must always re-render
// so `top` and rank number update on re-sort
// ─────────────────────────────────────────────
interface AnimatedTeamRowProps {
  team: any;
  index: number;
  gradientStyle: React.CSSProperties;
  apiEnabled: boolean;
  baseRowHeight: number;
  baseHealthBar: number;
  transitionReady: boolean;
  // Match-wide recall transitions for THIS tick (from the shared
  // useRecallEvents). The row filters these down to its own team.
  recallEvents: RecallEvent[];
}

const AnimatedTeamRowBase = ({
  team,
  index,
  gradientStyle,
  apiEnabled,
  baseRowHeight,
  baseHealthBar,
  transitionReady,
  recallEvents,
}: AnimatedTeamRowProps) => {
  // ELIMINATED fires once on the alive → all-dead edge (shared Theme2/8/9 rule).
  const elim = useEliminationFlash(team.isAllDead);
  const entranceDelay = useEntranceDelay(index);
  const recall = useContext(RecallLeftContext);
  const cols = rowCols(recall.on);

  // ── Per-player recall (Rondo) ─────────────────
  // Detection is the shared useRecallEvents (keyed by stable uId, first
  // sight records only, isRondoMap-gated, resets on match switch). The row
  // just filters the match-wide stream to its own team and hands it to the
  // shared one-at-a-time queue.
  const teamKey = String(team._id ?? team.teamId ?? '');
  const rowRecalls = useMemo(
    () => recallEvents.filter((e) => e.teamId === teamKey),
    [recallEvents, teamKey]
  );
  const { current: currentRecall, onDone: handleRecallDone } = useRecallBanner(rowRecalls);

    return (
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: `${index * baseRowHeight}px`,
          height: `${baseRowHeight}px`,
          transition: reorderTransition(transitionReady),
          opacity: team.isAllDead && !elim.show ? 0.7 : 1,
          zIndex: 1,
        }}
      >
        <style>{`@keyframes pulseBlue {
  0% {
    box-shadow: inset 0 0 10px rgba(59,130,246,0.4);
  }
  50% {
    box-shadow: inset 0 0 25px rgba(59,130,246,1);
  }
  100% {
    box-shadow: inset 0 0 10px rgba(59,130,246,0.4);
  }
}`}</style>
        <div
          className="lrx-row w-full relative flex items-center text-black font-bold border-b-[#000000] border-b-[1px] font-[AGENCYB] text-[2rem]"
          style={{ height: `${baseRowHeight}px`, animationDelay: `${entranceDelay}ms` }}
        >
          {team.hasOutsideBlueCircle && !team.isAllDead && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(59, 130, 246, 0.15)',
                boxShadow: 'inset 0 0 20px rgba(59,130,246,0.8)',
                animation: 'pulseBlue 1.2s infinite',
                pointerEvents: 'none',
                zIndex: 2,
              }}
            />
          )}
      
        {/* Rank */}
  {/* Rank */}
<div
  className="flex-shrink-0 flex items-center justify-center text-white"
  style={{ width: cols.rank.width, height: `${baseRowHeight}px`, ...gradientStyle }}
>
  {team.players.some((p: Player) => p.isFiring) ? (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 500 500"
      className="w-[44px] h-[44px] animate-pulse"
      style={{
        transform: "rotate(90deg)", // points right
        filter: "drop-shadow(0 0 18px red) drop-shadow(0 0 30px red)",
        transition: "all 0.2s ease-in-out",
      }}
    >
      {/* Solid white bullet */}
      <g fill="white" stroke="red" strokeWidth="2">
        <polygon points="285.374,191.068 285.374,151.082 218.227,151.082 218.227,191.068 204.646,218.23 298.955,218.23" />
        <rect x="201.441" y="235.015" width="100.721" height="184.656"/>
        <path d="M270.558,41.682L259.84,5.985C258.774,2.434,255.509,0,251.799,0c-3.702,0-6.975,2.434-8.041,5.984l-10.71,35.697
          c-9.031,30.107-13.765,61.23-14.512,92.613h66.535C284.323,102.912,279.589,71.789,270.558,41.682z"/>
      </g>
      <path
        d="M294.703,458.164c0.26-0.688,0.537-1.368,0.713-2.09l4.902-19.615h-97.037l4.893,19.615
        c0.185,0.722,0.453,1.402,0.722,2.09c-4.516,3.794-7.453,9.417-7.453,15.763v8.998c0,11.407,9.275,20.681,20.681,20.681h59.358
        c11.398,0,20.681-9.275,20.681-20.681v-8.998C302.165,467.581,299.228,461.957,294.703,458.164z"
        fill="white"
        stroke="red"
        strokeWidth="2"
      />
    </svg>
  ) : (
    index + 1
  )}
</div>
        {/* Tag */}
        <div className="h-full flex-shrink-0 overflow-hidden flex items-center justify-start gap-2 pl-[10px] text-black bg-white" style={{ width: cols.tag.width }}>
          <TeamLogo
            logo={team.teamLogo} flag={team.teamFlag} fallback={'/def_logo.png'}
            alt=""
            className="w-[30px] h-[30px] object-contain"
          />
          <span className="text-left">{team.teamTag.toUpperCase()}</span>
        </div>

        {/* Stats */}
        <div className="h-full flex-shrink-0 flex items-center text-white bg-[#000000d7]" style={{ width: cols.total - cols.alive.left }}>
          {/* Health bars — all fields real-time */}
          <div
            className="flex flex-shrink-0 items-center justify-center"
            style={{ width: cols.alive.width, gap: HEALTH_BAR_GAP, height: `${baseHealthBar}px` }}
          >
            {team.players.length === 0 ? (
              <div className="text-white text-[20px] font-bold">MISS</div>
            ) : (
              team.players.map((player: Player) => (
                <PlayerHealthBar
                  key={player._id}
                  player={player}
                  apiEnabled={apiEnabled}
                  baseHealthBar={baseHealthBar}
                />
              ))
            )}
          </div>

          {/* Recall left (Rondo) — one bolt per player, same order as the bars */}
          <RecallColumn players={team.players} height={baseHealthBar} dim={team.isAllDead} />

          {/* Total Points — static from overallData */}
          <div className="flex-shrink-0 flex items-center justify-center text-center overflow-hidden" style={{ width: cols.pts.width }}>
            <span key={team.totalPoints} className="lrx-tick">{team.totalPoints}</span>
          </div>

<div className="w-[0px] flex items-center justify-center text-center">
            
          </div>
          {/* Live Kills — real-time */}
          <div className="flex-shrink-0 flex items-center justify-center text-white text-center overflow-hidden" style={{ width: cols.kills.width }}>
            <span key={team.totalKills} className="lrx-tick">{team.totalKills}</span>
          </div>
        </div>

        {elim.show && (
          <EliminatedWipe
            key={elim.key}
            background={String(gradientStyle.background)}
            fontFamily={"'AGENCYB', sans-serif"}
            rowHeight={baseRowHeight}
            onDone={elim.onDone}
          />
        )}

        {currentRecall && (
          <RecalledOverlay
            key={currentRecall.bannerKey}
            playerName={currentRecall.playerName}
            rowHeight={baseRowHeight}
            onDone={handleRecallDone}
          />
        )}
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────
// AnimatedTeamList
// ─────────────────────────────────────────────
interface AnimatedTeamListProps {
  teams: any[];
  gradientStyle: React.CSSProperties;
  apiEnabled: boolean;
  baseRowHeight: number;
  baseHealthBar: number;
  matchId: string | null;
  recallEvents: RecallEvent[];
}

const AnimatedTeamList = ({
  teams,
  gradientStyle,
  apiEnabled,
  baseRowHeight,
  baseHealthBar,
  matchId,
  recallEvents,
}: AnimatedTeamListProps) => {
  const transitionReady = useTransitionReady();

  const containerHeight = teams.length * baseRowHeight;

  return (
    <div style={{ position: 'relative', height: `${containerHeight}px`, width: '100%' }}>
      {stableRows(teams).map(({ team, index }) => (
        <AnimatedTeamRow
          // Composite key: on a match switch matchId changes and every row
          // remounts, tearing down wasEliminatedRef / overlayKeyRef and the
          // shared recall-banner queue so no ELIMINATED / RECALLED state
          // leaks from the previous match. (useRecallEvents itself also
          // resets its tracker on the match-id change.)
          key={`${matchId ?? 'nomatch'}:${team._id}`}
          team={team}
          index={index}
          gradientStyle={gradientStyle}
          apiEnabled={apiEnabled}
          baseRowHeight={baseRowHeight}
          baseHealthBar={baseHealthBar}
          transitionReady={transitionReady}
          recallEvents={recallEvents}
        />
      ))}
    </div>
  );
};

// ─────────────────────────────────────────────
// LiveStats (main component)
// ─────────────────────────────────────────────
const LiveStats: React.FC<LiveStatsProps> = ({
  tournament,
  round,
  match,
  matchData: propMatchData,
  overallData: propOverallData,
}) => {
  // matchData now comes straight from the prop — PublicThemeRenderer owns
  // the single socket connection, merges every 'bulkUpdate' push into its
  // own state, and passes the freshly-merged object down here. No local
  // mirror state, no socket handlers, no manual patch-merging needed.
  const matchData = propMatchData ?? null;

  // ── Sorted teams ──────────────────────────────
  // 'liveUntilDead': previous total points + this match's kills, for every team
  // (alive or out), re-sorted on each kill; no placement points during the game.
  const sortedTeams: SortedTeam[] = useSortedTeams(matchData, propOverallData, 'liveUntilDead');
  // ── Layout constants ──────────────────────────
  // Whole-pixel rows sized so rows + legend + Smash bar always fit under
  // the list top (260) — no scaleY squash, so text stays sharp (Theme8 fit).
  const { baseRowHeight, baseHealthBar } = useMemo(() => {
    const available = 1080 - 260 - 30 - 40 - 12;
    const baseRowHeight = fitRowHeight(sortedTeams.length, available, 50, 30);
    const baseHealthBar = Math.round(baseRowHeight * 0.8);
    return { baseRowHeight, baseHealthBar };
  }, [sortedTeams.length]);

  // ── Gradient ──────────────────────────────────
  const gradientStyle = useMemo<React.CSSProperties>(
    () => ({
      background: `linear-gradient(135deg, ${tournament.primaryColor || '#000'}, ${tournament.secondaryColor || '#333'})`,
    }),
    [tournament.primaryColor, tournament.secondaryColor]
  );

  const apiEnabled = round?.apiEnable === true;
  // Shared per-player recall detection — isRondoMap-gated internally, so it
  // returns [] on non-recall maps. Rows filter this to their own team.
  const recallEvents = useRecallEvents(matchData, match);
  // Recall left (Rondo): server recallsUsed per player, same as Theme2/8/9.
  const recallInfo = useRecallsUsed(matchData, match, recallEvents);
  const headCols = rowCols(recallInfo.on);
  const panelW = headCols.total;
  const topTeam = sortedTeams[0];

  if (!matchData) {
    return (
      <svg width="1920" height="1080" viewBox="0 0 1920 1080" fill="none" xmlns="http://www.w3.org/2000/svg">
        <text x="1600" y="350" fontFamily="Arial" fontSize="24" fill="white">No match data</text>
      </svg>
    );
  }

  return (
    <RecallLeftContext.Provider value={recallInfo}>
    <div className="w-[1920px] h-[1080px] flex justify-end relative top-[0px]">
      <LiveRowKeyframes />
      {/* ── Top team hero card ── */}
      <div
        className="h-[190px] top-[70px] right-0 relative"
        style={{ ...gradientStyle, width: panelW }}
      >
        <div
          className="absolute top-[150px] right-0 h-[40px] text-[1.1rem] font-[Righteous]
                     flex items-center justify-between px-4 font-bold text-white text-sm z-50"
          style={{
            width: panelW,
            background: `linear-gradient(to right, rgba(0,0,0,0) 40%, ${tournament.primaryColor} 80%)`,
          }}
        >
          <span className="absolute" style={{ left: headCols.tag.left + 14 }}>TEAM</span>
          {(['alive', 'recall', 'pts', 'kills'] as const).map((k) =>
            headCols[k].width ? (
              <span key={k} className="absolute" style={{ left: headCols[k].center, transform: 'translateX(-50%)' }}>
                {k.toUpperCase()}
              </span>
            ) : null
          )}
        </div>

        {topTeam?.players.map((player: Player, index: number) => (
          <div
            key={player._id}
            className="absolute w-[180px] h-[190px] z-0"
            style={{
              left: `${-5 + index * 80}px`,
              top: '50%',
              transform: 'translateY(-50%)',
              zIndex: 1,
            }}
          >
            <img
              src={playerPhoto(player.picUrl) || characterForPlayer(player)}
              alt={player.playerName}
              className="w-full h-full"
              onError={e => { (e.target as HTMLImageElement).src = characterForPlayer(player); }}
            />
          </div>
        ))}

        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/70 to-black h-[100px] top-[90px] z-10" />
      </div>

      {/* ── Animated team rows ── */}
      <div className="absolute right-0 top-[260px]" style={{ width: panelW }}>
        <div>
          <AnimatedTeamList
            teams={sortedTeams}
            gradientStyle={gradientStyle}
            apiEnabled={apiEnabled}
            baseRowHeight={baseRowHeight}
            baseHealthBar={baseHealthBar}
            matchId={matchData?._id ?? null}
            recallEvents={recallEvents}
          />

          <div
          
            className="w-full h-[30px] font-[AGENCYB] bg-[#282828] flex justify-center items-center text-white font-bold"
          >
            ALIVE{' '}
            <span className="bg-green-500 w-[20px] h-[20px] ml-[5px] border border-black" />
          <div className="flex items-center ml-[20px]">
              KNOCK{' '}
              <span className="bg-red-500 w-[20px] h-[20px] ml-[5px] border border-white" />
            </div>
            <div className="flex items-center ml-[20px]">
              DEAD{' '}
              <span className="bg-[#282828] w-[20px] h-[20px] ml-[5px] border border-white" />
            </div>
            {recallInfo.on && (
              <div className="flex items-center ml-[20px]">
                <RecallLegendKey size={20} />
              </div>
            )}
            
          </div>
          {/* Smash Point: shown only when set for this match (shared/components/SmashPointBar). */}
          <SmashPointBar match={match} tournament={tournament} height={38} />
        </div>
      </div>
    </div>
    </RecallLeftContext.Provider>
  );
};


// Memoised: a live tick re-renders only the rows whose team changed
// (useSortedTeams keeps an unchanged team's object).
const AnimatedTeamRow = React.memo(AnimatedTeamRowBase);

export default LiveStats;