import React, { memo, useContext } from 'react';
import SmashPointBar from '../../shared/components/SmashPointBar';
import { motion } from 'framer-motion';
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
  stableRows,
} from '../../shared/components/liveRowFx';
import TeamRecallOverlay from '../../shared/components/TeamRecallOverlay';
import { TeamLogo } from '../../shared/components/TeamLogo';
// NOTE: SocketManager import removed, along with the six manual socket
// event handlers and the localMatchData mirror they wrote into.
// PublicThemeRenderer owns the single socket connection, listens to
// 'bulkUpdate', and passes freshly-merged `matchData` / `overallData` down
// as props on every change — this component now derives everything
// straight off those props via useSortedTeams, same as the Theme2 conversion.
//
// NOTE: Player / Team / MatchData are imported from useSortedTeams, NOT
// redeclared here — two same-named-but-different-shaped interfaces are
// unrelated types to TypeScript even with an identical name.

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

const ROW_H = 41; // designed row: 36 px bars + 4 px top gap + 1 px border

// ─────────────────────────────────────────────
// TeamRow — Theme5 look; Theme2/8/9 behaviour:
//   rank climb (top transition), entrance, ELIMINATED wipe, RECALLED banner,
//   recall-left bolts (Rondo, in a tab left of the row), pts/kills tick.
// ─────────────────────────────────────────────
interface TeamRowProps {
  team: any;
  index: number;
  rowHeight: number;
  baseHealthBar: number;
  round?: Round | null;
  primaryColor: string;
  secondaryColor: string;
  transitionReady: boolean;
  recallEvents: RecallEvent[];
}

