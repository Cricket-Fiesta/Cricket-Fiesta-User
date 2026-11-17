'use client';

import React, { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { Team } from '@/types/cricket';
import TeamLogo from '@/components/TeamLogo';

interface TeamStanding {
  team: Team;
  played: number;
  won: number;
  lost: number;
  tied: number;
  nr: number;
  points: number;
  nrr: string;
}

export default function PointsTablePage() {
  const [standings, setStandings] = useState<TeamStanding[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadTable() {
      setLoading(true);
      const { data: teams } = await supabase.from('teams').select('*').order('name');

      if (teams) {
        const initialStandings: TeamStanding[] = teams.map((team) => ({
          team,
          played: 0,
          won: 0,
          lost: 0,
          tied: 0,
          nr: 0,
          points: 0,
          nrr: '+0.000',
        }));
        setStandings(initialStandings);
      }
      setLoading(false);
    }

    loadTable();
  }, []);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-blue-950 flex items-center gap-2">
          <Trophy className="w-6 h-6 text-blue-600" />
          Tournament Standings
        </h1>
        <p className="text-sm text-slate-600">CSSA Cricket Tournament points table and net run rates</p>
      </div>

      <div className="bg-white border border-blue-100 rounded-3xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-blue-700 text-xs uppercase text-white">
              <tr>
                <th className="py-4 px-6">Pos</th>
                <th className="py-4 px-6">Team</th>
                <th className="py-4 px-3 text-center">P</th>
                <th className="py-4 px-3 text-center">W</th>
                <th className="py-4 px-3 text-center">L</th>
                <th className="py-4 px-3 text-center">NR</th>
                <th className="py-4 px-4 text-center font-bold">Pts</th>
                <th className="py-4 px-4 text-center font-mono">NRR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    Loading points table...
                  </td>
                </tr>
              ) : standings.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    No teams registered yet.
                  </td>
                </tr>
              ) : (
                standings.map((row, idx) => (
                  <tr key={row.team.id} className="hover:bg-blue-50/50 transition">
                    <td className="py-4 px-6 font-mono text-blue-700 font-bold">{idx + 1}</td>
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <TeamLogo
                          name={row.team.name}
                          shortName={row.team.short_name}
                          logoUrl={row.team.logo_url}
                          size={32}
                        />
                        <div>
                          <p className="font-bold text-blue-950">{row.team.name}</p>
                          <span className="text-xs text-blue-600 font-mono">{row.team.short_name}</span>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-3 text-center font-mono text-slate-700">{row.played}</td>
                    <td className="py-4 px-3 text-center font-mono text-blue-700 font-bold">{row.won}</td>
                    <td className="py-4 px-3 text-center font-mono text-slate-500">{row.lost}</td>
                    <td className="py-4 px-3 text-center font-mono text-slate-400">{row.nr}</td>
                    <td className="py-4 px-4 text-center font-mono font-black text-blue-700 text-base">{row.points}</td>
                    <td className="py-4 px-4 text-center font-mono text-slate-500 text-xs">{row.nrr}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
