'use client';

import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { Radio, Calendar, Trophy, ChevronLeft, ChevronRight, Info, CloudRain } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { Match, Team, ScorecardSummary, Innings } from '@/types/cricket';
import MatchCard from '@/components/MatchCard';
import { parseMatchRules } from '@/lib/matchRules';

interface MatchWithTeams extends Match {
  team_a: Team;
  team_b: Team;
}

export default function UserHomePage() {
  const [matches, setMatches] = useState<MatchWithTeams[]>([]);
  const [selectedUpcomingTeamId, setSelectedUpcomingTeamId] = useState('all');
  const [scorecardsByMatch, setScorecardsByMatch] = useState<Record<string, ScorecardSummary>>({});
  const [firstInningsByMatch, setFirstInningsByMatch] = useState<Record<string, Innings>>({});
  const [loading, setLoading] = useState(true);
  const [dashboardNow, setDashboardNow] = useState(Date.now());
  const [showHeroCountdown, setShowHeroCountdown] = useState(false);
  const [registrationMatchDay, setRegistrationMatchDay] = useState<string | null>(null);
  const upcomingScrollRef = useRef<HTMLDivElement>(null);
  const resultsScrollRef = useRef<HTMLDivElement>(null);

  const scrollContainer = (ref: React.RefObject<HTMLDivElement>, direction: 'left' | 'right') => {
    if (ref.current) {
      const scrollAmount = direction === 'left' ? -340 : 340;
      ref.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const loadMatches = async () => {
    const [{ data }, { data: scData }, { data: innData }, { data: regSettingsData }] = await Promise.all([
      supabase
        .from('matches')
        .select('*, team_a:team_a_id(*), team_b:team_b_id(*)')
        .order('match_number', { ascending: true }),
      supabase
        .from('scorecards')
        .select('match_id, current_innings, batting_team_id, bowling_team_id, runs, wickets, overs, target_runs'),
      supabase
        .from('innings')
        .select('match_id, innings_number, batting_team_id, bowling_team_id, total_runs, total_wickets, total_overs_bowled')
        .eq('innings_number', 1),
      supabase
        .from('registration_settings')
        .select('match_day')
        .eq('id', 'default')
        .maybeSingle(),
    ]);

    if (regSettingsData && 'match_day' in regSettingsData) {
      setRegistrationMatchDay(
        typeof regSettingsData.match_day === 'string' ? regSettingsData.match_day : null
      );
    }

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

    if (scData) {
      const scMap: Record<string, ScorecardSummary> = {};
      scData.forEach((sc: any) => {
        if (sc.match_id) scMap[sc.match_id] = sc as ScorecardSummary;
      });
      setScorecardsByMatch(scMap);
    }

    if (innData) {
      const innMap: Record<string, Innings> = {};
      innData.forEach((inn: any) => {
        if (inn.match_id) innMap[inn.match_id] = inn as Innings;
      });
      setFirstInningsByMatch(innMap);
    }

    setLoading(false);
  };

  const refreshScorecardsAndInnings = async () => {
    const [{ data: scData }, { data: innData }] = await Promise.all([
      supabase
        .from('scorecards')
        .select('match_id, current_innings, batting_team_id, bowling_team_id, runs, wickets, overs, target_runs'),
      supabase
        .from('innings')
        .select('match_id, innings_number, batting_team_id, bowling_team_id, total_runs, total_wickets, total_overs_bowled')
        .eq('innings_number', 1),
    ]);

    if (scData) {
      const scMap: Record<string, ScorecardSummary> = {};
      scData.forEach((sc: any) => {
        if (sc.match_id) scMap[sc.match_id] = sc as ScorecardSummary;
      });
      setScorecardsByMatch(scMap);
    }

    if (innData) {
      const innMap: Record<string, Innings> = {};
      innData.forEach((inn: any) => {
        if (inn.match_id) innMap[inn.match_id] = inn as Innings;
      });
      setFirstInningsByMatch(innMap);
    }
  };

  useEffect(() => {
    loadMatches();

    // Realtime sync when match status, live scorecards, deliveries, or innings update
    const channel = supabase
      .channel(`home-matches-live-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'matches' },
        () => {
          loadMatches();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'scorecards' },
        (payload) => {
          const updated = payload.new as ScorecardSummary | undefined;
          if (updated && updated.match_id) {
            setScorecardsByMatch((prev) => ({
              ...prev,
              [updated.match_id]: updated,
            }));
          } else {
            refreshScorecardsAndInnings();
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'deliveries' },
        () => {
          refreshScorecardsAndInnings();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'innings' },
        (payload) => {
          const updatedInn = payload.new as Innings | undefined;
          if (updatedInn && updatedInn.match_id && updatedInn.innings_number === 1) {
            setFirstInningsByMatch((prev) => ({
              ...prev,
              [updatedInn.match_id]: updatedInn,
            }));
          } else {
            refreshScorecardsAndInnings();
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'registration_settings' },
        (payload) => {
          const updated = payload.new as { match_day?: string | null } | undefined;
          if (updated && 'match_day' in updated) {
            setRegistrationMatchDay(
              typeof updated.match_day === 'string' ? updated.match_day : null
            );
          }
        }
      )
      .subscribe();

    // Resilient background sync every 3s so mobile/WebSocket drops still update live
    const pollTimer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        loadMatches();
      }
    }, 3000);
    const clockTimer = window.setInterval(() => setDashboardNow(Date.now()), 1000);

    const handleVisibilityOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        loadMatches();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      clearInterval(pollTimer);
      clearInterval(clockTimer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      supabase.removeChannel(channel);
    };
  }, []);

  const liveMatches = matches.filter((m) => m.status === 'live' || m.status === 'paused');
  const upcomingMatches = matches.filter((m) => m.status === 'upcoming');
  const completedMatches = matches.filter(
    (m) => m.status === 'completed' || m.status === 'suspended' || m.status === 'abandoned'
  );
  const rainDelayMatch = matches.find((match) => {
    if (match.status !== 'paused') return false;
    const pauseReason = parseMatchRules(match.status_note).cleanNote;
    return !pauseReason || /rain/i.test(pauseReason);
  });
  const teamsForUpcomingFilter = Array.from(
    new Map(
      matches
        .flatMap((match) => [match.team_a, match.team_b])
        .filter((team): team is Team => Boolean(team))
        .map((team) => [team.id, team])
    ).values()
  ).sort((a, b) => a.name.localeCompare(b.name));
  const filteredUpcomingMatches =
    selectedUpcomingTeamId === 'all'
      ? upcomingMatches
      : upcomingMatches.filter(
          (match) =>
            match.team_a_id === selectedUpcomingTeamId ||
            match.team_b_id === selectedUpcomingTeamId
        );
  const selectedUpcomingTeam = teamsForUpcomingFilter.find(
    (team) => team.id === selectedUpcomingTeamId
  );
  const nextScheduledMatch =
    upcomingMatches
      .filter((match) => {
        const matchTime = Date.parse(match.match_date || '');
        return Number.isFinite(matchTime) && matchTime > dashboardNow;
      })
      .sort((a, b) => {
        const timeDifference =
          Date.parse(a.match_date || '') - Date.parse(b.match_date || '');
        return timeDifference || (a.match_number ?? Number.MAX_SAFE_INTEGER) -
          (b.match_number ?? Number.MAX_SAFE_INTEGER);
      })[0] || null;
  const registrationMatchDayTime = registrationMatchDay ? Date.parse(registrationMatchDay) : NaN;
  const hasFutureRegistrationMatchDay =
    Number.isFinite(registrationMatchDayTime) && registrationMatchDayTime > dashboardNow;
  const heroCountdownTargetDate = hasFutureRegistrationMatchDay
    ? registrationMatchDay
    : nextScheduledMatch?.match_date || null;
  const nextMatchSeconds = heroCountdownTargetDate
    ? Math.max(0, Math.ceil((Date.parse(heroCountdownTargetDate) - dashboardNow) / 1000))
    : 0;
  const nextMatchCountdown = {
    days: Math.floor(nextMatchSeconds / 86_400),
    hours: Math.floor((nextMatchSeconds % 86_400) / 3_600),
    minutes: Math.floor((nextMatchSeconds % 3_600) / 60),
    seconds: nextMatchSeconds % 60,
  };

  useEffect(() => {
    if (!heroCountdownTargetDate) {
      setShowHeroCountdown(false);
      return;
    }

    let timeout: number;
    const showStats = () => {
      setShowHeroCountdown(false);
      timeout = window.setTimeout(showCountdown, 5000);
    };
    const showCountdown = () => {
      setShowHeroCountdown(true);
      timeout = window.setTimeout(showStats, 4000);
    };

    timeout = window.setTimeout(showCountdown, 5000);
    return () => window.clearTimeout(timeout);
  }, [heroCountdownTargetDate]);

  return (
    <div className="space-y-10">
      {rainDelayMatch && (
        <div className="rain-delay-overlay" aria-hidden="true">
          <div className="rain-lightning-flash" />
          <svg
            className="rain-lightning-bolt rain-lightning-bolt-left"
            viewBox="0 0 120 400"
            preserveAspectRatio="none"
          >
            <path d="M72 0 28 142h34L18 310l78-143H59L91 0z" />
          </svg>
          <svg
            className="rain-lightning-bolt rain-lightning-bolt-right"
            viewBox="0 0 120 400"
            preserveAspectRatio="none"
          >
            <path d="M67 0 35 128h28L24 278l68-132H58L88 0z" />
          </svg>
          {Array.from({ length: 120 }, (_, index) => (
            <span
              key={index}
              className="rain-delay-drop"
              style={{
                left: `${(index * 37 + 13) % 100}%`,
                height: `${15 + (index % 5) * 5}px`,
                opacity: 0.2 + (index % 4) * 0.08,
                animationDelay: `${-((index * 13) % 40) / 10}s`,
                animationDuration: `${1.2 + (index % 5) * 0.2}s`,
              }}
            />
          ))}
          <div className="rain-delay-label">
            <CloudRain className="h-4 w-4" />
            {rainDelayMatch.match_number
              ? `Match ${rainDelayMatch.match_number} · Rain Delay`
              : 'Rain Delay'}
          </div>
        </div>
      )}
      <header className="animate-dashboard-hero relative isolate overflow-hidden rounded-[2rem] bg-gradient-to-br from-slate-950 via-blue-950 to-cyan-800 px-5 py-3 text-white shadow-xl shadow-blue-950/15 sm:px-7 sm:py-3.5">
        <div className="animate-hero-orb pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-cyan-300/10 blur-2xl" />
        <div className="animate-hero-orb-delayed pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-blue-400/10 blur-2xl" />
        <Link
          href="/about"
          className="absolute right-4 top-3 z-10 inline-flex items-center justify-center gap-0.5 rounded-lg border border-white/25 bg-white/10 px-1.5 py-1 text-[10px] font-bold text-white transition hover:bg-white/20 sm:right-6 sm:top-4 sm:gap-1 sm:px-2 sm:text-[11px]"
        >
          <Info className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
          About Us
        </Link>
        <div className="relative grid gap-2.5 sm:gap-3 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-2xl">
            <h1 className="pr-20 text-2xl font-black leading-tight tracking-tight sm:pr-24 sm:text-4xl lg:pr-0 lg:text-5xl">
              <span className="animate-hero-color-source block">Every match.</span>
              <span className="animate-hero-title block">
                Every moment.
              </span>
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-5 text-blue-100/85 sm:text-base sm:leading-6">
              Follow live scores, explore upcoming fixtures,
              <br className="hidden sm:block" />
              {' '}and catch up on the latest results.
            </p>
          </div>

          <div className="relative min-h-[92px] lg:min-w-[390px] lg:pt-8">
            <div
              aria-hidden={showHeroCountdown}
              className={`absolute inset-0 grid grid-cols-3 gap-2 sm:gap-3 transition-all duration-700 ease-in-out ${
                showHeroCountdown
                  ? 'pointer-events-none scale-95 opacity-0 blur-sm'
                  : 'scale-100 opacity-100 blur-0'
              }`}
            >
              {[
                { label: 'Live / paused', count: liveMatches.length, icon: Radio, color: 'text-rose-200' },
                { label: 'Upcoming', count: upcomingMatches.length, icon: Calendar, color: 'text-cyan-200' },
                { label: 'Results', count: completedMatches.length, icon: Trophy, color: 'text-amber-200' },
              ].map(({ label, count, icon: Icon, color }, index) => (
                <div
                  key={label}
                  className="animate-hero-stat rounded-2xl border border-white/15 bg-white/[0.08] p-2 backdrop-blur-sm sm:p-2.5"
                  style={{ animationDelay: `${index * 110}ms` }}
                >
                  <Icon className={`h-3.5 w-3.5 ${color}`} />
                  <p className="mt-1.5 text-xl font-black tabular-nums sm:text-2xl">
                    {loading ? '—' : count}
                  </p>
                  <p className="mt-0.5 text-[10px] font-semibold leading-tight text-blue-100/75 sm:text-xs">
                    {label}
                  </p>
                </div>
              ))}
            </div>

            {heroCountdownTargetDate && (
              <div
                aria-label="Next match countdown"
                aria-hidden={!showHeroCountdown}
                className={`absolute inset-0 grid grid-cols-4 gap-1.5 transition-all duration-700 ease-in-out sm:gap-2 ${
                  showHeroCountdown
                    ? 'scale-100 opacity-100 blur-0'
                    : 'pointer-events-none scale-105 opacity-0 blur-sm'
                }`}
              >
                {[
                  { label: 'Days', value: nextMatchCountdown.days },
                  { label: 'Hours', value: nextMatchCountdown.hours },
                  { label: 'Minutes', value: nextMatchCountdown.minutes },
                  { label: 'Seconds', value: nextMatchCountdown.seconds },
                ].map(({ label, value }) => (
                  <div
                    key={label}
                    className="flex flex-col items-center justify-center rounded-2xl border border-cyan-200/30 bg-blue-900/35 px-1 py-2 text-center shadow-inner shadow-cyan-300/10 backdrop-blur-sm sm:px-2"
                  >
                    <p className="text-xl font-black tabular-nums text-cyan-100 sm:text-2xl">
                      {String(value).padStart(2, '0')}
                    </p>
                    <p className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-blue-100/80 sm:text-[10px]">
                      {label}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Live Matches Section */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-2 border-b border-blue-100 pb-3">
          <h2 className="text-base sm:text-xl font-extrabold text-blue-950 flex items-center gap-1.5 sm:gap-2 whitespace-nowrap">
            <Radio className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 flex-shrink-0" />
            <span>Live Matches Now</span>
          </h2>
          <span className="text-[11px] sm:text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-full whitespace-nowrap flex-shrink-0">
            {loading ? 'Loading' : `${liveMatches.length} Ongoing`}
          </span>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-blue-100 bg-white/80 py-12 text-center text-sm text-slate-500 shadow-sm">
            Loading live games...
          </div>
        ) : liveMatches.length === 0 ? (
          <div className="rounded-2xl border border-blue-100 bg-gradient-to-br from-white to-blue-50/70 px-6 py-9 text-center shadow-sm">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
              <Radio className="h-5 w-5" />
            </span>
            <h3 className="mt-3 text-sm font-bold text-blue-950">No live matches right now</h3>
            <p className="mt-1 text-sm text-slate-500">Check the upcoming fixtures for the next game.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {liveMatches.map((m) => (
              <MatchCard
                key={m.id}
                match={m}
                scorecard={scorecardsByMatch[m.id]}
                firstInnings={firstInningsByMatch[m.id]}
              />
            ))}
          </div>
        )}
      </section>

      {/* Upcoming Fixtures Section */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 border-b border-blue-100 pb-3 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="flex items-center gap-1.5 whitespace-nowrap text-base font-extrabold text-blue-950 sm:gap-2 sm:text-xl">
            <Calendar className="h-4 w-4 flex-shrink-0 text-blue-600 sm:h-5 sm:w-5" />
            <span>Upcoming Fixtures</span>
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="upcoming-team-filter" className="sr-only">
              Filter upcoming matches by team
            </label>
            <select
              id="upcoming-team-filter"
              value={selectedUpcomingTeamId}
              onChange={(event) => {
                setSelectedUpcomingTeamId(event.target.value);
                upcomingScrollRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
              }}
              className="max-w-[190px] rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-bold text-blue-800 shadow-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:text-sm"
            >
              <option value="all">All teams</option>
              {teamsForUpcomingFilter.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
            <span className="whitespace-nowrap rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700 sm:text-xs">
              {loading ? 'Loading' : `${filteredUpcomingMatches.length} Matches`}
            </span>

            {filteredUpcomingMatches.length > 0 && (
              <div className="flex flex-shrink-0 items-center gap-1 sm:gap-1.5">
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
        </div>

        {filteredUpcomingMatches.length === 0 && !loading ? (
          <div className="rounded-2xl border border-blue-100 bg-gradient-to-br from-white to-blue-50/70 px-6 py-9 text-center shadow-sm">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
              <Calendar className="h-5 w-5" />
            </span>
            <h3 className="mt-3 text-sm font-bold text-blue-950">
              {selectedUpcomingTeam
                ? `No upcoming fixtures for ${selectedUpcomingTeam.name}`
                : 'No upcoming fixtures yet'}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {selectedUpcomingTeam
                ? 'Choose another team or show all teams to see other fixtures.'
                : 'Newly scheduled matches will appear here.'}
            </p>
            {selectedUpcomingTeam && (
              <button
                type="button"
                onClick={() => setSelectedUpcomingTeamId('all')}
                className="mt-3 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-bold text-blue-700 transition hover:bg-blue-50"
              >
                Show all teams
              </button>
            )}
          </div>
        ) : (
          <div
            ref={upcomingScrollRef}
            className="flex gap-4 overflow-x-auto pb-4 pt-1 snap-x snap-mandatory scroll-smooth -mx-1 px-1 no-scrollbar sm:scrollbar-thin sm:scrollbar-thumb-blue-200"
          >
            {filteredUpcomingMatches.map((m) => (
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
          <div className="flex items-end justify-between gap-2 border-b border-blue-100 pb-3">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <h2 className="text-base sm:text-xl font-extrabold text-blue-950 flex items-center gap-1.5 sm:gap-2 whitespace-nowrap">
                <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 flex-shrink-0" />
                <span>Recent Results</span>
              </h2>
              <span className="text-[11px] sm:text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-full whitespace-nowrap flex-shrink-0">
                {completedMatches.length} Results
              </span>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 flex-shrink-0">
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
