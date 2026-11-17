import React from 'react';
import Link from 'next/link';
import { Play, Radio, Calendar } from 'lucide-react';
import { Match, Team } from '@/types/cricket';
import TeamLogo from './TeamLogo';

interface MatchCardProps {
  match: Match & { team_a?: Team; team_b?: Team };
}

export default function MatchCard({ match }: MatchCardProps) {
  const isLive = match.status === 'live';

  return (
    <Link
      href={`/live/${match.id}`}
      className={`block bg-slate-900 border rounded-2xl p-5 transition hover:scale-[1.01] ${
        isLive
          ? 'border-red-500/40 shadow-xl shadow-red-950/20 bg-gradient-to-br from-slate-900 via-slate-900 to-red-950/20'
          : 'border-slate-800 hover:border-slate-700'
      }`}
    >
      <div className="flex items-center justify-between pb-3 border-b border-slate-800/80 mb-4">
        <span className="text-xs text-slate-400 font-medium">
          {match.venue || 'Campus Stadium'} • {match.total_overs} Overs
        </span>
        {isLive ? (
          <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-red-400 bg-red-950/80 border border-red-800 px-2 py-0.5 rounded-full">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
            LIVE
          </span>
        ) : (
          <span className="text-xs font-semibold text-slate-400 capitalize flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            {match.status}
          </span>
        )}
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
              <p className="font-bold text-white text-sm">{match.team_a?.name}</p>
              <span className="text-xs text-slate-400">{match.team_a?.short_name}</span>
            </div>
          </div>
          <div className="text-right">
            <span className="text-lg font-black text-slate-200">
              {isLive ? 'Innings 1' : '-'}
            </span>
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
              <p className="font-bold text-white text-sm">{match.team_b?.name}</p>
              <span className="text-xs text-slate-400">{match.team_b?.short_name}</span>
            </div>
          </div>
          <div className="text-right">
            <span className="text-lg font-black text-slate-200">
              {isLive ? 'Yet to bat' : '-'}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
        <span className="text-emerald-400 font-semibold flex items-center gap-1">
          <Play className="w-3 h-3 fill-emerald-400" />
          Click to view live scorecard
        </span>
        <span className="text-slate-500 font-mono">Ball-by-ball updates</span>
      </div>
    </Link>
  );
}
