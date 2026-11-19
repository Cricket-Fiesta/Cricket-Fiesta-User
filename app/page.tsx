'use client';

import React, { useEffect, useState } from 'react';
import { Radio, Calendar, Trophy } from 'lucide-react';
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

  const loadMatches = async () => {
    const { data } = await supabase
      .from('matches')
      .select('*, team_a:team_a_id(*), team_b:team_b_id(*)')
      .order('match_date', { ascending: false });

    if (data) {
      setMatches(data as any);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadMatches();

    // Realtime sync when match status changes (live, paused, suspended, completed)
    const channel = supabase
      .channel('home-matches')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'matches' },
        () => {
          loadMatches();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const liveMatches = matches.filter((m) => m.status === 'live' || m.status === 'paused');
  const upcomingMatches = matches.filter((m) => m.status === 'upcoming');
  const completedMatches = matches.filter(
    (m) => m.status === 'completed' || m.status === 'suspended' || m.status === 'abandoned'
  );

  return (
    <div className="space-y-8">
      {/* Live Matches Section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-blue-950 flex items-center gap-2">
            <Radio className="w-5 h-5 text-blue-600" />
            Live Matches Now
          </h2>
          <span className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
            {liveMatches.length} Ongoing
          </span>
        </div>

        {loading ? (
          <div className="text-center py-12 text-slate-500">Loading live games...</div>
        ) : liveMatches.length === 0 ? (
          <div className="bg-white border border-blue-100 rounded-2xl p-8 text-center text-slate-500 shadow-sm">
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
          <h2 className="text-xl font-extrabold text-blue-950 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-600" />
            Upcoming Fixtures
          </h2>
          <span className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
            {upcomingMatches.length} Matches
          </span>
        </div>

        {upcomingMatches.length === 0 && !loading ? (
          <div className="bg-white border border-blue-100 rounded-2xl p-8 text-center text-slate-500 shadow-sm">
            No upcoming fixtures announced yet.
          </div>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-3 snap-x snap-mandatory scroll-smooth no-scrollbar -mx-1 px-1">
            {upcomingMatches.map((m) => (
              <div
                key={m.id}
                className="min-w-[70%] sm:min-w-[250px] md:min-w-[270px] max-w-[280px] flex-shrink-0 snap-start"
              >
                <MatchCard match={m} compact />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Completed & Suspended Matches Section */}
      {completedMatches.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold text-blue-950 flex items-center gap-2">
              <Trophy className="w-5 h-5 text-blue-600" />
              Recent Results
            </h2>
            <span className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
              {completedMatches.length} Results
            </span>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-3 snap-x snap-mandatory scroll-smooth no-scrollbar -mx-1 px-1">
            {completedMatches.map((m) => (
              <div
                key={m.id}
                className="min-w-[72%] sm:min-w-[260px] md:min-w-[280px] max-w-[300px] flex-shrink-0 snap-start"
              >
                <MatchCard match={m} compact />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
