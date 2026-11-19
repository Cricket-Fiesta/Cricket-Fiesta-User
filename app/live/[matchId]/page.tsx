'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Activity, CloudRain, Ban, Trophy, Calendar } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { Match, Team, ScorecardSummary, Delivery } from '@/types/cricket';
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
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      const { data: matchData } = await supabase
        .from('matches')
        .select('*')
        .eq('id', matchId)
        .single();

      if (matchData) {
        setMatch(matchData);

        const [tA, tB, sc, del] = await Promise.all([
          supabase.from('teams').select('*').eq('id', matchData.team_a_id).single(),
          supabase.from('teams').select('*').eq('id', matchData.team_b_id).single(),
          supabase.from('scorecards').select('*').eq('match_id', matchId).maybeSingle(),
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
        if (del.data) setDeliveries(del.data);
      }
      setLoading(false);
    }

    if (matchId) {
      loadData();

      // Realtime updates for match status (rain delay / suspend / winner), scorecards, and deliveries
      const channel = supabase
        .channel(`match-${matchId}`)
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

      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [matchId]);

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
  const maxBalls = totalOversLimit * 6;
  const totalOvers = scorecard?.overs || 0;
  const totalBalls = Math.floor(totalOvers) * 6 + Math.round((totalOvers % 1) * 10);
  const runRate = totalBalls > 0 ? (((scorecard?.runs || 0) / totalBalls) * 6).toFixed(2) : '0.00';
  const recentBallsList = scorecard?.recent_balls
    ? scorecard.recent_balls.split(',').filter(Boolean)
    : [];

  // Group deliveries into chronological overs
  const overGroups = React.useMemo(() => {
    if (!deliveries || deliveries.length === 0) {
      if (!recentBallsList || recentBallsList.length === 0) return [];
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
      for (let i = 0; i < recentBallsList.length; i += 6) {
        const chunk = recentBallsList.slice(i, i + 6);
        const overIndex = Math.floor(i / 6) + 1;
        groups.push({
          overNumber: overIndex,
          balls: chunk.map((tag, idx) => ({
            id: `rb-${i + idx}`,
            tag,
            isWicket: tag === 'W',
            isFour: tag.includes('4'),
            isSix: tag.includes('6'),
            isExtra: tag.includes('wd') || tag.includes('nb') || tag.includes('b') || tag.includes('lb'),
          })),
        });
      }
      return groups;
    }

    const sorted = [...deliveries].sort(
      (a, b) => safeTime(a.created_at) - safeTime(b.created_at)
    );

    const map = new Map<
      number,
      {
        overNumber: number;
        balls: {
          id: string;
          tag: string;
          isWicket: boolean;
          isFour: boolean;
          isSix: boolean;
          isExtra: boolean;
        }[];
      }
    >();

    for (const del of sorted) {
      const overNum = (del.over_number ?? 0) + 1;
      if (!map.has(overNum)) {
        map.set(overNum, { overNumber: overNum, balls: [] });
      }

      const totalRuns = (del.batter_runs || 0) + (del.extra_runs || 0);
      let tag = totalRuns.toString();
      if (del.is_wicket) tag = 'W';
      else if (del.extra_type === 'wide') tag = `${del.extra_runs || 1}wd`;
      else if (del.extra_type === 'no_ball') tag = `${del.extra_runs || 1}nb`;
      else if (del.extra_type === 'bye') tag = `${del.extra_runs || 1}b`;
      else if (del.extra_type === 'leg_bye') tag = `${del.extra_runs || 1}lb`;

      map.get(overNum)!.balls.push({
        id: del.id,
        tag,
        isWicket: Boolean(del.is_wicket),
        isFour: del.batter_runs === 4,
        isSix: del.batter_runs === 6,
        isExtra: Boolean(del.extra_type),
      });
    }

    return Array.from(map.values());
  }, [deliveries, recentBallsList]);

  const isPaused = match?.status === 'paused';
  const isSuspended = match?.status === 'suspended' || match?.status === 'abandoned';
  const isCompleted = match?.status === 'completed';
  const isUpcoming = match?.status === 'upcoming';

  const runsNeeded =
    scorecard?.current_innings === 2 && scorecard.target_runs
      ? Math.max(0, scorecard.target_runs - scorecard.runs)
      : null;
  const ballsRemaining = Math.max(0, maxBalls - totalBalls);
  const reqRunRate =
    runsNeeded !== null && ballsRemaining > 0
      ? ((runsNeeded / ballsRemaining) * 6).toFixed(2)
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

      {/* Rain Delay / Paused Banner */}
      {isPaused && (
        <div className="bg-white border-2 border-blue-400 rounded-2xl p-4 shadow-sm flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center flex-shrink-0">
            <CloudRain className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-extrabold text-blue-950 text-sm sm:text-base">
              Play Paused — {match?.status_note || 'Rain Delay'}
            </h4>
            <p className="text-xs text-slate-600">
              Live scoring will resume automatically as soon as play restarts.
            </p>
          </div>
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
              {match?.status_note || match?.win_margin || 'Match suspended due to weather/conditions.'}
            </p>
          </div>
        </div>
      )}

      {/* Upcoming Fixture Card or Live Scoreboard */}
      {isUpcoming ? (
        <div className="bg-white border border-blue-200 rounded-2xl p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-blue-100">
            <span className="text-xs font-extrabold text-blue-950">
              Match #{match?.match_number ?? 1} • {totalOversLimit} Overs Match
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
                <span className="text-xs text-blue-600 font-mono font-semibold">
                  {teamA?.short_name}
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
                <span className="text-xs text-blue-600 font-mono font-semibold">
                  {teamB?.short_name}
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
        <>
          {/* Main Scoreboard HUD */}
          <div className="bg-gradient-to-br from-blue-800 via-blue-700 to-blue-600 rounded-3xl p-6 sm:p-8 shadow-lg space-y-6 text-white">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-6 pb-6 border-b border-blue-500/40">
          <div className="flex items-center gap-4">
            <TeamLogo
              name={battingTeam?.name || 'Batting Team'}
              shortName={battingTeam?.short_name || 'BAT'}
              logoUrl={battingTeam?.logo_url}
              size={64}
              className="border-white"
            />
            <div>
              <span className="text-xs uppercase tracking-wider font-semibold text-blue-100">
                Innings {scorecard?.current_innings || 1} • Batting
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-white">{battingTeam?.name}</h2>
              <span className="text-xs text-blue-200">Bowling: {bowlingTeam?.name}</span>
              {match?.toss_won_by && match?.elected_to && (
                <div className="inline-flex items-center gap-1.5 bg-blue-900/50 border border-blue-400/30 px-2.5 py-0.5 rounded-full text-xs text-blue-100 mt-2 font-medium">
                  <span>🪙</span>
                  <span>
                    {(match.toss_won_by === teamA?.id ? teamA?.name : teamB?.name)} won toss & elected to {match.elected_to}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="text-center sm:text-right">
            <div className="text-5xl sm:text-6xl font-black text-white tracking-tight">
              {scorecard?.runs ?? 0}
              <span className="text-blue-200">/{scorecard?.wickets ?? 0}</span>
            </div>
            <div className="text-sm font-semibold text-blue-100 mt-1 flex items-center justify-center sm:justify-end gap-3">
              <span>
                Overs: <strong className="text-white font-mono">{scorecard?.overs.toFixed(1) ?? '0.0'}</strong>/
                {totalOversLimit}
              </span>
              <span>•</span>
              <span>
                CRR: <strong className="text-white font-mono">{runRate}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* 1st Innings Break Target Notice OR 2nd Innings Live Chase Bar */}
        {scorecard?.current_innings === 1 && scorecard.target_runs && (
          <div className="bg-blue-900/50 border border-blue-400/30 rounded-2xl px-4 py-3 text-center text-sm font-bold text-white">
            Innings Break • Target for {bowlingTeam?.name}: {scorecard.target_runs} Runs
          </div>
        )}

        {scorecard?.current_innings === 2 && scorecard.target_runs && (
          <div className="bg-blue-900/50 border border-blue-400/30 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <span>
              Target: <strong className="text-white font-extrabold">{scorecard.target_runs}</strong>
            </span>
            {!isCompleted && runsNeeded !== null && (
              <span className="font-bold text-white">
                Need {runsNeeded} run{runsNeeded === 1 ? '' : 's'} in {ballsRemaining} ball
                {ballsRemaining === 1 ? '' : 's'} • RRR: {reqRunRate}
              </span>
            )}
          </div>
        )}

        {/* Recent Deliveries Strip (Over by Over with Divider & Horizontal Scroll) */}
        <div className="pt-3 border-t border-blue-500/30 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-blue-100 font-extrabold uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <span>Recent Deliveries</span>
              <span className="text-[10px] text-blue-300 font-normal lowercase">(swipe &rarr;)</span>
            </span>
            <span className="text-blue-200 text-xs font-semibold">
              <strong className="text-white">Match #{match?.match_number ?? 1}</strong>
            </span>
          </div>

          {overGroups.length === 0 ? (
            <p className="text-xs text-blue-200 italic py-1">No deliveries bowled yet in this innings</p>
          ) : (
            <div className="w-full overflow-x-auto pb-2 pt-1 no-scrollbar scroll-smooth">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-max">
                {overGroups.map((group, gIdx) => (
                  <React.Fragment key={group.overNumber}>
                    {/* Over Box */}
                    <div className="flex flex-col items-center gap-1 flex-shrink-0">
                      <span className="text-[10px] text-blue-200 font-bold uppercase tracking-wider">
                        Ov {group.overNumber}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {group.balls.map((b) => (
                          <span
                            key={b.id}
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-mono shadow-sm flex-shrink-0 ${
                              b.isWicket
                                ? 'bg-red-600 text-white border border-red-300 shadow-red-500/50'
                                : b.isSix
                                ? 'bg-white text-blue-900 border-2 border-white'
                                : b.isFour
                                ? 'bg-blue-500 text-white border border-blue-300'
                                : b.isExtra
                                ? 'bg-amber-500 text-white border border-amber-300 text-[10px]'
                                : 'bg-blue-800/80 text-white border border-blue-400/50'
                            }`}
                          >
                            {b.tag}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Over Divider Line | between overs */}
                    {gIdx < overGroups.length - 1 && (
                      <div className="w-[1.5px] h-8 bg-blue-300/40 my-auto mx-1 flex-shrink-0" />
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Ball by Ball Commentary Stream */}
      <div className="bg-white border border-blue-100 rounded-2xl p-6 space-y-4 shadow-sm">
        <h3 className="text-base font-extrabold text-blue-950 flex items-center gap-2">
          <Activity className="w-5 h-5 text-blue-600" />
          Ball-by-Ball Live Feed
        </h3>

        {deliveries.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            Waiting for scorer to enter the first delivery...
          </p>
        ) : (
          <div className="space-y-3">
            {deliveries.map((del) => {
              const runCount = del.batter_runs + del.extra_runs;
              return (
                <div
                  key={del.id}
                  className="flex items-start gap-4 p-3.5 bg-blue-50/40 rounded-xl border border-blue-100 hover:border-blue-200 transition"
                >
                  <div className="w-14 text-xs font-mono font-bold text-blue-700 pt-0.5">
                    {del.over_number}.{del.ball_number}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm text-blue-950">
                      {del.is_wicket ? (
                        <span className="text-blue-950 font-extrabold">
                          WICKET! {del.wicket_type || 'OUT'}
                        </span>
                      ) : del.extra_type ? (
                        <span className="text-blue-700 font-semibold">
                          {del.extra_type.toUpperCase()} ({del.extra_runs} run)
                        </span>
                      ) : runCount === 4 ? (
                        <span className="text-blue-600 font-bold">FOUR! Elegant boundary</span>
                      ) : runCount === 6 ? (
                        <span className="text-blue-800 font-extrabold">SIX! High over the ropes</span>
                      ) : (
                        <span>
                          {runCount} run{runCount !== 1 ? 's' : ''} taken
                        </span>
                      )}
                    </p>
                  </div>
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-mono ${
                      del.is_wicket
                        ? 'bg-blue-950 text-white'
                        : runCount === 4
                        ? 'bg-blue-600 text-white'
                        : runCount === 6
                        ? 'bg-blue-800 text-white'
                        : 'bg-white text-blue-800 border border-blue-200'
                    }`}
                  >
                    {del.is_wicket ? 'W' : runCount}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
