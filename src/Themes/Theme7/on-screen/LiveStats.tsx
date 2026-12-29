import SmashPointBar from '../../shared/components/SmashPointBar';
import React, { useMemo, memo, useContext } from 'react';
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
  HEALTH_BAR_W,
  HEALTH_BAR_GAP,
  layoutCols,
} from '../../shared/components/liveRowFx';
import TeamRecallOverlay from '../../shared/components/TeamRecallOverlay';
import { TeamLogo } from '../../shared/components/TeamLogo';

// Fixed row columns (px). They add up to the panel: 480, or 480 + the
// RECALL column on Rondo. Header labels are centred over the same numbers.
const rowCols = (recallOn: boolean) =>
  layoutCols([
    ['rank', 56],
    ['tag', 210],
    ['kills', 64],
    ['pts', 64],
    ['alive', 86],
    ['recall', recallOn ? RECALL_COL_W : 0],
  ]);
// NOTE: SocketManager import removed — this component no longer opens its
// own socket subscription. PublicThemeRenderer owns the single socket
// connection, listens to 'bulkUpdate', and passes the freshly-merged
// matchData / overallData down as props on every change. That prop update
// is what re-renders this component now — see useSortedTeams below.
//
// NOTE: Player / Team / MatchData are imported from useSortedTeams, NOT
// redeclared here. Two same-named-but-different-shaped interfaces (e.g. a
// required vs optional field) are unrelated types to TypeScript even with
// an identical name — that's what caused the TS2345 error. Every theme
// should import these types from the shared hook instead of copy-pasting
// its own version.
//
// This file was ported from the HTML/div-based "LiveData" layout, kept
// under the LiveStats name/sort semantics. The only functional addition
// versus the ported layout is the POINTS stat, placed beside KILLS in the
// stats block (LiveData only rendered kills; LiveStats' totalPoints stat
// is preserved here).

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
        className="lrx-row w-full relative flex items-center text-black font-bold border-b-[#000000]  font-[RELIDUX] text-[2rem]"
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
        <div
          className="relative flex-shrink-0 flex items-center justify-center text-white overflow-hidden box-border border border-white"
          style={{ width: cols.rank.width, height: `${baseRowHeight}px`, ...gradientStyle }}
        >
          {/* Black overlay */}
          <div className="absolute inset-0 bg-black/70 pointer-events-none" />

          {/* Content stays above overlay */}
          <div className="relative z-10 flex items-center justify-center">
            {team.players.some((p: Player) => p.isFiring) ? (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 500 500"
                className="w-[44px] h-[44px] animate-pulse"
                style={{
                  transform: 'rotate(90deg)',
                  filter: 'drop-shadow(0 0 18px red) drop-shadow(0 0 30px red)',
                  transition: 'all 0.2s ease-in-out',
                }}
              >
                <g fill="white" stroke="red" strokeWidth="2">
                  <polygon points="285.374,191.068 285.374,151.082 218.227,151.082 218.227,191.068 204.646,218.23 298.955,218.23" />
                  <rect x="201.441" y="235.015" width="100.721" height="184.656" />
                  <path d="M270.558,41.682L259.84,5.985C258.774,2.434,255.509,0,251.799,0c-3.702,0-6.975,2.434-8.041,5.984l-10.71,35.697c-9.031,30.107-13.765,61.23-14.512,92.613h66.535C284.323,102.912,279.589,71.789,270.558,41.682z" />
                </g>

                <path
                  d="M294.703,458.164c0.26-0.688,0.537-1.368,0.713-2.09l4.902-19.615h-97.037l4.893,19.615c0.185,0.722,0.453,1.402,0.722,2.09c-4.516,3.794-7.453,9.417-7.453,15.763v8.998c0,11.407,9.275,20.681,20.681,20.681h59.358c11.398,0,20.681-9.275,20.681-20.681v-8.998C302.165,467.581,299.228,461.957,294.703,458.164z"
                  fill="white"
                  stroke="red"
                  strokeWidth="2"
                />
              </svg>
            ) : (
              <span className="text-[17px]">{index + 1}</span>
            )}
          </div>
        </div>

        {/* Tag */}
        <div
          className="h-full flex-shrink-0 overflow-hidden flex items-center justify-start gap-2 pl-[10px] text-white bg-white box-border border border-white"
          style={{ width: cols.tag.width, height: `${baseRowHeight}px`, ...gradientStyle }}
        >
          <TeamLogo
            style={{
              background: 'linear-gradient(180deg, #a8a8a8 0%, #ffffff 100%)',
            }}
            logo={team.teamLogo} flag={team.teamFlag} fallback={'/def_logo.png'}
            alt=""
            className="w-[30px] h-[30px] object-contain  scale-[1.5] mr-[5px] relative left-[-3px] top-[2px]"
          />
          <span className="text-left text-[17px] tracking-widest">{team.teamTag.toUpperCase()}</span>
        </div>

        {/* Stats */}
        <div className="h-full flex-shrink-0 flex items-center text-white bg-[#000000d7] box-border border border-white overflow-hidden" style={{ width: cols.total - cols.kills.left }}>
          {/* Kills */}
          <div className="h-full flex-shrink-0 flex items-center justify-center text-[19px] text-white text-center overflow-hidden" style={{ width: cols.kills.width }}>
            <span key={team.totalKills} className="lrx-tick">{team.totalKills}</span>
          </div>

          {/* Points — kept intact from the SVG LiveStats version, placed beside kills */}
          <div className="h-full flex-shrink-0 flex items-center justify-center text-[19px] text-white text-center border-l border-white/20 overflow-hidden" style={{ width: cols.pts.width }}>
            <span key={team.totalPoints} className="lrx-tick">{team.totalPoints}</span>
          </div>

          {/* Health Bars */}
          <div className="h-full flex-shrink-0 flex items-center justify-center overflow-hidden" style={{ width: cols.alive.width }}>
            {team.players.length === 0 ? (
              <div className="w-full text-center text-white text-[15px] font-bold font-[RELIDUX]">
                MISS
              </div>
            ) : (
              <div className="w-full h-full flex items-center justify-center" style={{ gap: HEALTH_BAR_GAP }}>
                {team.players.map((player: Player) => (
                  <PlayerHealthBar
                    key={player._id}
                    player={player}
                    apiEnabled={apiEnabled}
                    baseHealthBar={baseHealthBar}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Recall left (Rondo) — one bolt per player, same order as the bars */}
          <RecallColumn players={team.players} height={baseHealthBar} dim={team.isAllDead} style={{ borderLeft: '1px solid rgba(255,255,255,0.2)' }} />
        </div>

        {elim.show && (
          <EliminatedWipe
            key={elim.key}
            background={String(gradientStyle.background)}
            fontFamily={"'RELIDUX', sans-serif"}
            rowHeight={baseRowHeight}
            onDone={elim.onDone}
          />
        )}

        <TeamRecallOverlay
          recallEvents={recallEvents}
          teamId={String(team._id ?? team.teamId ?? '')}
          rowHeight={baseRowHeight}
        />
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
          // Composite key: match switch → matchId changes → row remounts →
          // wasEliminatedRef / overlayKeyRef can't leak a stale ELIMINATED.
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
//
// No socket subscription anymore. PublicThemeRenderer owns the single
// socket connection for the page, listens to 'bulkUpdate', and re-renders
// this component with fresh `matchData` / `overallData` props whenever
// the backend pushes a change. useSortedTeams (shared across every theme's
// Alerts/LiveStats/battlebar) does all the derived-stat work that used to
// live in mergeMatchPatch + six separate socket handlers here.
//
// Sort mode kept as 'liveUntilDead' (this file's original behaviour):
// while a team is alive it's ranked by this match's live points (kills
// tiebreak); once eliminated it locks to cumulative totalPoints standing.
// ─────────────────────────────────────────────
const LiveStats: React.FC<LiveStatsProps> = ({
  tournament,
  round,
  match,
  matchData,
  overallData,
}) => {
  const sortedTeams: SortedTeam[] = useSortedTeams(matchData, overallData, 'liveUntilDead');
  // Shared per-player recall detection — isRondoMap-gated internally.
  const recallEvents = useRecallEvents(matchData, match);
  // Recall left (Rondo): server recallsUsed per player, same as Theme2/8/9.
  const recallInfo = useRecallsUsed(matchData, match, recallEvents);
  const headCols = rowCols(recallInfo.on);
  const panelW = headCols.total;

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

  if (!matchData) {
    return (
      <svg width="1920" height="1080" viewBox="0 0 1920 1080" fill="none" xmlns="http://www.w3.org/2000/svg">
        <text x="1600" y="350" fontFamily="Arial" fontSize="24" fill="white">No match data</text>
      </svg>
    );
  }

  return (
    <RecallLeftContext.Provider value={recallInfo}>
    <div className="w-[1920px] h-[1080px] flex justify-end relative  top-[0px]">
      <LiveRowKeyframes />
      {/* ── Header ── */}
      <div
        className="h-[0px] top-[70px] right-0 relative"
        style={{ ...gradientStyle, width: panelW }}
      >
        <div
          className="absolute top-[160px] right-0 h-[30px] text-[1.1rem] font-[RELIDUX]
                     flex items-center justify-between px-4 font-bold text-black text-sm z-50"
          style={{
            width: panelW,
            background: `white`,
            color: tournament.primaryColor,
          }}
        >
          <span className="absolute skew-x-[-10deg]" style={{ left: headCols.rank.center, transform: 'translateX(-50%) skewX(-10deg)' }}>#</span>
          <span className="absolute" style={{ left: headCols.tag.left + 12, transform: 'skewX(-10deg)' }}>TEAM</span>
          {(['kills', 'pts', 'alive', 'recall'] as const).map((k) =>
            headCols[k].width ? (
              <span
                key={k}
                className="absolute"
                style={{ left: headCols[k].center, transform: 'translateX(-50%) skewX(-10deg)', fontSize: k === 'recall' ? 12 : undefined }}
              >
                {k.toUpperCase()}
              </span>
            ) : null
          )}
        </div>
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
            style={{
              clipPath: 'polygon(0 0, 100% 0, 100% 100%, 15px 100%, 0 5px)',
            }}
            className="w-[430px] h-[20px] font-[RELIDUX] bg-[#282828] flex justify-center items-center text-white font-bold text-[12px] left-[100px] absolute"
          >
            ALIVE{' '}
            <span className="bg-green-500 w-[15px] h-[15px] ml-[5px] border border-black" />
            <div className="flex items-center ml-[20px]">
              KNOCK{' '}
              <span className="bg-red-500 w-[15px] h-[15px] ml-[5px] border border-white" />
            </div>
            <div className="flex items-center ml-[20px]">
              DEAD{' '}
              <span className="bg-[#282828] w-[15px] h-[15px] ml-[5px] border border-white" />
            </div>
            {recallInfo.on && (
              <div className="flex items-center ml-[20px]">
                <RecallLegendKey size={15} />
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