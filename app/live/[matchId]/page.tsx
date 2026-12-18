'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, CloudRain, Ban, Trophy, Calendar, MapPin } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { Match, Team, Player, ScorecardSummary, Delivery, Innings } from '@/types/cricket';
import { getMatchBallsPerOver, getMatchDlsState, getMatchMaxWickets, parseMatchRules } from '@/lib/matchRules';
import { calculateDlsParScore } from '@/lib/dls';
import { useScoreBurst } from '@/lib/useScoreBurst';
import ScoreBurstBadge from '@/components/ScoreBurstBadge';
import TeamLogo from '@/components/TeamLogo';
import CricketLoader from '@/components/CricketLoader';
import PlayerAvatar from '@/components/PlayerAvatar';

interface BattingScorecardPlayer {
  playerId: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  dismissal: string | null;
}

interface BowlingScorecardPlayer {
  playerId: string;
  balls: number;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  economy: string;
}

interface BattingScorecard {
  inningsNumber: number;
  teamId: string | null;
  batters: BattingScorecardPlayer[];
  bowlers: BowlingScorecardPlayer[];
  runs: number;
  wickets: number;
  overs: string;
  extras: number;
}

function getDismissalText(delivery: Delivery, players: Player[]): string {
  const wicketType = (delivery.wicket_type || 'out').trim().toLowerCase().replace(/[_-]+/g, ' ');
  const bowlerName = players.find((player) => player.id === delivery.bowler_id)?.name;
  const fielderName = players.find((player) => player.id === delivery.fielder_id)?.name;

  if (wicketType === 'bowled') return bowlerName ? `b ${bowlerName}` : 'Bowled';
  if (wicketType === 'lbw') return bowlerName ? `lbw b ${bowlerName}` : 'lbw';
  if (wicketType === 'caught') {
    return [fielderName ? `c ${fielderName}` : 'Caught', bowlerName ? `b ${bowlerName}` : '']
      .filter(Boolean)
      .join(' ');
  }
  if (wicketType === 'run out') return fielderName ? `run out (${fielderName})` : 'run out';
  if (wicketType === 'stumped') {
    return [fielderName ? `st ${fielderName}` : 'Stumped', bowlerName ? `b ${bowlerName}` : '']
      .filter(Boolean)
      .join(' ');
  }
  if (wicketType === 'hit wicket') return bowlerName ? `hit wicket b ${bowlerName}` : 'Hit wicket';

  return wicketType.charAt(0).toUpperCase() + wicketType.slice(1);
}

function buildBattingScorecard(
  inningsNumber: number,
  teamId: string | null,
  deliveries: Delivery[],
  players: Player[],
  ballsPerOver: number,
  totals: { runs?: number | null; wickets?: number | null; overs?: number | null },
  currentBatterIds: Array<string | undefined>
): BattingScorecard {
  const batters = new Map<string, BattingScorecardPlayer>();
  const ensureBatter = (playerId?: string | null) => {
    if (!playerId) return undefined;
    if (!batters.has(playerId)) {
      batters.set(playerId, {
        playerId,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        dismissal: null,
      });
    }
    return batters.get(playerId);
  };

  deliveries.forEach((delivery) => {
    const batter = ensureBatter(delivery.batter_id);
    ensureBatter(delivery.non_striker_id);
    if (batter) {
      batter.runs += delivery.batter_runs || 0;
      if (delivery.extra_type !== 'wide') batter.balls += 1;
      if (delivery.batter_runs === 4) batter.fours += 1;
      if (delivery.batter_runs === 6) batter.sixes += 1;
    }

    if (delivery.is_wicket && delivery.dismissed_player_id) {
      const dismissedBatter = ensureBatter(delivery.dismissed_player_id);
      if (dismissedBatter) dismissedBatter.dismissal = getDismissalText(delivery, players);
    }
  });

  currentBatterIds.forEach(ensureBatter);

  const bowlers = new Map<
    string,
    {
      balls: number;
      runs: number;
      wickets: number;
      overs: Map<number, { balls: number; teamRuns: number }>;
    }
  >();
  deliveries.forEach((delivery) => {
    if (!delivery.bowler_id) return;
    let bowler = bowlers.get(delivery.bowler_id);
    if (!bowler) {
      bowler = { balls: 0, runs: 0, wickets: 0, overs: new Map() };
      bowlers.set(delivery.bowler_id, bowler);
    }

    let over = bowler.overs.get(delivery.over_number);
    if (!over) {
      over = { balls: 0, teamRuns: 0 };
      bowler.overs.set(delivery.over_number, over);
    }

    const isLegalBall = delivery.extra_type !== 'wide' && delivery.extra_type !== 'no_ball';
    if (isLegalBall) {
      bowler.balls += 1;
      over.balls += 1;
    }
    bowler.runs += getBowlerRunsConceded(delivery);
    bowler.wickets += isBowlerCreditedWicket(delivery) ? 1 : 0;
    over.teamRuns += (delivery.batter_runs || 0) + (delivery.extra_runs || 0);
  });

  const extras = deliveries.reduce((total, delivery) => total + (delivery.extra_runs || 0), 0);
  const calculatedRuns =
    Array.from(batters.values()).reduce((total, batter) => total + batter.runs, 0) + extras;
  const legalBalls = deliveries.filter((delivery) => delivery.extra_type !== 'wide' && delivery.extra_type !== 'no_ball').length;
  const calculatedOvers = `${Math.floor(legalBalls / ballsPerOver)}.${legalBalls % ballsPerOver}`;

  return {
    inningsNumber,
    teamId,
    batters: Array.from(batters.values()),
    bowlers: Array.from(bowlers, ([playerId, figures]) => ({
      playerId,
      balls: figures.balls,
      overs: `${Math.floor(figures.balls / ballsPerOver)}.${figures.balls % ballsPerOver}`,
      maidens: Array.from(figures.overs.values()).filter(
        (over) => over.balls >= ballsPerOver && over.teamRuns === 0
      ).length,
      runs: figures.runs,
      wickets: figures.wickets,
      economy:
        figures.balls > 0
          ? (figures.runs / (figures.balls / ballsPerOver)).toFixed(2)
          : '0.00',
    })),
    runs: totals.runs ?? calculatedRuns,
    wickets: totals.wickets ?? deliveries.filter((delivery) => delivery.is_wicket).length,
    overs: totals.overs == null ? calculatedOvers : Number(totals.overs).toFixed(1),
    extras,
  };
}

function formatLiveDate(dateStr?: string | null): string | null {
  if (!dateStr) return null;
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return null;
  }
}

function safeTime(dateStr?: string | null): number {
  if (!dateStr) return 0;
  try {
    const t = new Date(dateStr).getTime();
    return isNaN(t) ? 0 : t;
  } catch {
    return 0;
  }
}

function getBowlerRunsConceded(delivery: Delivery): number {
  return (
    delivery.batter_runs +
    (delivery.extra_type === 'wide' || delivery.extra_type === 'no_ball'
      ? delivery.extra_runs
      : 0)
  );
}

