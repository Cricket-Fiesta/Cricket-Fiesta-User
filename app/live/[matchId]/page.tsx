'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Activity, CloudRain, Ban, Trophy, Calendar, MapPin } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { Match, Team, ScorecardSummary, Delivery, Innings } from '@/types/cricket';
import { getMatchBallsPerOver, getMatchDlsState, getMatchMaxWickets, parseMatchRules } from '@/lib/matchRules';
import { calculateDlsParScore } from '@/lib/dls';
import { useScoreBurst } from '@/lib/useScoreBurst';
import ScoreBurstBadge from '@/components/ScoreBurstBadge';
import TeamLogo from '@/components/TeamLogo';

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

export default function LiveMatchView() {
  const params = useParams();
  const matchId = params.matchId as string;

  const [match, setMatch] = useState<Match | null>(null);
  const [teamA, setTeamA] = useState<Team | null>(null);
  const [teamB, setTeamB] = useState<Team | null>(null);
  const [scorecard, setScorecard] = useState<ScorecardSummary | null>(null);
  const [firstInnings, setFirstInnings] = useState<Innings | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(true);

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

        const [tA, tB, sc, inn1, del] = await Promise.all([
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
            .order('created_at', { ascending: false })
            .limit(60),
        ]);

        if (tA.data) setTeamA(tA.data);
        if (tB.data) setTeamB(tB.data);
        if (sc.data) setScorecard(sc.data);
        if (inn1.data) setFirstInnings(inn1.data);
        if (del.data) setDeliveries(del.data);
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
              setDeliveries((prev) => [payload.new as Delivery, ...prev.slice(0, 59)]);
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

  if (loading) {
    return (
      <div className="max-w-md mx-auto text-center py-24 text-slate-500 flex flex-col items-center gap-3">
        <Activity className="w-6 h-6 animate-spin text-blue-600" />
        <span>Loading live match...</span>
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

  return (
    <div className="max-w-4xl mx-auto space-y-6">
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

            {/* Both Teams Score Rows */}
            <div className="divide-y divide-slate-100 px-5 sm:px-6 py-2">
              {/* Currently Batting Team Row (Highlighted) */}
              <div className="py-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <TeamLogo
                    name={battingTeam?.name || 'Batting Team'}
                    shortName={battingTeam?.short_name || 'BAT'}
                    logoUrl={battingTeam?.logo_url}
                    size={52}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-lg sm:text-2xl font-black text-blue-950 truncate">
                        {battingTeam?.name}
                      </h2>
                      {!isCompleted && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Batting
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                      {battingTeam?.short_name && (
                        <span className="font-mono font-bold text-blue-600">
                          {battingTeam.short_name}
                        </span>
                      )}
                      {battingTeam?.academic_year && (
                        <span>• {battingTeam.academic_year}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="text-right flex-shrink-0 relative">
                  <ScoreBurstBadge burst={scoreBurst} size="lg" />
                  <div className="text-3xl sm:text-5xl font-black text-blue-950 tracking-tight leading-none">
                    {scorecard?.runs ?? 0}
                    <span className="text-blue-500">/{scorecard?.wickets ?? 0}</span>
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-slate-500 mt-1 font-mono">
                    {scorecard?.overs.toFixed(1) ?? '0.0'} / {totalOversLimit} ov
                  </div>
                </div>
              </div>

              {/* Other / Bowling Team Row */}
              <div className="py-3.5 flex items-center justify-between gap-4 opacity-90">
                <div className="flex items-center gap-3.5 min-w-0">
                  <TeamLogo
                    name={bowlingTeam?.name || 'Bowling Team'}
                    shortName={bowlingTeam?.short_name || 'BWL'}
                    logoUrl={bowlingTeam?.logo_url}
                    size={44}
                  />
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-bold text-slate-800 truncate">
                      {bowlingTeam?.name}
                    </h3>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      {bowlingTeam?.short_name && (
                        <span className="font-mono font-semibold text-slate-600">
                          {bowlingTeam.short_name}
                        </span>
                      )}
                      {bowlingTeam?.academic_year && (
                        <span>• {bowlingTeam.academic_year}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="text-right flex-shrink-0">
                  {(scorecard?.current_innings || 1) === 2 && firstInnings ? (
                    <>
                      <div className="text-xl sm:text-2xl font-extrabold text-slate-700 leading-none">
                        {firstInnings.total_runs}
                        <span className="text-slate-400">/{firstInnings.total_wickets}</span>
                      </div>
                      <div className="text-xs font-medium text-slate-400 mt-1 font-mono">
                        {Number(firstInnings.total_overs_bowled || 0).toFixed(1)} ov (1st Inn)
                      </div>
                    </>
                  ) : (scorecard?.current_innings || 1) === 2 && scorecard?.target_runs ? (
                    <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                      Target: {scorecard.target_runs}
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-slate-400 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg">
                      Yet to bat
                    </span>
                  )}
                </div>
              </div>
            </div>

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
          <div className="bg-white border border-blue-100 rounded-3xl p-5 sm:p-6 shadow-sm space-y-3.5">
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
              <div className="py-6 text-center text-xs text-slate-400 bg-slate-50/60 rounded-2xl border border-dashed border-slate-200">
                No deliveries bowled yet in this innings
              </div>
            ) : (
              <div ref={timelineScrollRef} className="w-full overflow-x-auto pb-2 pt-1 scroll-smooth">
                <div className="flex items-center gap-3 min-w-max">
                  {overGroups.map((group, gIdx) => {
                    const isActiveOver = gIdx === overGroups.length - 1 && !isCompleted;
                    const overTotal = group.balls.reduce((sum, b) => {
                      const num = parseInt(b.tag, 10);
                      return sum + (isNaN(num) ? 0 : num);
                    }, 0);

                    return (
                      <React.Fragment key={group.overNumber}>
                        <div
                          className={`flex flex-col gap-2 flex-shrink-0 px-3 py-2.5 rounded-2xl border transition ${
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

                          <div className="flex items-center gap-1.5">
                            {group.balls.map((b) => (
                              <span
                                key={b.id}
                                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold font-mono flex-shrink-0 ${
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

            {/* Compact Color Legend */}
            {overGroups.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-[11px] font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Four (4)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-violet-600" /> Six (6)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600" /> Wicket (W)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-300 border border-amber-400" /> Extra (wd/nb)
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
