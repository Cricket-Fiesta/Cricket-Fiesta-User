'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Radio, Trophy, Activity, RefreshCw } from 'lucide-react';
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

  // Initial fetch and Realtime subscription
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
          supabase.from('deliveries').select('*').eq('match_id', matchId).order('created_at', { ascending: false }).limit(18),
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

      // Listen for Realtime score updates via Supabase Realtime channel
      const channel = supabase
        .channel(`match-${matchId}`)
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

  // Run rate calculation
  const totalOvers = scorecard?.overs || 0;
  const totalBalls = Math.floor(totalOvers) * 6 + Math.round((totalOvers % 1) * 10);
  const runRate = totalBalls > 0 ? (((scorecard?.runs || 0) / totalBalls) * 6).toFixed(2) : '0.00';
  const recentBallsList = scorecard?.recent_balls ? scorecard.recent_balls.split(',').filter(Boolean) : [];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Live Matches
        </Link>
        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-400 bg-red-950/80 border border-red-800 px-3 py-1 rounded-full">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
          Realtime Live
        </span>
      </div>

      {/* Main Scoreboard HUD */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
        {/* Teams & Score header */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-6 pb-6 border-b border-slate-800">
          <div className="flex items-center gap-4">
            <TeamLogo
              name={battingTeam?.name || 'Batting Team'}
              shortName={battingTeam?.short_name || 'BAT'}
              logoUrl={battingTeam?.logo_url}
              size={64}
            />
            <div>
              <span className="text-xs uppercase tracking-wider font-semibold text-emerald-400">
                Innings {scorecard?.current_innings || 1} • Batting
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-white">{battingTeam?.name}</h2>
              <span className="text-xs text-slate-400">Bowling: {bowlingTeam?.name}</span>
            </div>
          </div>

          <div className="text-center sm:text-right">
            <div className="text-5xl sm:text-6xl font-black text-white tracking-tight">
              {scorecard?.runs ?? 0}
              <span className="text-emerald-400">/{scorecard?.wickets ?? 0}</span>
            </div>
            <div className="text-sm font-semibold text-slate-400 mt-1 flex items-center justify-center sm:justify-end gap-3">
              <span>Overs: <strong className="text-white font-mono">{scorecard?.overs.toFixed(1) ?? '0.0'}</strong>/{match?.total_overs || 20}</span>
              <span>•</span>
              <span>CRR: <strong className="text-emerald-400 font-mono">{runRate}</strong></span>
            </div>
          </div>
        </div>

        {/* Current Partnership / Over balls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-400 uppercase">Recent Deliveries:</span>
            <div className="flex items-center gap-1.5">
              {recentBallsList.length === 0 ? (
                <span className="text-xs text-slate-500 italic">No balls yet</span>
              ) : (
                recentBallsList.slice(-8).map((b, idx) => (
                  <span
                    key={idx}
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-mono ${
                      b === 'W'
                        ? 'bg-red-600 text-white'
                        : b.includes('4')
                        ? 'bg-blue-600 text-white'
                        : b.includes('6')
                        ? 'bg-purple-600 text-white'
                        : 'bg-slate-800 text-slate-200 border border-slate-700'
                    }`}
                  >
                    {b}
                  </span>
                ))
              )}
            </div>
          </div>

          <span className="text-xs text-slate-400">
            Venue: <strong className="text-slate-300">{match?.venue || 'Campus Pitch'}</strong>
          </span>
        </div>
      </div>

      {/* Ball by Ball Commentary Stream */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Activity className="w-5 h-5 text-emerald-400" />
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
                  className="flex items-start gap-4 p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 hover:border-slate-700 transition"
                >
                  <div className="w-14 text-xs font-mono font-bold text-slate-400 pt-0.5">
                    {del.over_number}.{del.ball_number}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm text-slate-200">
                      {del.is_wicket ? (
                        <span className="text-red-400 font-bold">WICKET! {del.wicket_type || 'OUT'}</span>
                      ) : del.extra_type ? (
                        <span className="text-amber-400 font-semibold">{del.extra_type.toUpperCase()} ({del.extra_runs} run)</span>
                      ) : runCount === 4 ? (
                        <span className="text-blue-400 font-bold">FOUR! Elegant boundary</span>
                      ) : runCount === 6 ? (
                        <span className="text-purple-400 font-bold">SIX! High over the ropes</span>
                      ) : (
                        <span>{runCount} run{runCount !== 1 ? 's' : ''} taken</span>
                      )}
                    </p>
                  </div>
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-mono ${
                      del.is_wicket
                        ? 'bg-red-600 text-white'
                        : runCount === 4
                        ? 'bg-blue-600 text-white'
                        : runCount === 6
                        ? 'bg-purple-600 text-white'
                        : 'bg-slate-800 text-slate-300'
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
