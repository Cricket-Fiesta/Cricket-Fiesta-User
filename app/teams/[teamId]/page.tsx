'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Users } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { Team, Player } from '@/types/cricket';
import TeamLogo from '@/components/TeamLogo';
import PlayerAvatar from '@/components/PlayerAvatar';

export default function TeamSquadPage() {
  const params = useParams();
  const teamId = params.teamId as string;

  const [team, setTeam] = useState<Team | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadTeamData() {
      setLoading(true);
      const [teamRes, playersRes] = await Promise.all([
        supabase.from('teams').select('*').eq('id', teamId).single(),
        supabase.from('players').select('*').eq('team_id', teamId).order('created_at', { ascending: true }),
      ]);

      if (teamRes.data) setTeam(teamRes.data);
      if (playersRes.data) {
        const sorted = [...playersRes.data].sort(
          (a: Player, b: Player) => (a.jersey_number ?? 999) - (b.jersey_number ?? 999)
        );
        setPlayers(sorted);
      }
      setLoading(false);
    }

    if (teamId) {
      loadTeamData();
    }
  }, [teamId]);

  if (loading) {
    return <div className="text-center py-20 text-slate-500">Loading squad...</div>;
  }

  if (!team) {
    return (
      <div className="text-center py-20 text-slate-500">
        Team not found.
        <br />
        <Link href="/teams" className="text-blue-600 font-semibold hover:underline mt-2 inline-block">
          Back to all teams
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <Link
        href="/teams"
        className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-900"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Teams
      </Link>

      {/* Team Header Banner */}
      <div className="bg-gradient-to-r from-blue-800 via-blue-700 to-blue-600 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6 shadow-lg text-white">
        <TeamLogo
          name={team.name}
          shortName={team.short_name}
          logoUrl={team.logo_url}
          size={84}
          className="border-white ring-4 ring-blue-400/30"
        />
        <div className="text-center sm:text-left flex-1">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-1">
            <h1 className="text-3xl font-black text-white">{team.name}</h1>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-white text-blue-700 font-mono font-bold flex items-center gap-1">
              <span>{team.short_name}</span>
              {team.academic_year && (
                <span className="text-[11px] text-blue-900 font-sans font-semibold">
                  ({team.academic_year})
                </span>
              )}
            </span>
          </div>
          <p className="text-blue-100 text-sm">
            Official CSSA Cricket Squad • {players.length} Players
          </p>
        </div>
      </div>

      {/* Players Squad Grid */}
      <div className="space-y-4">
        <h2 className="text-xl font-extrabold text-blue-950 flex items-center gap-2">
          <Users className="w-5 h-5 text-blue-600" />
          Official Squad & Player Profiles
        </h2>

        {players.length === 0 ? (
          <div className="bg-white border border-blue-100 rounded-2xl p-8 text-center text-slate-500 shadow-sm">
            No players registered in this squad yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {players.map((player) => (
              <div
                key={player.id}
                className="bg-white border border-blue-100 rounded-2xl p-4 flex items-center gap-4 hover:border-blue-300 shadow-sm hover:shadow-md transition"
              >
                <PlayerAvatar
                  name={player.name}
                  photoUrl={player.photo_url}
                  size={52}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-bold text-blue-950 truncate text-sm">{player.name}</h4>
                    {player.is_captain && (
                      <span className="text-[10px] font-bold bg-blue-600 text-white px-1.5 py-0.5 rounded">
                        C
                      </span>
                    )}
                    {player.is_wicket_keeper && (
                      <span className="text-[10px] font-bold bg-blue-100 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded">
                        WK
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-blue-600 font-semibold">{player.role}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {player.batting_style}
                    {player.jersey_number ? ` • #${player.jersey_number}` : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
