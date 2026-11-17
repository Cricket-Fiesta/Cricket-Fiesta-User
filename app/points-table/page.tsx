'use client';

import React, { useEffect, useState } from 'react';
import { Table, Trophy, ShieldCheck } from 'lucide-react';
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
        // Mock / initial calculation for standings
        const initialStandings: TeamStanding[] = teams.map((team, idx) => ({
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
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Trophy className="w-6 h-6 text-amber-400" />
          Tournament Standings
        </h1>
        <p className="text-sm text-slate-400">Campus Cricket Fiesta points table and net run rates</p>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950/80 text-xs uppercase text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-4 px-6">Pos</th>
                <th className="py-4 px-6">Team</th>
                <th className="py-4 px-3 text-center">P</th>
                <th className="py-4 px-3 text-center">W</th>
                <th className="py-4 px-3 text-center">L</th>
                <th className="py-4 px-3 text-center">NR</th>
                <th className="py-4 px-4 text-center font-bold text-white">Pts</th>
                <th className="py-4 px-4 text-center font-mono">NRR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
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
                  <tr key={row.team.id} className="hover:bg-slate-800/40 transition">
                    <td className="py-4 px-6 font-mono text-slate-400 font-bold">{idx + 1}</td>
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <TeamLogo
                          name={row.team.name}
                          shortName={row.team.short_name}
                          logoUrl={row.team.logo_url}
                          size={32}
                        />
                        <div>
                          <p className="font-bold text-white">{row.team.name}</p>
                          <span className="text-xs text-slate-500">{row.team.short_name}</span>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-3 text-center font-mono text-slate-300">{row.played}</td>
                    <td className="py-4 px-3 text-center font-mono text-emerald-400 font-bold">{row.won}</td>
                    <td className="py-4 px-3 text-center font-mono text-red-400">{row.lost}</td>
                    <td className="py-4 px-3 text-center font-mono text-slate-400">{row.nr}</td>
                    <td className="py-4 px-4 text-center font-mono font-black text-amber-400 text-base">{row.points}</td>
                    <td className="py-4 px-4 text-center font-mono text-slate-400 text-xs">{row.nrr}</td>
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
