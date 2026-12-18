'use client';

import React from 'react';
import Link from 'next/link';
import { Play, Calendar, CloudRain, Ban, Trophy, Clock3 } from 'lucide-react';
import { Match, Team, ScorecardSummary, Innings } from '@/types/cricket';
import { getMatchBallsPerOver, getMatchDlsState, getMatchMaxWickets, parseMatchRules } from '@/lib/matchRules';
import { calculateDlsParScore } from '@/lib/dls';
import { useScoreBurst } from '@/lib/useScoreBurst';
import ScoreBurstBadge from './ScoreBurstBadge';
import TeamLogo from './TeamLogo';

interface MatchCardProps {
  match: Match & { team_a?: Team | null; team_b?: Team | null };
  scorecard?: ScorecardSummary | null;
  firstInnings?: Innings | null;
  compact?: boolean;
}

function extractSlotName(statusNote: string | null | undefined, slot: 'A' | 'B'): string {
  const clean = parseMatchRules(statusNote).cleanNote;
  if (!clean) return slot === 'A' ? 'TBD (To Be Decided)' : 'TBD (To Be Decided)';
  if (clean.includes('[') && clean.includes(']')) {
    const inside = clean.split('[')[1].split(']')[0];
    if (inside.includes(' vs ')) {
      const parts = inside.split(' vs ');
      if (slot === 'A') return parts[0].replace('TBD:', '').trim();
      if (slot === 'B') return parts[1].replace('TBD:', '').trim();
    }
  }
  return slot === 'A' ? 'TBD (Winner Match A)' : 'TBD (Winner Match B)';
}

function formatCardDate(dateStr?: string | null): string {
  if (!dateStr) return 'Match Scheduled';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 'Match Scheduled';
    return d.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Match Scheduled';
  }
}