function isBowlerCreditedWicket(delivery: Delivery): boolean {
  return delivery.is_wicket && !/run[\s_-]?out/i.test(delivery.wicket_type || '');
}

export default function LiveMatchView() {
  const params = useParams();
  const matchId = params.matchId as string;

  const [match, setMatch] = useState<Match | null>(null);
  const [teamA, setTeamA] = useState<Team | null>(null);
  const [teamB, setTeamB] = useState<Team | null>(null);
  const [scorecard, setScorecard] = useState<ScorecardSummary | null>(null);
  const [firstInnings, setFirstInnings] = useState<Innings | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedScorecardInnings, setSelectedScorecardInnings] = useState<number | null>(null);
  const [showWinCelebration, setShowWinCelebration] = useState(false);

  useEffect(() => {
    async function loadData(showLoader = false) {
      if (showLoader) setLoading(true);
      const { data: matchData } = await supabase
        .from('matches')
        .select('*')
        .eq('id', matchId)
        .single();

      if (matchData) {
        setMatch(matchData);

        const [tA, tB, sc, inn1, del, players] = await Promise.all([
          supabase.from('teams').select('*').eq('id', matchData.team_a_id).single(),
          supabase.from('teams').select('*').eq('id', matchData.team_b_id).single(),
          supabase.from('scorecards').select('*').eq('match_id', matchId).maybeSingle(),
          supabase
            .from('innings')
            .select('*')
            .eq('match_id', matchId)
            .eq('innings_number', 1)
            .maybeSingle(),
          supabase
            .from('deliveries')
            .select('*')
            .eq('match_id', matchId)
            .order('created_at', { ascending: false }),
          supabase
            .from('players')
            .select('id, team_id, name, jersey_number, role, batting_style, bowling_style, photo_url, is_captain, is_wicket_keeper, created_at')
            .in('team_id', [matchData.team_a_id, matchData.team_b_id]),
        ]);

        if (tA.data) setTeamA(tA.data);
        if (tB.data) setTeamB(tB.data);
        if (sc.data) setScorecard(sc.data);
        if (inn1.data) setFirstInnings(inn1.data);
        if (del.data) setDeliveries(del.data);
        if (players.data) setPlayers(players.data);
      }
      if (showLoader) setLoading(false);
    }

    if (matchId) {
      loadData(true);

      // Realtime updates for match status (rain delay / suspend / winner), scorecards, and deliveries
      const channel = supabase
        .channel(`match-${matchId}-${Date.now()}`)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'matches', filter: `id=eq.${matchId}` },
          (payload) => {
            if (payload.new) {
              setMatch(payload.new as Match);
            }
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'scorecards', filter: `match_id=eq.${matchId}` },
          (payload) => {
            if (payload.new) {
              setScorecard(payload.new as ScorecardSummary);
            }
          }
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'deliveries', filter: `match_id=eq.${matchId}` },
          (payload) => {
            if (payload.new) {
            const incoming = payload.new as Delivery;
            setDeliveries((prev) =>
              prev.some((delivery) => delivery.id === incoming.id)
                ? prev
                : [incoming, ...prev]
            );
            }
          }
        )
        .on(
          'postgres_changes',
          { event: 'DELETE', schema: 'public', table: 'deliveries', filter: `match_id=eq.${matchId}` },
          (payload) => {
            if (payload.old && (payload.old as any).id) {
              setDeliveries((prev) => prev.filter((d) => d.id !== (payload.old as any).id));
            }
          }
        )
        .subscribe();

      // Resilient background sync every 3s for mobile/WebSocket drops
      const pollTimer = setInterval(() => {
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          loadData(false);
        }
      }, 3000);

      const handleFocus = () => {
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          loadData(false);
        }
      };

      window.addEventListener('focus', handleFocus);
      document.addEventListener('visibilitychange', handleFocus);

      return () => {
        clearInterval(pollTimer);
        window.removeEventListener('focus', handleFocus);
        document.removeEventListener('visibilitychange', handleFocus);
        supabase.removeChannel(channel);
      };
    }
  }, [matchId]);

  useEffect(() => {
    if (match?.status !== 'completed') return;

    setShowWinCelebration(true);
    const timer = window.setTimeout(() => setShowWinCelebration(false), 6500);
    return () => window.clearTimeout(timer);
  }, [match?.status]);

  const recentBallsList = scorecard?.recent_balls
    ? scorecard.recent_balls.split(',').filter(Boolean)
    : [];

  const scoreBurst = useScoreBurst(match?.status === 'live' ? scorecard : null);

  const timelineScrollRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (timelineScrollRef.current) {
      timelineScrollRef.current.scrollTo({
        left: timelineScrollRef.current.scrollWidth,
        behavior: 'smooth',
      });
    }
  }, [recentBallsList.length, scorecard?.overs]);

  // Helper to check if a ball tag is legal (counts toward the balls of an over)
  const isLegalBallTag = (tag: string) => !tag.includes('wd') && !tag.includes('nb');
  const ballsPerOver = getMatchBallsPerOver(match);
  const cleanStatusNote = parseMatchRules(match?.status_note).cleanNote;

  // Group deliveries into chronological overs based on cricket rules (legal balls per over)
  const overGroups = React.useMemo(() => {
    // 1. Primary source: live scorecard's recent_balls (strictly scoped to the active innings)
    if (recentBallsList && recentBallsList.length > 0) {
      const groups: {
        overNumber: number;
        balls: {
          id: string;
          tag: string;
          isWicket: boolean;
          isFour: boolean;
          isSix: boolean;
          isExtra: boolean;
        }[];
      }[] = [];

      let currentOverNumber = 1;
      let currentBalls: {
        id: string;
        tag: string;
        isWicket: boolean;
        isFour: boolean;
        isSix: boolean;
        isExtra: boolean;
      }[] = [];
      let legalBallsCount = 0;

      recentBallsList.forEach((tag, idx) => {
        currentBalls.push({
          id: `ball-${idx}-${tag}`,
          tag,
          isWicket: tag === 'W',
          isFour: tag === '4' || tag.startsWith('4'),
          isSix: tag === '6' || tag.startsWith('6'),
          isExtra: tag.includes('wd') || tag.includes('nb') || tag.includes('b') || tag.includes('lb'),
        });

        if (isLegalBallTag(tag)) {
          legalBallsCount++;
        }

        if (legalBallsCount === ballsPerOver) {
          groups.push({
            overNumber: currentOverNumber,
            balls: currentBalls,
          });
          currentOverNumber++;
          currentBalls = [];
          legalBallsCount = 0;
        }
      });

      if (currentBalls.length > 0) {
        groups.push({
          overNumber: currentOverNumber,
          balls: currentBalls,
        });
      }

      return groups;
    }

    // 2. Fallback to deliveries table if recent_balls is not populated
    if (deliveries && deliveries.length > 0) {
      const sorted = [...deliveries].sort(
        (a, b) => safeTime(a.created_at) - safeTime(b.created_at)
      );

      const groups: {
        overNumber: number;
        balls: {
          id: string;
          tag: string;
          isWicket: boolean;
          isFour: boolean;
          isSix: boolean;
          isExtra: boolean;
        }[];
      }[] = [];

      let currentOverNumber = 1;
      let currentBalls: {
        id: string;
        tag: string;
        isWicket: boolean;
        isFour: boolean;
        isSix: boolean;
        isExtra: boolean;
      }[] = [];
      let legalCount = 0;

      for (const del of sorted) {
        const totalRuns = (del.batter_runs || 0) + (del.extra_runs || 0);
        let tag = totalRuns.toString();
        if (del.is_wicket) tag = 'W';
        else if (del.extra_type === 'wide') tag = `${del.extra_runs || 1}wd`;
        else if (del.extra_type === 'no_ball') tag = `${del.extra_runs || 1}nb`;
        else if (del.extra_type === 'bye') tag = `${del.extra_runs || 1}b`;
        else if (del.extra_type === 'leg_bye') tag = `${del.extra_runs || 1}lb`;

        const isLegal = del.extra_type !== 'wide' && del.extra_type !== 'no_ball';

        currentBalls.push({
          id: del.id,
          tag,
          isWicket: Boolean(del.is_wicket),
          isFour: del.batter_runs === 4,
          isSix: del.batter_runs === 6,
          isExtra: Boolean(del.extra_type),
        });

        if (isLegal) {
          legalCount++;
        }

        if (legalCount === ballsPerOver) {
          groups.push({
            overNumber: currentOverNumber,
            balls: currentBalls,
          });
          currentOverNumber++;
          currentBalls = [];
          legalCount = 0;
        }
      }

      if (currentBalls.length > 0) {
        groups.push({
          overNumber: currentOverNumber,
          balls: currentBalls,
        });
      }

      return groups;
    }

    return [];
  }, [deliveries, scorecard?.recent_balls, ballsPerOver]);

  const currentTimelineDeliveries = React.useMemo(() => {
    const chronological = [...deliveries].sort(
      (a, b) => safeTime(a.created_at) - safeTime(b.created_at)
    );
    if (scorecard?.current_innings === 2 && firstInnings?.created_at) {
      const firstInningsEnd = safeTime(firstInnings.created_at);
      return chronological.filter(
        (delivery) => safeTime(delivery.created_at) > firstInningsEnd
      );
    }
    return chronological;
  }, [deliveries, firstInnings?.created_at, scorecard?.current_innings]);

  const bowlingFiguresByOver = React.useMemo(() => {
    const figures = new Map<
      number,
      { bowlerId: string | null; runs: number; wickets: number }
    >();
    for (const delivery of currentTimelineDeliveries) {
      const current = figures.get(delivery.over_number) || {
        bowlerId: null,
        runs: 0,
        wickets: 0,
      };
      figures.set(delivery.over_number, {
        bowlerId: delivery.bowler_id || current.bowlerId,
        runs: current.runs + getBowlerRunsConceded(delivery),
        wickets: current.wickets + (isBowlerCreditedWicket(delivery) ? 1 : 0),
      });
    }
    return figures;
  }, [currentTimelineDeliveries]);

  const battingScorecards = React.useMemo(() => {
    const currentInningsNumber = scorecard?.current_innings || match?.current_innings || 1;
    const tossWinnerTeamId = match?.toss_won_by;
    const tossBattingTeamId =
      match?.elected_to === 'bat'
        ? tossWinnerTeamId
        : tossWinnerTeamId === teamA?.id
        ? teamB?.id
        : tossWinnerTeamId === teamB?.id
        ? teamA?.id
        : undefined;
    const firstTeamId =
      firstInnings?.batting_team_id ||
      (currentInningsNumber === 1 ? scorecard?.batting_team_id : scorecard?.bowling_team_id) ||
      tossBattingTeamId ||
      null;
    const secondTeamId =
      firstInnings?.bowling_team_id ||
      (currentInningsNumber === 1 ? scorecard?.bowling_team_id : scorecard?.batting_team_id) ||
      (firstTeamId === teamA?.id ? teamB?.id : firstTeamId === teamB?.id ? teamA?.id : null) ||
      null;
    const playerTeams = new Map(players.map((player) => [player.id, player.team_id]));
    const chronological = [...deliveries].sort(
      (a, b) => safeTime(a.created_at) - safeTime(b.created_at)
    );
    const firstInningsDeliveries = chronological.filter(
      (delivery) => playerTeams.get(delivery.batter_id) === firstTeamId
    );
    const secondInningsDeliveries = chronological.filter(
      (delivery) => playerTeams.get(delivery.batter_id) === secondTeamId
    );
    const firstTotals = firstInnings
      ? {
          runs: firstInnings.total_runs,
          wickets: firstInnings.total_wickets,
          overs: firstInnings.total_overs_bowled,
        }
      : currentInningsNumber === 1 && scorecard
      ? { runs: scorecard.runs, wickets: scorecard.wickets, overs: scorecard.overs }
      : {};
    const secondTotals =
      currentInningsNumber === 2 && scorecard
        ? { runs: scorecard.runs, wickets: scorecard.wickets, overs: scorecard.overs }
        : {};

    return [
      buildBattingScorecard(
        1,
        firstTeamId,
        firstInningsDeliveries,
        players,
        ballsPerOver,
        firstTotals,
        currentInningsNumber === 1
          ? [scorecard?.striker_id, scorecard?.non_striker_id]
          : []
      ),
      buildBattingScorecard(
        2,
        secondTeamId,
        secondInningsDeliveries,
        players,
        ballsPerOver,
        secondTotals,
        currentInningsNumber === 2
          ? [scorecard?.striker_id, scorecard?.non_striker_id]
          : []
      ),
    ];
  }, [ballsPerOver, deliveries, firstInnings, match, players, scorecard, teamA?.id, teamB?.id]);

  const currentInningsNumber = scorecard?.current_innings || match?.current_innings || 1;
  const activeBattingScorecard =
    battingScorecards.find(
      (inningsCard) => inningsCard.inningsNumber === (selectedScorecardInnings ?? currentInningsNumber)
    ) || battingScorecards[0];
  const activeBattingTeam = [teamA, teamB].find(
    (team) => team?.id === activeBattingScorecard?.teamId
  );
  const activeBowlingTeam = activeBattingTeam?.id === teamA?.id ? teamB : teamA;

  if (loading) {
    return (
      <div className="cricket-loader-overlay" role="status" aria-label="Loading live match">
        <CricketLoader />
      </div>
    );
  }

  if (!match) {
    return (
      <div className="max-w-md mx-auto text-center py-20 space-y-4 bg-white border border-blue-100 rounded-3xl p-8 shadow-sm">
        <div className="w-14 h-14 rounded-full bg-blue-50 text-blue-600 mx-auto flex items-center justify-center font-black text-xl">
          ?
        </div>
        <h2 className="text-xl font-extrabold text-blue-950">Match Not Found</h2>
        <p className="text-sm text-slate-500">
          This match fixture does not exist or has been removed.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold shadow-sm transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Live Games
        </Link>
      </div>
    );
  }

  const battingTeam = scorecard?.batting_team_id === teamA?.id ? teamA : teamB;
  const bowlingTeam = scorecard?.batting_team_id === teamA?.id ? teamB : teamA;
  const striker = players.find((player) => player.id === scorecard?.striker_id);
  const nonStriker = players.find((player) => player.id === scorecard?.non_striker_id);
  const currentBowler = players.find((player) => player.id === scorecard?.bowler_id);

  const totalOversLimit = match?.total_overs || 20;
  const maxBalls = totalOversLimit * ballsPerOver;
  const totalOvers = scorecard?.overs || 0;
  const totalBalls = Math.floor(totalOvers) * ballsPerOver + Math.round((totalOvers % 1) * 10);
  const runRate = totalBalls > 0 ? (((scorecard?.runs || 0) / totalBalls) * ballsPerOver).toFixed(2) : '0.00';

  const isPaused = match?.status === 'paused';
  const isSuspended = match?.status === 'suspended' || match?.status === 'abandoned';
  const isCompleted = match?.status === 'completed';
  const isUpcoming = match?.status === 'upcoming';

  const dlsState = getMatchDlsState(match);
  const maxWicketsLimit = getMatchMaxWickets(match);
  const liveDlsPar =
    dlsState?.enabled && scorecard?.current_innings === 2 && firstInnings
      ? calculateDlsParScore({
          team1Runs: firstInnings.total_runs,
          currentOvers: scorecard.overs,
          currentWickets: scorecard.wickets,
          currentTotalOvers: totalOversLimit,
          originalOvers: dlsState.originalOvers || totalOversLimit,
          ballsPerOver,
          maxWickets: maxWicketsLimit,
          inn1Resources: dlsState.inn1Resources,
          inn2Resources: dlsState.inn2Resources,
        })
      : null;

  const runsNeeded =
    scorecard?.current_innings === 2 && scorecard.target_runs
      ? Math.max(0, scorecard.target_runs - scorecard.runs)
      : null;
  const ballsRemaining = Math.max(0, maxBalls - totalBalls);
  const reqRunRate =
    runsNeeded !== null && ballsRemaining > 0
      ? ((runsNeeded / ballsRemaining) * ballsPerOver).toFixed(2)
      : '0.00';

  const getTeamInningsScore = (team: Team | null) => {
    if (!team) return null;
    if (scorecard?.batting_team_id === team.id && scorecard) {
      return {
        runs: scorecard.runs,
        wickets: scorecard.wickets,
        overs: scorecard.overs,
        isCurrent: true,
      };
    }
    if (firstInnings?.batting_team_id === team.id) {
      return {
        runs: firstInnings.total_runs,
        wickets: firstInnings.total_wickets,
        overs: Number(firstInnings.total_overs_bowled || 0),
        isCurrent: false,
      };
    }
    return null;
  };
  const teamAScore = getTeamInningsScore(teamA);
  const teamBScore = getTeamInningsScore(teamB);
  const teamAIsBatting = battingTeam?.id === teamA?.id;
  const teamBIsBatting = battingTeam?.id === teamB?.id;
  const winnerTeam =
    match?.winner_team_id === teamA?.id
      ? teamA
      : match?.winner_team_id === teamB?.id
      ? teamB
      : null;
  const fireworkBursts = [
    { left: '18%', top: '24%', delay: 0.05 },
    { left: '50%', top: '17%', delay: 0.65 },
    { left: '82%', top: '25%', delay: 1.25 },
    { left: '34%', top: '30%', delay: 1.85 },
    { left: '68%', top: '20%', delay: 2.45 },
    { left: '48%', top: '29%', delay: 3.05 },
  ];
  const fireworkColors = [
    'bg-cyan-300 text-cyan-300',
    'bg-rose-400 text-rose-400',
    'bg-amber-300 text-amber-300',
    'bg-violet-400 text-violet-400',
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {showWinCelebration && (
        <div className="pointer-events-none fixed inset-0 z-[100] overflow-hidden" aria-hidden="true">
          {Array.from({ length: 54 }, (_, index) => {
            const left = (index * 37 + 11) % 100;
            const delay = (index % 9) * 0.14;
            const duration = 2.8 + (index % 4) * 0.3;
            const color = index % 3 === 0 ? 'bg-blue-500' : index % 3 === 1 ? 'bg-red-500' : 'bg-yellow-400';
            const shape =
              index % 5 === 0
                ? 'h-4 w-4 rounded-full'
                : index % 3 === 0
                ? 'h-7 w-4 rounded-[70%_0_70%_0]'
                : 'h-6 w-3 rounded-[70%_0_70%_0]';

            return (
              <span
                key={index}
                className={`animate-win-confetti absolute ${shape} ${color} shadow-lg shadow-green-400/70`}
                style={{
                  left: `${left}%`,
                  top: '-5vh',
                  animationDelay: `${delay}s`,
                  animationDuration: `${duration}s`,
                }}
              />
            );
          })}
          {fireworkBursts.map((burst, burstIndex) => (
            <div
              key={`firework-${burstIndex}`}
              className="firework-burst absolute"
              style={{ left: burst.left, top: burst.top }}
            >
              <span
                className="firework-rocket"
                style={{ animationDelay: `${burst.delay}s` }}
              />
              <span
                className="firework-flash"
                style={{ animationDelay: `${burst.delay + 0.85}s` }}
              />
              {Array.from({ length: 24 }, (_, sparkIndex) => (
                <span
                  key={sparkIndex}
                  className={`firework-particle firework-angle-${sparkIndex} ${fireworkColors[(sparkIndex + burstIndex) % fireworkColors.length]}`}
                  style={{ animationDelay: `${burst.delay + 0.85}s` }}
                />
              ))}
            </div>
          ))}
          {winnerTeam && (
            <div className="animate-winner-rise absolute top-1/2 z-10 w-max max-w-[90vw] rounded-3xl border-2 border-blue-200 bg-white/95 px-7 py-5 text-center text-blue-800 shadow-2xl shadow-blue-900/30 sm:px-10 sm:py-7">
              <span className="inline-flex items-center gap-2 text-sm font-black uppercase tracking-[0.3em] text-blue-600 sm:text-base">
                <Trophy className="h-5 w-5 text-yellow-500" />
                Winner
                <Trophy className="h-5 w-5 text-yellow-500" />
              </span>
              <p className="mt-2 break-words text-2xl font-black text-blue-800 drop-shadow sm:text-4xl">
                {winnerTeam.name}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Top Header */}
      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Matches
        </Link>

        {isCompleted ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-white bg-blue-900 px-3 py-1 rounded-full">
            <Trophy className="w-3.5 h-3.5" />
            Completed
          </span>
        ) : isSuspended ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-white bg-slate-700 px-3 py-1 rounded-full">
            <Ban className="w-3.5 h-3.5" />
            Suspended
          </span>
        ) : isPaused ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-blue-800 bg-blue-100 border border-blue-300 px-3 py-1 rounded-full">
            <CloudRain className="w-3.5 h-3.5" />
            Paused
          </span>
        ) : isUpcoming ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1 rounded-full">
            <Calendar className="w-3.5 h-3.5" />
            Upcoming
          </span>
        ) : (
          <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-white bg-red-600 px-3 py-1 rounded-full shadow-sm">
            <span className="w-2 h-2 rounded-full bg-white animate-ping" />
            LIVE
          </span>
        )}
      </div>

      {/* Match Result Banner */}
      {isCompleted && (
        <div className="bg-white border-2 border-blue-600 rounded-2xl p-5 shadow-md flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center flex-shrink-0">
            <Trophy className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
              Match Result
            </span>
            <h3 className="text-lg sm:text-xl font-black text-blue-950">
              {match?.win_margin || 'Match Completed'}
            </h3>
          </div>
        </div>
      )}

      {/* Rain Delay / Paused Banner with Live DLS Par */}
      {isPaused && (
        <div className="bg-white border-2 border-blue-400 rounded-2xl p-4 shadow-sm space-y-3">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center flex-shrink-0">
              <CloudRain className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-extrabold text-blue-950 text-sm sm:text-base">
                  Play Paused — {cleanStatusNote || 'Rain Delay'}
                </h4>
                {dlsState?.enabled && (
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-600 text-white">
                    DLS Active
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600">
                Live scoring will resume automatically as soon as play restarts.
              </p>
            </div>
          </div>

          {dlsState?.enabled && liveDlsPar && scorecard && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-blue-950">DLS Par Score:</span>
                <span className="text-sm font-black text-blue-700 font-mono">{liveDlsPar.parScore}</span>
              </div>
              <span
                className={`font-extrabold px-2.5 py-0.5 rounded-full ${
                  scorecard.runs > liveDlsPar.parScore
                    ? 'bg-emerald-100 text-emerald-800'
                    : scorecard.runs < liveDlsPar.parScore
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-slate-200 text-slate-800'
                }`}
              >
                {scorecard.runs > liveDlsPar.parScore
                  ? `${battingTeam?.name || 'Batting Team'} ahead by ${
                      scorecard.runs - liveDlsPar.parScore
                    } run(s) (DLS)`
                  : scorecard.runs < liveDlsPar.parScore
                  ? `${bowlingTeam?.name || 'Bowling Team'} ahead by ${
                      liveDlsPar.parScore - scorecard.runs
                    } run(s) (DLS)`
                  : 'Scores Level (DLS)'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Suspended Banner */}
      {isSuspended && (
        <div className="bg-white border-2 border-slate-300 rounded-2xl p-4 shadow-sm flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center flex-shrink-0">
            <Ban className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-extrabold text-blue-950 text-sm sm:text-base">
              Match Suspended
            </h4>
            <p className="text-xs text-slate-600">
              {cleanStatusNote || match?.win_margin || 'Match suspended due to weather/conditions.'}
            </p>
          </div>
        </div>
      )}

      {/* Upcoming Fixture Card or Live Scoreboard */}
      {isUpcoming ? (
        <div className="bg-white border border-blue-200 rounded-2xl p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-blue-100">
            <span className="text-xs font-extrabold text-blue-950">
              Match #{match?.match_number ?? 1} • {totalOversLimit} Overs ({ballsPerOver}b/ov)
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
              <Calendar className="w-3.5 h-3.5 text-blue-600" />
              Upcoming
            </span>
          </div>

          {/* Teams Side-by-Side: Left Team A, Center VS, Right Team B */}
          <div className="flex items-center justify-between gap-2 sm:gap-4 py-2">
            {/* Team A (Left) */}
            <div className="flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
              <TeamLogo
                name={teamA?.name || 'Team A'}
                shortName={teamA?.short_name || 'A'}
                logoUrl={teamA?.logo_url}
                size={48}
              />
              <div className="min-w-0">
                <h3 className="font-black text-blue-950 text-sm sm:text-base truncate">
                  {teamA?.name}
                </h3>
                <span className="text-xs text-blue-600 font-mono font-semibold flex items-center gap-1">
                  <span>{teamA?.short_name}</span>
                  {teamA?.academic_year && (
                    <span className="text-[11px] text-slate-500 font-sans font-normal">
                      ({teamA.academic_year})
                    </span>
                  )}
                </span>
              </div>
            </div>

            {/* Center VS & Upcoming Badge */}
            <div className="flex flex-col items-center px-2 sm:px-4 flex-shrink-0">
              <span className="text-xs sm:text-sm font-black text-blue-900 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg">
                VS
              </span>
              <span className="text-[10px] font-bold text-slate-400 mt-1 uppercase tracking-wider">
                Upcoming
              </span>
            </div>

            {/* Team B (Right) */}
            <div className="flex items-center justify-end gap-2.5 sm:gap-3 flex-1 min-w-0 text-right">
              <div className="min-w-0">
                <h3 className="font-black text-blue-950 text-sm sm:text-base truncate">
                  {teamB?.name}
                </h3>
                <span className="text-xs text-blue-600 font-mono font-semibold flex items-center justify-end gap-1">
                  <span>{teamB?.short_name}</span>
                  {teamB?.academic_year && (
                    <span className="text-[11px] text-slate-500 font-sans font-normal">
                      ({teamB.academic_year})
                    </span>
                  )}
                </span>
              </div>
              <TeamLogo
                name={teamB?.name || 'Team B'}
                shortName={teamB?.short_name || 'B'}
                logoUrl={teamB?.logo_url}
                size={48}
              />
            </div>
          </div>

          {/* Compact Info Footer */}
          <div className="bg-blue-50/60 rounded-xl p-3 text-center text-xs text-slate-600 space-y-1 border border-blue-100">
            {formatLiveDate(match?.match_date) && (
              <p className="font-semibold text-blue-950">
                📅 Scheduled: {formatLiveDate(match?.match_date)}
              </p>
            )}
            <p className="text-blue-700 font-medium text-[11px] sm:text-xs">
              Live scoring and commentary will begin once play starts.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Modern Google-style Scoreboard Hero Card */}
          <div className="bg-white border border-blue-100 rounded-3xl shadow-sm overflow-visible">
            {/* Top Blue Header Strip */}
            <div className="bg-gradient-to-r from-blue-800 via-blue-700 to-indigo-700 rounded-t-3xl px-5 py-3.5 text-white flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap text-xs font-bold">
                <span className="bg-white/15 backdrop-blur-sm px-2.5 py-0.5 rounded-full">
                  Match #{match?.match_number ?? 1}
                </span>
                <span className="text-blue-100">
                  {totalOversLimit} Overs ({ballsPerOver}b/ov)
                </span>
                {match?.venue && (
                  <span className="hidden sm:inline-flex items-center gap-1 text-blue-100">
                    <span>•</span>
                    <MapPin className="w-3 h-3" />
                    <span>{match.venue}</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {dlsState?.enabled && (
                  <span className="text-[10px] font-extrabold uppercase tracking-wider bg-emerald-400 text-blue-950 px-2 py-0.5 rounded-full">
                    DLS
                  </span>
                )}
                <span className="text-[11px] font-extrabold uppercase tracking-wider bg-white text-blue-800 px-2.5 py-0.5 rounded-full shadow-xs">
                  Innings {scorecard?.current_innings || match?.current_innings || 1}
                </span>
              </div>
            </div>

            <div
              className={`grid items-center gap-2 px-3 py-4 sm:gap-4 sm:px-5 sm:py-5 ${
                teamAIsBatting
                  ? 'grid-cols-[minmax(0,1.25fr)_auto_minmax(0,0.75fr)]'
                  : 'grid-cols-[minmax(0,0.75fr)_auto_minmax(0,1.25fr)]'
              }`}
            >
              <div
                className={`min-w-0 rounded-2xl border transition-all duration-500 ${
                  teamAIsBatting
                    ? 'border-blue-200 bg-blue-50/80 p-4 shadow-sm sm:p-6'
                    : 'border-slate-100 bg-slate-50/70 p-2.5 sm:p-3.5'
                }`}
              >
                <div className="flex min-w-0 flex-col items-start gap-1.5">
                  <TeamLogo
                    name={teamA?.name || 'Team A'}
                    shortName={teamA?.short_name || 'A'}
                    logoUrl={teamA?.logo_url}
                    size={teamAIsBatting ? 48 : 32}
                  />
                  <div className="w-full min-w-0">
                    <h2
                      className={`break-words text-left font-black leading-tight text-blue-950 ${
                        teamAIsBatting ? 'text-base sm:text-xl' : 'text-xs sm:text-sm'
                      }`}
                    >
                      {teamA?.name || 'Team A'}
                    </h2>
                    <span className="text-[10px] font-semibold text-slate-500">
                      {teamA?.short_name}
                    </span>
                  </div>
                </div>
                {teamAIsBatting && !isCompleted && (
                  <span className="mt-2 inline-flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-wider text-emerald-700">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                    Batting
                  </span>
                )}
                {teamAScore ? (
                  <div className={`relative mt-2 ${teamAIsBatting ? 'sm:mt-3' : ''}`}>
                    {teamAScore.isCurrent && <ScoreBurstBadge burst={scoreBurst} size="lg" />}
                    <div
                      className={`font-black leading-none tracking-tight text-blue-950 ${
                        teamAIsBatting ? 'text-4xl sm:text-6xl' : 'text-lg sm:text-2xl'
                      }`}
                    >
                      {teamAScore.runs}
                      <span className="text-blue-500">/{teamAScore.wickets}</span>
                    </div>
                    <div className="mt-1 font-mono text-[10px] font-semibold text-slate-500 sm:text-xs">
                      {teamAScore.overs.toFixed(1)} ov
                      {!teamAScore.isCurrent && ' · 1st innings'}
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 text-xs font-semibold text-slate-400">Yet to bat</div>
                )}
              </div>

              <div className="flex items-center justify-center">
                <span className="rounded-full border border-slate-200 bg-white px-2 py-1 text-[10px] font-black tracking-wider text-slate-400 shadow-sm sm:px-3 sm:text-xs">
                  VS
                </span>
              </div>

              <div
                className={`min-w-0 rounded-2xl border text-right transition-all duration-500 ${
                  teamBIsBatting
                    ? 'border-blue-200 bg-blue-50/80 p-4 shadow-sm sm:p-6'
                    : 'border-slate-100 bg-slate-50/70 p-2.5 sm:p-3.5'
                }`}
              >
                <div className="flex min-w-0 flex-col items-end gap-1.5">
                  <TeamLogo
                    name={teamB?.name || 'Team B'}
                    shortName={teamB?.short_name || 'B'}
                    logoUrl={teamB?.logo_url}
                    size={teamBIsBatting ? 48 : 32}
                  />
                  <div className="w-full min-w-0">
                    <h2
                      className={`break-words text-right font-black leading-tight text-blue-950 ${
                        teamBIsBatting ? 'text-base sm:text-xl' : 'text-xs sm:text-sm'
                      }`}
                    >
                      {teamB?.name || 'Team B'}
                    </h2>
                    <span className="text-[10px] font-semibold text-slate-500">
                      {teamB?.short_name}
                    </span>
                  </div>
                </div>
                {teamBIsBatting && !isCompleted && (
                  <span className="mt-2 inline-flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-wider text-emerald-700">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                    Batting
                  </span>
                )}
                {teamBScore ? (
                  <div className={`relative mt-2 ${teamBIsBatting ? 'sm:mt-3' : ''}`}>
                    {teamBScore.isCurrent && <ScoreBurstBadge burst={scoreBurst} size="lg" />}
                    <div
                      className={`font-black leading-none tracking-tight text-blue-950 ${
                        teamBIsBatting ? 'text-4xl sm:text-6xl' : 'text-lg sm:text-2xl'
                      }`}
                    >
                      {teamBScore.runs}
                      <span className="text-blue-500">/{teamBScore.wickets}</span>
                    </div>
                    <div className="mt-1 font-mono text-[10px] font-semibold text-slate-500 sm:text-xs">
                      {teamBScore.overs.toFixed(1)} ov
                      {!teamBScore.isCurrent && ' · 1st innings'}
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 text-xs font-semibold text-slate-400">Yet to bat</div>
                )}
              </div>
            </div>

            {/* On-field Batsmen and Current Bowler */}
            {scorecard && (
              <div className="grid grid-cols-1 sm:grid-cols-2 border-t border-slate-100">
                <div className="px-5 sm:px-6 py-3 border-b sm:border-b-0 sm:border-r border-slate-100">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="min-w-0">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">On Strike</div>
                      <div className="mt-1 flex items-baseline justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          {striker && (
                            <PlayerAvatar
                              name={striker.name}
                              photoUrl={striker.photo_url}
                              size={28}
                            />
                          )}
                          <span className="truncate text-sm font-bold text-slate-800">
                            {striker?.name || 'Batsman'}
                          </span>
                        </div>
                        <span className="inline-flex items-baseline gap-1.5 text-sm font-black font-mono text-blue-950 whitespace-nowrap">
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="h-3.5 w-3.5 self-center text-blue-600"
                          >
                            <path d="M14.6 3.2a3.2 3.2 0 0 1 4.5 4.5L9.6 20.1a2 2 0 0 1-1.4.6H4.2a2 2 0 0 1-2-2v-4a2 2 0 0 1 .6-1.4L14.6 3.2Z" />
                            <path d="m12.8 5 6.2 6.2" />
                          </svg>
                          {scorecard.striker_runs} <span className="text-xs font-semibold text-slate-400">({scorecard.striker_balls})</span>
                        </span>
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Non-Striker</div>
                      <div className="mt-1 flex items-baseline justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          {nonStriker && (
                            <PlayerAvatar
                              name={nonStriker.name}
                              photoUrl={nonStriker.photo_url}
                              size={28}
                            />
                          )}
                          <span className="truncate text-sm font-bold text-slate-800">
                            {nonStriker?.name || 'Batsman'}
                          </span>
                        </div>
                        <span className="text-sm font-black font-mono text-blue-950 whitespace-nowrap">
                          {scorecard.non_striker_runs} <span className="text-xs font-semibold text-slate-400">({scorecard.non_striker_balls})</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="px-5 sm:px-6 py-3">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Bowler</div>
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      {currentBowler && (
                        <PlayerAvatar
                          name={currentBowler.name}
                          photoUrl={currentBowler.photo_url}
                          size={28}
                        />
                      )}
                      <span className="truncate text-sm font-bold text-slate-800">
                        {currentBowler?.name || 'Bowler'}
                      </span>
                    </div>
                    <span className="text-sm font-black font-mono text-blue-950 whitespace-nowrap">
                      {scorecard.bowler_wickets}/{scorecard.bowler_runs}
                      <span className="ml-1 text-xs font-semibold text-slate-400">({scorecard.bowler_overs.toFixed(1)} ov)</span>
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Bottom Match Insights Strip (CRR, Chase Target, Toss) */}
            <div className="bg-slate-50/90 border-t border-slate-100 rounded-b-3xl px-5 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 bg-white border border-blue-100 px-2.5 py-1 rounded-lg font-bold text-blue-950 shadow-2xs">
                  CRR: <span className="font-mono text-blue-700">{runRate}</span>
                </span>

                {scorecard?.current_innings === 2 && scorecard.target_runs && (
                  <>
                    <span className="inline-flex items-center gap-1 bg-white border border-slate-200 px-2.5 py-1 rounded-lg font-bold text-slate-700">
                      Target: <span className="font-mono text-blue-950">{scorecard.target_runs}</span>
                    </span>
                    {!isCompleted && runsNeeded !== null && (
                      <span className="inline-flex items-center gap-1.5 bg-blue-600 text-white px-3 py-1 rounded-lg font-extrabold shadow-xs">
                        Need {runsNeeded} run{runsNeeded === 1 ? '' : 's'} in {ballsRemaining} ball
                        {ballsRemaining === 1 ? '' : 's'} • RRR {reqRunRate}
                      </span>
                    )}
                    {!isCompleted && dlsState?.enabled && liveDlsPar && scorecard && (
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-extrabold border ${
                          scorecard.runs > liveDlsPar.parScore
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : scorecard.runs < liveDlsPar.parScore
                            ? 'bg-amber-50 text-amber-900 border-amber-200'
                            : 'bg-slate-100 text-slate-800 border-slate-200'
                        }`}
                      >
                        DLS Par: {liveDlsPar.parScore} (
                        {scorecard.runs > liveDlsPar.parScore
                          ? `+${scorecard.runs - liveDlsPar.parScore} ahead`
                          : scorecard.runs < liveDlsPar.parScore
                          ? `${scorecard.runs - liveDlsPar.parScore} behind`
                          : 'Level'}
                        )
                      </span>
                    )}
                  </>
                )}

                {scorecard?.current_innings === 1 && scorecard.target_runs && (
                  <span className="inline-flex items-center gap-1.5 bg-indigo-600 text-white px-3 py-1 rounded-lg font-bold shadow-xs">
                    Innings Break • Target: {scorecard.target_runs} Runs
                  </span>
                )}
              </div>

              {match?.toss_won_by && match?.elected_to && (
                <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                  <span>🪙</span>
                  <span>
                    {match.toss_won_by === teamA?.id ? teamA?.name : teamB?.name} won toss &amp; elected to{' '}
                    {match.elected_to}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Clean White Over-by-Over Timeline Card */}
          <div className="bg-white border border-blue-100 rounded-3xl p-4 sm:p-5 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-extrabold text-blue-950 uppercase tracking-wider">
                  Over-by-Over Timeline
                </h3>
                <span className="text-[11px] text-slate-400 font-medium">(swipe &rarr;)</span>
              </div>
              <span className="text-xs font-semibold text-slate-500 bg-slate-50 border border-slate-200 px-2.5 py-0.5 rounded-full">
                <strong className="text-blue-950 font-mono">{scorecard?.overs.toFixed(1) ?? '0.0'}</strong> ovs ({recentBallsList.length} balls)
              </span>
            </div>

            {overGroups.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-400 bg-slate-50/60 rounded-2xl border border-dashed border-slate-200">
                No deliveries bowled yet in this innings
              </div>
            ) : (
              <div ref={timelineScrollRef} className="w-full overflow-x-auto pb-1 pt-1 scroll-smooth">
                <div className="flex items-center gap-2.5 min-w-max">
                  {overGroups.map((group, gIdx) => {
                    const isActiveOver = gIdx === overGroups.length - 1 && !isCompleted;
                    const overTotal = group.balls.reduce((sum, b) => {
                      const num = parseInt(b.tag, 10);
                      return sum + (isNaN(num) ? 0 : num);
                    }, 0);
                    const bowlingFigures = bowlingFiguresByOver.get(group.overNumber - 1);
                    const overBowler = players.find(
                      (player) => player.id === bowlingFigures?.bowlerId
                    );

                    return (
                      <React.Fragment key={group.overNumber}>
                        <div
                          className={`flex flex-col gap-1.5 flex-shrink-0 px-2.5 py-2 rounded-xl border transition ${
                            isActiveOver
                              ? 'bg-blue-50/80 border-blue-300 ring-1 ring-blue-200'
                              : 'bg-slate-50/70 border-slate-200/80'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-900 flex items-center gap-1">
                              <span>Ov {group.overNumber}</span>
                              {isActiveOver && (
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              )}
                            </span>
                            <span className="text-[10px] font-mono font-bold text-slate-500">
                              {overTotal}r
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            {group.balls.map((b) => (
                              <span
                                key={b.id}
                                className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold font-mono flex-shrink-0 ${
                                  b.isWicket
                                    ? 'bg-red-600 text-white shadow-sm shadow-red-500/30'
                                    : b.isSix
                                    ? 'bg-violet-600 text-white shadow-sm shadow-violet-500/30'
                                    : b.isFour
                                    ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/30'
                                    : b.isExtra
                                    ? 'bg-amber-100 text-amber-900 border border-amber-300 text-[10px]'
                                    : b.tag === '0'
                                    ? 'bg-white text-slate-400 border border-slate-200'
                                    : 'bg-sky-100 text-sky-900 border border-sky-200'
                                }`}
                              >
                                {b.tag}
                              </span>
                            ))}
                          </div>
                          {bowlingFigures?.bowlerId && (
                            <span className="text-[10px] font-semibold text-slate-600 whitespace-nowrap">
                              {overBowler?.name || 'Bowler'} · {bowlingFigures.runs} runs · {bowlingFigures.wickets} wkts
                            </span>
                          )}
                        </div>

                        {gIdx < overGroups.length - 1 && (
                          <div className="w-[1px] h-10 bg-slate-200 my-auto flex-shrink-0" />
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            )}

          </div>

          <section className="space-y-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-blue-950 sm:text-xl">Full Scorecard</h2>
                <p className="mt-0.5 text-xs text-slate-500">Choose a team to view its batting and bowling figures</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {battingScorecards.map((inningsCard) => {
              const battingTeam = [teamA, teamB].find((team) => team?.id === inningsCard.teamId);
              const isSelected =
                selectedScorecardInnings === inningsCard.inningsNumber ||
                (selectedScorecardInnings === null && currentInningsNumber === inningsCard.inningsNumber);

              return (
                <button
                  type="button"
                  key={inningsCard.inningsNumber}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedScorecardInnings(inningsCard.inningsNumber)}
                  className={`min-w-0 truncate rounded-xl border px-3 py-2.5 text-center text-xs font-extrabold transition sm:px-4 sm:py-3 sm:text-sm ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50 shadow-sm ring-2 ring-blue-100'
                      : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/50'
                  }`}
                >
                  <span className="text-blue-950">
                    {battingTeam?.name || `Team ${inningsCard.inningsNumber}`}
                  </span>
                </button>
              );
              })}
            </div>

            {activeBattingScorecard && (
              <article className="overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
                <div className="border-b border-blue-100 bg-blue-50/70 px-3 py-2">
                  <h3 className="truncate text-sm font-extrabold text-blue-950">
                    {activeBattingTeam?.name || `Team ${activeBattingScorecard.inningsNumber}`}
                  </h3>
                </div>

                {activeBattingScorecard.batters.length > 0 ? (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[440px] table-fixed text-left text-xs sm:text-sm">
                        <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="w-[44%] px-3 py-2 font-bold">Batter</th>
                            <th className="w-[10%] px-1.5 py-2 text-right font-bold">R</th>
                            <th className="w-[10%] px-1.5 py-2 text-right font-bold">B</th>
                            <th className="w-[10%] px-1.5 py-2 text-right font-bold">4s</th>
                            <th className="w-[10%] px-1.5 py-2 text-right font-bold">6s</th>
                            <th className="w-[16%] px-2 py-2 text-right font-bold">S/R</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activeBattingScorecard.batters.map((batter) => {
                            const player = players.find((item) => item.id === batter.playerId);
                            const strikeRate =
                              batter.balls > 0 ? ((batter.runs / batter.balls) * 100).toFixed(2) : '0.00';

                            return (
                              <tr key={batter.playerId}>
                                <td className="px-3 py-2.5">
                                  <div className="flex items-center gap-2">
                                    <PlayerAvatar
                                      name={player?.name || 'Unknown batter'}
                                      photoUrl={player?.photo_url}
                                      size={28}
                                    />
                                    <div className="min-w-0">
                                      <div className="truncate font-bold text-slate-800">
                                        {player?.name || 'Unknown batter'}
                                      </div>
                                      <div className="mt-0.5 truncate text-[10px] font-medium text-slate-500 sm:text-[11px]">
                                        {batter.dismissal || 'not out'}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-1.5 py-2.5 text-right font-mono font-bold text-blue-950">{batter.runs}</td>
                                <td className="px-1.5 py-2.5 text-right font-mono text-slate-600">{batter.balls}</td>
                                <td className="px-1.5 py-2.5 text-right font-mono text-slate-600">{batter.fours}</td>
                                <td className="px-1.5 py-2.5 text-right font-mono text-slate-600">{batter.sixes}</td>
                                <td className="px-2 py-2.5 text-right font-mono font-semibold text-slate-700">
                                  {strikeRate}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-xs sm:px-5">
                      <span className="text-slate-600">
                        Extras: <strong className="font-mono text-slate-800">{activeBattingScorecard.extras}</strong>
                      </span>
                      <span className="font-bold text-blue-950">
                        Total: {activeBattingScorecard.runs}/{activeBattingScorecard.wickets} ({activeBattingScorecard.overs} ov)
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="px-4 py-6 text-center text-sm text-slate-500">
                    {activeBattingScorecard.inningsNumber > currentInningsNumber
                      ? 'Yet to bat'
                      : 'No batting figures recorded yet'}
                  </div>
                )}

                <div className="border-t border-blue-100">
                  <div className="px-3 py-2.5">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-blue-950">
                      Bowling · {activeBowlingTeam?.name || 'Opposition'}
                    </h4>
                  </div>
                  {activeBattingScorecard.bowlers.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[430px] table-fixed text-left text-xs sm:text-sm">
                        <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="w-[40%] px-3 py-2 font-bold">Bowler</th>
                            <th className="w-[10%] px-1 py-2 text-right font-bold">O</th>
                            <th className="w-[10%] px-1 py-2 text-right font-bold">M</th>
                            <th className="w-[10%] px-1 py-2 text-right font-bold">R</th>
                            <th className="w-[10%] px-1 py-2 text-right font-bold">W</th>
                            <th className="w-[20%] px-2 py-2 text-right font-bold">Econ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activeBattingScorecard.bowlers.map((bowler) => {
                            const player = players.find((item) => item.id === bowler.playerId);
                            return (
                              <tr key={bowler.playerId}>
                                <td className="px-3 py-2.5">
                                  <div className="flex items-center gap-2">
                                    <PlayerAvatar
                                      name={player?.name || 'Unknown bowler'}
                                      photoUrl={player?.photo_url}
                                      size={26}
                                    />
                                    <span className="truncate font-bold text-slate-800">
                                      {player?.name || 'Unknown bowler'}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-1 py-2.5 text-right font-mono text-slate-600">{bowler.overs}</td>
                                <td className="px-1 py-2.5 text-right font-mono text-slate-600">{bowler.maidens}</td>
                                <td className="px-1 py-2.5 text-right font-mono text-slate-600">{bowler.runs}</td>
                                <td className="px-1 py-2.5 text-right font-mono font-bold text-blue-950">{bowler.wickets}</td>
                                <td className="px-2 py-2.5 text-right font-mono font-semibold text-slate-700">
                                  {bowler.economy}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="px-4 pb-4 text-sm text-slate-500">
                      {activeBattingScorecard.inningsNumber > currentInningsNumber
                        ? 'Bowling figures will appear when this innings begins.'
                        : 'No bowling figures recorded yet.'}
                    </div>
                  )}
                </div>
              </article>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