const TeamRowBase = ({ team, index, rowHeight, baseHealthBar, round, primaryColor, secondaryColor, transitionReady, recallEvents }: TeamRowProps) => {
  const elim = useEliminationFlash(team.isAllDead);
  const entranceDelay = useEntranceDelay(index);
  const recall = useContext(RecallLeftContext);
  // Shared per-tick "all dead right now" (recall-safe — toggles
  // back to false when a Rondo recall revives someone).
  const hasLiveState5 = team.isAllDead;

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: index * rowHeight,
        height: rowHeight,
        transition: reorderTransition(transitionReady),
      }}
    >
      {recall.on && (
        <div
          style={{
            position: 'absolute',
            right: '100%',
            top: 0,
            width: RECALL_COL_W,
            height: '100%',
            display: 'flex',
            background: '#202020f9',
            borderRight: `3px solid ${primaryColor}`,
            borderBottom: '1px solid #e5e7eb',
            boxSizing: 'border-box',
          }}
        >
          <RecallColumn players={team.players} height={baseHealthBar - 6} dim={hasLiveState5} fill={secondaryColor} edge={primaryColor} />
        </div>
      )}
                <div
                  className={`lrx-row flex bg-[#202020f9] justify-between px-4 text-white text-[1.7rem] border-b font-[AGENCYB] relative team-container`}
                  style={{ height: '100%', boxSizing: 'border-box', animationDelay: `${entranceDelay}ms` }}
                >
                  <TeamRecallOverlay recallEvents={recallEvents} teamId={String(team._id ?? (team as any).teamId ?? '')} rowHeight={rowHeight} />
                  {/* Index */}
                  <div
                    className="w-[50px] text-center absolute left-0"
                    style={{
                      backgroundImage: `linear-gradient(to bottom right, ${primaryColor}, ${secondaryColor})`,
                      opacity: hasLiveState5 ? 0.5 : 1,
                    }}
                  >
                    {index + 1}
                  </div>

                  {/* Team Logo */}
                  <div className="z-10">
                    {team.teamLogo && (
                      <TeamLogo
                        logo={team.teamLogo} flag={team.teamFlag}
                        alt={`${team.teamTag} logo`}
                        className="absolute left-[53px] w-9 h-9"
                        style={{ opacity: hasLiveState5 ? 0.5 : 1 }}
                      />
                    )}
                  </div>

                  {/* Team Name */}
                  <div
                    style={{ opacity: hasLiveState5 ? 0.7 : 1 }}
                    className="w-[130px] z-0 absolute left-[50px] text-white pl-[40px] text-left"
                  >
                    {team.teamTag}
                  </div>

                  {/* Alive / Player Health Bars or MISS */}
                  {team.players.length === 0 ? (
                    <div className="w-[60px] flex justify-start gap-1 left-[-84px] relative top-[2px] text-white font-[300]">
                      MISS
                    </div>
                  ) : (
                    <div className="w-[60px] flex justify-start gap-1 left-[-90px] relative top-[-2px]">
                      {team.players.map((p: Player, idx: number) => {
                        const isDead = isPlayerDead(p);
                        const isAlive = [0, 1, 2, 3].includes(p.liveState);
                        const isKnocked = p.liveState === 4;
                        const useApiHealth = round?.apiEnable === true;

                        let barHeight = 0;
                        let barColor = '';

                        if (useApiHealth) {
                          if (isDead) {
                            barHeight = baseHealthBar;
                            barColor = '#4a4a4a';
                          }
                          else if (isKnocked) {
                            const healthRatio = Math.max(
                              0,
                              Math.min(1, p.health / (p.healthMax || 100))
                            );
                            barHeight = healthRatio * baseHealthBar;
                            barColor = "red"; // 🔥 Knocked → PRIMARY
                          }
                          else if (isAlive) {
                            const healthRatio = Math.max(
                              0,
                              Math.min(1, p.health / (p.healthMax || 100))
                            );
                            barHeight = healthRatio * baseHealthBar;
                            barColor = "white"; // ❤️ Alive → SECONDARY
                          }
                        }
                        else {
                          if (isDead) {
                            barHeight = baseHealthBar;
                            barColor = '#4a4a4a';
                          }
                          else if (isKnocked) {
                            barHeight = baseHealthBar;
                            barColor = "red"; // 🔥 Knocked → PRIMARY
                          }
                          else if (isAlive) {
                            barHeight = baseHealthBar;
                            barColor = "white"; // ❤️ Alive → SECONDARY
                          }
                        }

                        const maxHeight = 36;

                        return (
                          <div
                            key={p._id}
                            className="mt-[4px]"
                            style={{
                              width: "10px",
                              height: `${maxHeight}px`,
                              position: "relative",
                              overflow: "hidden",
                            }}
                          >
                            <div
                              className={barColor}
                              style={{
                                opacity: hasLiveState5 ? 0.8 : 1,
                                width: "100%",
                                height: `${barHeight}px`,
                                position: "absolute",
                                bottom: 0,
                                transition: "height 0.3s ease",
                                backgroundColor: barColor
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
    <div
                    style={{ opacity: hasLiveState5 ? 0.8 : 1 }}
                    className="absolute left-[255px]"
                  >
                    <span key={team.totalKills} className="lrx-tick">{team.totalKills}</span>
                  </div>
                  {/* Total Points */}
                  <div
                    style={{ opacity: hasLiveState5 ? 0.8 : 1 }}
                    className="absolute left-[295px]"
                  >
                    <span key={team.totalPoints} className="lrx-tick">{team.totalPoints}</span>
                  </div>
                  {elim.show && (
                    <EliminatedWipe
                      key={elim.key}
                      background={`linear-gradient(to bottom right, ${primaryColor}, ${secondaryColor})`}
                      rowHeight={rowHeight}
                      onDone={elim.onDone}
                    />
                  )}
                </div>
    </div>
  );
};
// a live tick re-renders only the rows whose team changed
const TeamRow = memo(TeamRowBase);

const TeamRows = (props: Omit<TeamRowProps, 'team' | 'index' | 'transitionReady'> & { teams: SortedTeam[]; matchId: string | null }) => {
  const { teams, matchId, ...rest } = props;
  const transitionReady = useTransitionReady();
  return (
    <div style={{ position: 'relative', height: teams.length * rest.rowHeight }}>
      {stableRows(teams).map(({ team, index }) => (
        // matchId in the key → rows remount on a match switch (no state leaks)
        <TeamRow key={`${matchId ?? 'nomatch'}:${team._id}`} team={team} index={index} transitionReady={transitionReady} {...rest} />
      ))}
    </div>
  );
};

const LiveStats: React.FC<LiveStatsProps> = ({ tournament, round, match, matchData, overallData }) => {
  // Matches the old behavior: matchNo 1 (first match of the round) never
  // folded in overall standings, only live in-match points/kills.
  // 'liveUntilDead': previous total points + this match's kills, for every team
  // (alive or out), re-sorted on each kill; no placement points during the game.
  // overallData is passed unconditionally now — the shared hook's
  // prior-baseline math already handles match 1 (nothing to fold in yet).
  const sortedTeams: SortedTeam[] = useSortedTeams(matchData, overallData, 'liveUntilDead');
  // Shared per-player recall detection — isRondoMap-gated internally.
  const recallEvents = useRecallEvents(matchData, match);
  // Recall left (Rondo): server recallsUsed per player, same as Theme2/8/9.
  const recallInfo = useRecallsUsed(matchData, match, recallEvents);

  const baseHealthBar = 36; // original health bar height

  if (!matchData) {
    return (
      <div style={{ color: "red", padding: 20, fontWeight: "bold" }}>No match data</div>
    );
  }

  const primaryColor = tournament.primaryColor || "#6b21a8"; // fallback purple
  const secondaryColor = tournament.secondaryColor || "#c084fc"; // fallback light purple

  return (
    <RecallLeftContext.Provider value={recallInfo}>
    <div className="w-[1920px] h-[1080px] absolute flex justify-end ">
      <LiveRowKeyframes />
      <motion.div
        initial={{ opacity: 0, x: 500 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 1, delay: 1 }}
        className="w-[330px] h-[800px] relative top-[0px]"
      >
        {/* Header */}
        <div
          style={{
            backgroundImage: `linear-gradient(to bottom right, ${primaryColor}, ${secondaryColor}), url('https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1748293303/purple-waves-light-abstract-zg_qfebgm.jpg')`,
            backgroundSize: "cover",
            backgroundBlendMode: "screen",
          }}
          className="w-full h-[30px] relative top-[5px]"
        >
          <div className="text-white flex text-[1rem] font-[supermolot] font-[100] justify-center tracking-wider ml-[30px] pt-[10px] w-full scale-y-[1] relative">

            <div className="absolute left-[40px] top-0">TEAM</div>
            <div className="absolute left-[125px] top-0">STATUS</div>
             <div className="absolute left-[210px] top-0">KILLS</div>
            <div className="absolute left-[265px] top-0">PTS</div>
          </div>
          {/* RECALL header tab (Rondo) — over the bolt tabs, left of the panel */}
          {recallInfo.on && (
            <div
              className="absolute top-0 h-full text-white text-[1rem] font-[supermolot] font-[100] tracking-wider flex items-center justify-center"
              style={{ right: '100%', width: RECALL_COL_W, backgroundImage: `linear-gradient(to bottom right, ${primaryColor}, ${secondaryColor})` }}
            >
              RECALL
            </div>
          )}
        </div>

        {/* Teams List */}
        <div className="mt-[5px]">
          <TeamRows
            teams={sortedTeams}
            matchId={matchData?._id ?? null}
            rowHeight={ROW_H}
            baseHealthBar={baseHealthBar}
            round={round}
            primaryColor={primaryColor}
            secondaryColor={secondaryColor}
            recallEvents={recallEvents}
          />
        </div>

        {/* Legend */}
        <div
          style={{
            backgroundImage: `linear-gradient(to bottom right, ${primaryColor}, ${secondaryColor})`,
          }}
          className="w-[310px] bg-white h-[20px] mt-0 flex items-center"
        >
          <div className="w- h-[100%] relative left-[20px] flex pl-[10px] ">
            <div className="font-[supermolot] text-white font-[300] mr-[10px] pr-[7px]">
              ALIVE
            </div>
            <div className="w-[12px] h-[12px] mt-[4px] bg-white relative left-[-10px]"></div>
          </div>
          <div className="w-[300px] h-[100%] relative left-[20px] bg-gradient-to-l from-[#ffffff] to-[#a5a5a5] flex pl-[10px]">
            <div className="font-[supermolot] text-black font-[300] mr-[10px] pr-[7px] ">
              KNOCK
            </div>
            <div className="w-[12px] h-[12px] mt-[4px] bg-red-600 relative left-[-10px]"></div>
            <div className={`font-[supermolot] text-black font-[300] mr-[10px] pr-[7px] ${recallInfo.on ? "pl-[4px]" : "pl-[16px]"}`}>
              DEAD
            </div>
            <div className="w-[12px] h-[12px] mt-[4px] bg-[#4a4a4a] relative left-[-10px]"></div>
            {recallInfo.on && (
              <span className="font-[supermolot] text-black font-[300] text-[14px] flex items-center ml-[-8px]">
                <RecallLegendKey size={12} fill={secondaryColor} edge={primaryColor} spentEdge="#4a4a4a" />
              </span>
            )}
          </div>
        </div>

        {/* Smash Point: shown only when set for this match (shared/components/SmashPointBar). */}
        <SmashPointBar match={match} tournament={tournament} height={34} style={{ marginTop: 4, width: 310 }} />
      </motion.div>
    </div>
    </RecallLeftContext.Provider>
  );
};

export default LiveStats;