function MatchCountdown({ matchDate }: { matchDate?: string | null }) {
  const targetTime = matchDate ? Date.parse(matchDate) : NaN;
  const [now, setNow] = React.useState(Date.now());
  const isCountingDown = Number.isFinite(targetTime) && targetTime > now;

  React.useEffect(() => {
    if (!Number.isFinite(targetTime) || targetTime <= Date.now()) return;

    const timer = window.setInterval(() => {
      const currentTime = Date.now();
      setNow(currentTime);
      if (currentTime >= targetTime) window.clearInterval(timer);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [targetTime]);

  if (!isCountingDown) {
    return (
      <span className="text-slate-500 font-medium flex items-center gap-1.5 truncate">
        <Calendar className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
        {formatCardDate(matchDate)}
      </span>
    );
  }

  const secondsLeft = Math.ceil((targetTime - now) / 1000);
  const days = Math.floor(secondsLeft / 86_400);
  const hours = Math.floor((secondsLeft % 86_400) / 3_600);
  const minutes = Math.floor((secondsLeft % 3_600) / 60);
  const seconds = secondsLeft % 60;
  const timeLeft = days > 0
    ? `${days}d ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  return (
    <span className="text-blue-700 font-bold flex items-center gap-1.5 truncate tabular-nums">
      <Clock3 className="w-3.5 h-3.5 flex-shrink-0" />
      <span>Starts in {timeLeft}</span>
    </span>
  );
}

export default function MatchCard({
  match,
  scorecard,
  firstInnings,
  compact = false,
}: MatchCardProps) {
  const isLive = match.status === 'live';
  const isPaused = match.status === 'paused';
  const isSuspended = match.status === 'suspended' || match.status === 'abandoned';
  const isCompleted = match.status === 'completed';
  const isUpcoming = match.status === 'upcoming';
  const inningsNum = scorecard?.current_innings || match.current_innings || 1;
  const isCompact = compact || isUpcoming;

  const activeBattingTeamId =
    scorecard?.batting_team_id || (inningsNum === 1 ? match.team_a_id : match.team_b_id);
  const liveRuns = scorecard?.runs ?? 0;
  const liveWickets = scorecard?.wickets ?? 0;
  const scoreBurst = useScoreBurst(isLive ? scorecard : null);
  const dlsState = getMatchDlsState(match);
  const cardDlsPar =
    dlsState?.enabled && (isLive || isPaused) && inningsNum === 2 && firstInnings && scorecard
      ? calculateDlsParScore({
          team1Runs: firstInnings.total_runs,
          currentOvers: scorecard.overs,
          currentWickets: scorecard.wickets,
          currentTotalOvers: match.total_overs || 20,
          originalOvers: dlsState.originalOvers || match.total_overs || 20,
          ballsPerOver: getMatchBallsPerOver(match),
          maxWickets: getMatchMaxWickets(match),
          inn1Resources: dlsState.inn1Resources,
          inn2Resources: dlsState.inn2Resources,
        })
      : null;

  const renderTeamStatus = (teamId: string | undefined) => {
    if (isCompleted) {
      return <span className="text-xs sm:text-sm font-bold text-slate-400">-</span>;
    }
    if (!isLive && !isPaused) return null;

    const isCurrentlyBatting = Boolean(teamId && activeBattingTeamId === teamId);

    if (isLive && isCurrentlyBatting) {
      return (
        <div className="relative inline-block">
          <ScoreBurstBadge burst={scoreBurst} size="sm" />
          <div className="flex items-center justify-end gap-1.5">
            <span className="text-[11px] sm:text-xs font-mono font-extrabold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded-md leading-none">
              ({liveRuns}/{liveWickets})
            </span>
            <span className="text-xs sm:text-sm font-bold text-blue-900">
              Innings {inningsNum}
            </span>
          </div>
          <div className="relative w-14 sm:w-16 h-1.5 bg-green-100 rounded-full overflow-hidden ml-auto mt-1">
            <div className="absolute top-0 bottom-0 bg-gradient-to-r from-green-500 via-green-400 to-green-600 rounded-full animate-live-bar shadow-sm shadow-green-400/50" />
          </div>
        </div>
      );
    }

    if (isPaused && isCurrentlyBatting) {
      return (
        <div className="flex items-center justify-end gap-1.5">
          <span className="text-[11px] font-mono font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded-md leading-none">
            ({liveRuns}/{liveWickets})
          </span>
          <span className="text-xs font-bold text-blue-700">Paused</span>
        </div>
      );
    }

    if (inningsNum === 2) {
      const hasFirstInn = Boolean(firstInnings && (!teamId || firstInnings.batting_team_id === teamId));
      return (
        <div className="flex items-center justify-end gap-1">
          {hasFirstInn && firstInnings && (
            <span className="text-[11px] font-mono font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded-md leading-none">
              ({firstInnings.total_runs}/{firstInnings.total_wickets})
            </span>
          )}
          <span className="text-xs font-semibold text-slate-500">1st Inn Done</span>
        </div>
      );
    }

    return <span className="text-xs font-semibold text-slate-500">Yet to bat</span>;
  };

  return (
    <Link
      href={`/live/${match.id}`}
      className={`block bg-white border rounded-xl sm:rounded-2xl transition hover:scale-[1.01] shadow-sm hover:shadow-md ${
        isCompact ? 'p-3.5 sm:p-4' : 'p-5'
      } ${
        isLive || isPaused
          ? 'border-blue-500 ring-1 ring-blue-100'
          : 'border-blue-100 hover:border-blue-300'
      }`}
    >
      <div
        className={`flex items-center justify-between border-b border-blue-100 gap-2 ${
          isCompact ? 'pb-2 mb-2.5' : 'pb-3 mb-4'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0 truncate">
          <span className="text-[11px] sm:text-xs text-blue-950 font-extrabold tracking-wide flex-shrink-0">
            Match #{match.match_number ?? 1}
          </span>
          {dlsState?.enabled && (
            <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded-full bg-blue-600 text-white flex-shrink-0">
              DLS
            </span>
          )}
          {parseMatchRules(match.status_note).cleanNote && (
            <span className="text-[10px] sm:text-[11px] font-bold text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200 truncate">
              {parseMatchRules(match.status_note).cleanNote!.split(' • ')[0]}
            </span>
          )}
        </div>

        {isPaused ? (
          <span className="text-[10px] sm:text-xs font-bold text-blue-800 bg-blue-100 border border-blue-300 px-2 py-0.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap">
            <CloudRain className="w-3 h-3" />
            {parseMatchRules(match.status_note).cleanNote || 'Rain Delay'}
          </span>
        ) : isSuspended ? (
          <span className="text-[10px] sm:text-xs font-bold text-slate-700 bg-slate-100 border border-slate-300 px-2 py-0.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap">
            <Ban className="w-3 h-3" />
            Suspended
          </span>
        ) : isCompleted ? (
          <span className="text-[10px] sm:text-xs font-bold text-white bg-blue-800 px-2 py-0.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap">
            <Trophy className="w-3 h-3" />
            Completed
          </span>
        ) : isLive ? (
          <span className="text-[10px] sm:text-xs font-bold text-white bg-red-600 px-2 py-0.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap shadow-sm shadow-red-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
            LIVE
          </span>
        ) : (
          <span className="text-[10px] sm:text-xs font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full capitalize flex items-center gap-1 whitespace-nowrap">
            <Calendar className="w-3 h-3" />
            Upcoming
          </span>
        )}
      </div>

      <div className={isCompact ? 'space-y-2.5' : 'space-y-4'}>
        {/* Team A */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            {match.team_a ? (
              <TeamLogo
                name={match.team_a.name}
                shortName={match.team_a.short_name}
                logoUrl={match.team_a.logo_url}
                size={isCompact ? 32 : 40}
              />
            ) : (
              <div
                className={`rounded-xl bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center font-black text-xs flex-shrink-0 shadow-inner ${
                  isCompact ? 'w-8 h-8' : 'w-10 h-10'
                }`}
              >
                TBD
              </div>
            )}
            <div className="min-w-0">
              <p
                className={`font-bold truncate ${
                  match.team_a ? 'text-blue-950' : 'text-amber-900 font-extrabold'
                } ${isCompact ? 'text-xs sm:text-sm' : 'text-sm'}`}
              >
                {match.team_a?.name || extractSlotName(match.status_note, 'A')}
              </p>
              {match.team_a ? (
                <span className="text-[11px] text-blue-600 font-mono font-semibold flex items-center gap-1">
                  <span>{match.team_a.short_name}</span>
                  {match.team_a.academic_year && (
                    <span className="text-[10px] text-slate-500 font-sans font-normal">
                      ({match.team_a.academic_year})
                    </span>
                  )}
                </span>
              ) : (
                <span className="text-[10px] text-amber-700 font-semibold flex items-center gap-1">
                  <span className="bg-amber-100 text-amber-900 px-1 rounded text-[9px] font-bold">TBD</span>
                  <span className="text-slate-500 font-normal">Playoff Slot</span>
                </span>
              )}
            </div>
          </div>
          <div className="text-right flex-shrink-0">
            {renderTeamStatus(match.team_a?.id || match.team_a_id)}
          </div>
        </div>

        {/* Team B */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            {match.team_b ? (
              <TeamLogo
                name={match.team_b.name}
                shortName={match.team_b.short_name}
                logoUrl={match.team_b.logo_url}
                size={isCompact ? 32 : 40}
              />
            ) : (
              <div
                className={`rounded-xl bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center font-black text-xs flex-shrink-0 shadow-inner ${
                  isCompact ? 'w-8 h-8' : 'w-10 h-10'
                }`}
              >
                TBD
              </div>
            )}
            <div className="min-w-0">
              <p
                className={`font-bold truncate ${
                  match.team_b ? 'text-blue-950' : 'text-amber-900 font-extrabold'
                } ${isCompact ? 'text-xs sm:text-sm' : 'text-sm'}`}
              >
                {match.team_b?.name || extractSlotName(match.status_note, 'B')}
              </p>
              {match.team_b ? (
                <span className="text-[11px] text-blue-600 font-mono font-semibold flex items-center gap-1">
                  <span>{match.team_b.short_name}</span>
                  {match.team_b.academic_year && (
                    <span className="text-[10px] text-slate-500 font-sans font-normal">
                      ({match.team_b.academic_year})
                    </span>
                  )}
                </span>
              ) : (
                <span className="text-[10px] text-amber-700 font-semibold flex items-center gap-1">
                  <span className="bg-amber-100 text-amber-900 px-1 rounded text-[9px] font-bold">TBD</span>
                  <span className="text-slate-500 font-normal">Playoff Slot</span>
                </span>
              )}
            </div>
          </div>
          <div className="text-right flex-shrink-0">
            {renderTeamStatus(match.team_b?.id || match.team_b_id)}
          </div>
        </div>
      </div>

      <div
        className={`border-t border-blue-50 flex items-center justify-between gap-2 ${
          isCompact ? 'mt-2.5 pt-2 text-[11px]' : 'mt-4 pt-3 text-xs'
        }`}
      >
        {isCompleted && match.win_margin ? (
          <span className="text-blue-800 font-extrabold truncate">{match.win_margin}</span>
        ) : isSuspended ? (
          <span className="text-slate-600 font-bold truncate">
            {parseMatchRules(match.status_note).cleanNote || match.win_margin || 'Match Suspended'}
          </span>
        ) : isPaused ? (
          <span className="text-blue-700 font-bold truncate">
            {cardDlsPar
              ? `${parseMatchRules(match.status_note).cleanNote || 'Rain Delay'} • DLS Par: ${cardDlsPar.parScore}`
              : `Play Paused — ${parseMatchRules(match.status_note).cleanNote || 'Rain Delay'}`}
          </span>
        ) : isLive ? (
          <span className="text-blue-600 font-bold flex items-center gap-1.5 truncate">
            <Play className="w-3 h-3 fill-blue-600 flex-shrink-0" />
            <span>
              {cardDlsPar ? `View live • DLS Par ${cardDlsPar.parScore}` : 'View live scorecard'}
            </span>
          </span>
        ) : isUpcoming ? (
          <MatchCountdown matchDate={match.match_date} />
        ) : (
          <span className="text-slate-500 font-medium flex items-center gap-1.5 truncate">
            <Calendar className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
            {formatCardDate(match.match_date)}
          </span>
        )}
        <span className="text-slate-400 font-mono whitespace-nowrap">
          {isLive ? 'Scorecard' : isCompleted ? 'Result' : 'Scheduled'}
        </span>
      </div>
    </Link>
  );
}
