'use client';

import React, { useEffect, useState, useRef } from 'react';
import { Radio, Calendar, Trophy, ChevronLeft, ChevronRight } from 'lucide-react';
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
  const upcomingScrollRef = useRef<HTMLDivElement>(null);
  const resultsScrollRef = useRef<HTMLDivElement>(null);

  const scrollContainer = (ref: React.RefObject<HTMLDivElement>, direction: 'left' | 'right') => {
    if (ref.current) {
      const scrollAmount = direction === 'left' ? -340 : 340;
      ref.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const loadMatches = async () => {
    const { data } = await supabase
      .from('matches')
      .select('*, team_a:team_a_id(*), team_b:team_b_id(*)')
      .order('match_number', { ascending: true });

    if (data) {
      // Sort strictly from Match 1 to the end (ascending numerical order)
      const sorted = [...data].sort((a: any, b: any) => {
        const numA = typeof a.match_number === 'number' ? a.match_number : 9999;
        const numB = typeof b.match_number === 'number' ? b.match_number : 9999;
        if (numA !== numB) return numA - numB;
        return new Date(a.match_date || 0).getTime() - new Date(b.match_date || 0).getTime();
      });

      let localNotes: Record<number, string> = {};
      try {
        localNotes = JSON.parse(localStorage.getItem('cricket_fiesta_fixture_notes') || '{}');
      } catch {}

      const enhanced = sorted.map((m: any) => ({
        ...m,
        status_note: m.status_note || localNotes[m.match_number] || null,
      }));

      setMatches(enhanced as any);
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

      {/* Upcoming Fixtures Section (Horizontal Scroll from Match 1 to End) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-extrabold text-blue-950 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-blue-600" />
              Upcoming Fixtures
            </h2>
            <span className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
              {upcomingMatches.length} Matches
            </span>
          </div>

          {upcomingMatches.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => scrollContainer(upcomingScrollRef, 'left')}
                className="p-1.5 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 shadow-sm transition"
                title="Scroll Left"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => scrollContainer(upcomingScrollRef, 'right')}
                className="p-1.5 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 shadow-sm transition"
                title="Scroll Right"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {upcomingMatches.length === 0 && !loading ? (
          <div className="bg-white border border-blue-100 rounded-2xl p-8 text-center text-slate-500 shadow-sm">
            No upcoming fixtures announced yet.
          </div>
        ) : (
          <div
            ref={upcomingScrollRef}
            className="flex gap-4 overflow-x-auto pb-4 pt-1 snap-x snap-mandatory scroll-smooth -mx-1 px-1 no-scrollbar sm:scrollbar-thin sm:scrollbar-thumb-blue-200"
          >
            {upcomingMatches.map((m) => (
              <div
                key={m.id}
                className="w-[280px] sm:w-[320px] md:w-[340px] flex-shrink-0 snap-start"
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
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-extrabold text-blue-950 flex items-center gap-2">
                <Trophy className="w-5 h-5 text-blue-600" />
                Recent Results
              </h2>
              <span className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
                {completedMatches.length} Results
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => scrollContainer(resultsScrollRef, 'left')}
                className="p-1.5 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 shadow-sm transition"
                title="Scroll Left"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => scrollContainer(resultsScrollRef, 'right')}
                className="p-1.5 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 shadow-sm transition"
                title="Scroll Right"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={resultsScrollRef}
            className="flex gap-4 overflow-x-auto pb-4 pt-1 snap-x snap-mandatory scroll-smooth -mx-1 px-1 no-scrollbar sm:scrollbar-thin sm:scrollbar-thumb-blue-200"
          >
            {completedMatches.map((m) => (
              <div
                key={m.id}
                className="w-[280px] sm:w-[320px] md:w-[340px] flex-shrink-0 snap-start"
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
