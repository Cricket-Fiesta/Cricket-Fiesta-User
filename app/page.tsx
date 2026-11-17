'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Radio, Calendar, Trophy, ShieldCheck, Flame } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { Match, Team } from '@/types/cricket';
import MatchCard from '@/components/MatchCard';

interface MatchWithTeams extends Match {
  team_a: Team;
  team_b: Team;
}

export default function UserHomePage() {
  const [matches, setMatches] = useState<MatchWithTeams[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadMatches() {
      setLoading(true);
      const { data } = await supabase
        .from('matches')
        .select('*, team_a:team_a_id(*), team_b:team_b_id(*)')
        .order('match_date', { ascending: false });

      if (data) {
        setMatches(data as any);
      }
      setLoading(false);
    }
    loadMatches();
  }, []);

  const liveMatches = matches.filter((m) => m.status === 'live');
  const upcomingMatches = matches.filter((m) => m.status === 'upcoming');
  const completedMatches = matches.filter((m) => m.status === 'completed');

  return (
    <div className="space-y-10">
      {/* Hero Tournament Banner */}
      <div className="relative overflow-hidden bg-gradient-to-r from-emerald-950 via-slate-900 to-blue-950 border border-slate-800 rounded-3xl p-8 sm:p-10 shadow-2xl">
        <div className="max-w-2xl relative z-10">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400 bg-emerald-950/80 border border-emerald-800 px-3 py-1 rounded-full mb-4">
            <Flame className="w-3.5 h-3.5 fill-emerald-400" />
            Annual Campus Cricket Fiesta
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-tight">
            Follow Live Cricket Scores Instantly
          </h1>
          <p className="text-slate-300 mt-3 text-sm sm:text-base leading-relaxed">
            Realtime ball-by-ball commentary, team logos, player profiles, and tournament standings straight from the campus pitch.
          </p>

          <div className="flex flex-wrap gap-3 mt-6">
            <Link
              href="/teams"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl transition text-sm shadow-lg shadow-blue-950/50"
            >
              <ShieldCheck className="w-4 h-4" />
              Explore Teams & Squads
            </Link>
            <Link
              href="/points-table"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold rounded-xl border border-slate-700 transition text-sm"
            >
              <Trophy className="w-4 h-4 text-amber-400" />
              Points Table
            </Link>
          </div>
        </div>
      </div>

      {/* Live Matches Section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Radio className="w-5 h-5 text-red-500 animate-pulse" />
            Live Matches Now
          </h2>
          <span className="text-xs text-slate-400 font-medium">{liveMatches.length} Ongoing</span>
        </div>

        {loading ? (
          <div className="text-center py-12 text-slate-500">Loading live games...</div>
        ) : liveMatches.length === 0 ? (
          <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-8 text-center text-slate-400">
            No matches are live at this moment. Check upcoming games below!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {liveMatches.map((m) => (
              <MatchCard key={m.id} match={m} />
            ))}
          </div>
        )}
      </section>

      {/* Upcoming Fixtures Section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-400" />
            Upcoming Fixtures
          </h2>
          <span className="text-xs text-slate-400 font-medium">{upcomingMatches.length} Matches</span>
        </div>

        {upcomingMatches.length === 0 && !loading ? (
          <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-8 text-center text-slate-400">
            No upcoming fixtures announced yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {upcomingMatches.map((m) => (
              <MatchCard key={m.id} match={m} />
            ))}
          </div>
        )}
      </section>

      {/* Completed Matches Section */}
      {completedMatches.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Trophy className="w-5 h-5 text-emerald-400" />
            Recent Results
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {completedMatches.map((m) => (
              <MatchCard key={m.id} match={m} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
