import React from 'react';
import Link from 'next/link';
import { Play, Calendar, CloudRain, Ban, Trophy } from 'lucide-react';
import { Match, Team } from '@/types/cricket';
import TeamLogo from './TeamLogo';

interface MatchCardProps {
  match: Match & { team_a?: Team; team_b?: Team };
}

export default function MatchCard({ match }: MatchCardProps) {
  const isLive = match.status === 'live';
  const isPaused = match.status === 'paused';
  const isSuspended = match.status === 'suspended' || match.status === 'abandoned';
  const isCompleted = match.status === 'completed';
  const inningsNum = match.current_innings || 1;

  return (
    <Link
      href={`/live/${match.id}`}
      className={`block bg-white border rounded-2xl p-5 transition hover:scale-[1.01] shadow-sm hover:shadow-md ${
        isLive || isPaused
          ? 'border-blue-500 ring-1 ring-blue-100'
          : 'border-blue-100 hover:border-blue-300'
      }`}
    >
      <div className="flex items-center justify-between pb-3 border-b border-blue-100 mb-4 gap-2">
        <span className="text-xs text-slate-500 font-medium truncate">
          {match.venue || 'Campus Stadium'} • {match.total_overs} Overs
        </span>

        {isPaused ? (
          <span className="text-xs font-bold text-blue-800 bg-blue-100 border border-blue-300 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap">
            <CloudRain className="w-3 h-3" />
            {match.status_note || 'Rain Delay'}
          </span>
        ) : isSuspended ? (
          <span className="text-xs font-bold text-slate-700 bg-slate-100 border border-slate-300 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap">
            <Ban className="w-3 h-3" />
            Suspended
          </span>
        ) : isCompleted ? (
          <span className="text-xs font-bold text-white bg-blue-800 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap">
            <Trophy className="w-3 h-3" />
            Completed
          </span>
        ) : !isLive ? (
          <span className="text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full capitalize flex items-center gap-1 whitespace-nowrap">
            <Calendar className="w-3 h-3" />
            {match.status}
          </span>
        ) : null}
      </div>

      <div className="space-y-4">
        {/* Team A */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <TeamLogo
              name={match.team_a?.name || 'Team A'}
              shortName={match.team_a?.short_name || 'A'}
              logoUrl={match.team_a?.logo_url}
              size={40}
            />
            <div>
              <p className="font-bold text-blue-950 text-sm">{match.team_a?.name}</p>
              <span className="text-xs text-blue-600 font-mono font-semibold">
                {match.team_a?.short_name}
              </span>
            </div>
          </div>
          <div className="text-right">
            {isLive && inningsNum === 1 ? (
              <>
                <span className="text-sm font-bold text-blue-900 block">Innings 1</span>
                <div className="relative w-16 h-1.5 bg-green-100 rounded-full overflow-hidden ml-auto mt-1">
                  <div className="absolute top-0 bottom-0 bg-gradient-to-r from-green-500 via-green-400 to-green-600 rounded-full animate-live-bar shadow-sm shadow-green-400/50" />
                </div>
              </>
            ) : isLive && inningsNum === 2 ? (
              <span className="text-xs font-semibold text-slate-500">1st Inn Done</span>
            ) : isPaused && inningsNum === 1 ? (
              <span className="text-xs font-bold text-blue-700">Paused</span>
            ) : (
              <span className="text-sm font-bold text-slate-400">-</span>
            )}
          </div>
        </div>

        {/* Team B */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <TeamLogo
              name={match.team_b?.name || 'Team B'}
              shortName={match.team_b?.short_name || 'B'}
              logoUrl={match.team_b?.logo_url}
              size={40}
            />
            <div>
              <p className="font-bold text-blue-950 text-sm">{match.team_b?.name}</p>
              <span className="text-xs text-blue-600 font-mono font-semibold">
                {match.team_b?.short_name}
              </span>
            </div>
          </div>
          <div className="text-right">
            {isLive && inningsNum === 2 ? (
              <>
                <span className="text-sm font-bold text-blue-900 block">Innings 2</span>
                <div className="relative w-16 h-1.5 bg-green-100 rounded-full overflow-hidden ml-auto mt-1">
                  <div className="absolute top-0 bottom-0 bg-gradient-to-r from-green-500 via-green-400 to-green-600 rounded-full animate-live-bar shadow-sm shadow-green-400/50" />
                </div>
              </>
            ) : isLive && inningsNum === 1 ? (
              <span className="text-xs font-semibold text-slate-500">Yet to bat</span>
            ) : isPaused && inningsNum === 2 ? (
              <span className="text-xs font-bold text-blue-700">Paused</span>
            ) : (
              <span className="text-sm font-bold text-slate-400">-</span>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-blue-50 flex items-center justify-between text-xs gap-2">
        {isCompleted && match.win_margin ? (
          <span className="text-blue-800 font-extrabold truncate">{match.win_margin}</span>
        ) : isSuspended ? (
          <span className="text-slate-600 font-bold truncate">
            {match.status_note || match.win_margin || 'Match Suspended'}
          </span>
        ) : isPaused ? (
          <span className="text-blue-700 font-bold truncate">
            Play Paused — {match.status_note || 'Rain Delay'}
          </span>
        ) : (
          <span className="text-blue-600 font-bold flex items-center gap-1">
            <Play className="w-3 h-3 fill-blue-600" />
            View live scorecard
          </span>
        )}
        <span className="text-slate-400 font-mono whitespace-nowrap">Scorecard</span>
      </div>
    </Link>
  );
}
