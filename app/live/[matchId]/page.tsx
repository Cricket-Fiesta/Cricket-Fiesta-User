'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Activity, CloudRain, Ban, Trophy } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { Match, Team, ScorecardSummary, Delivery } from '@/types/cricket';
import TeamLogo from '@/components/TeamLogo';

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
            .limit(18),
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
              setDeliveries((prev) => [payload.new as Delivery, ...prev.slice(0, 17)]);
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
    return <div className="text-center py-24 text-slate-500">Loading live scorecard...</div>;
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

  const isPaused = match?.status === 'paused';
  const isSuspended = match?.status === 'suspended' || match?.status === 'abandoned';
  const isCompleted = match?.status === 'completed';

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

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-blue-100 uppercase">Recent Deliveries:</span>
            <div className="flex items-center gap-1.5">
              {recentBallsList.length === 0 ? (
                <span className="text-xs text-blue-200 italic">No balls yet</span>
              ) : (
                recentBallsList.slice(-8).map((b, idx) => (
                  <span
                    key={idx}
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-mono ${
                      b === 'W'
                        ? 'bg-blue-950 text-white border border-white/60'
                        : b.includes('4') || b.includes('6')
                        ? 'bg-white text-blue-700'
                        : 'bg-blue-800/80 text-white border border-blue-400/50'
                    }`}
                  >
                    {b}
                  </span>
                ))
              )}
            </div>
          </div>

          <span className="text-xs text-blue-100">
            Venue: <strong className="text-white">{match?.venue || 'Campus Pitch'}</strong>
          </span>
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
    </div>
  );
}
