'use client';

import React, { useEffect, useState } from 'react';
import { Trophy, RefreshCw, Info } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { Team, Match, Innings } from '@/types/cricket';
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
  nrrValue: number;
  recentForm: ('W' | 'L' | 'T' | 'NR')[];
}

function oversToDecimal(oversVal?: number | null): number {
  if (!oversVal || isNaN(Number(oversVal))) return 0;
  const num = Number(oversVal);
  const wholeOvers = Math.floor(num);
  const balls = Math.round((num % 1) * 10);
  return wholeOvers + balls / 6;
}

function safeTime(dateStr?: string | null): number {
  if (!dateStr) return 0;
  try {
    const t = new Date(dateStr).getTime();
    return isNaN(t) ? 0 : t;
  } catch {
    return 0;
  }
}

export default function PointsTablePage() {
  const [standings, setStandings] = useState<TeamStanding[]>([]);
  const [loading, setLoading] = useState(true);

  const calculateTable = async () => {
    setLoading(true);
    try {
      const [teamsRes, matchesRes, inningsRes] = await Promise.all([
        supabase.from('teams').select('*').order('name'),
        supabase.from('matches').select('*'),
        supabase.from('innings').select('*'),
      ]);

      const teams: Team[] = teamsRes.data || [];
      const matches: Match[] = matchesRes.data || [];
      const innings: Innings[] = (inningsRes.data as any) || [];

      // Concluded matches (completed, abandoned, or suspended)
      const finishedMatches = matches.filter(
        (m) => m.status === 'completed' || m.status === 'abandoned' || m.status === 'suspended'
      );

      const computedStandings: TeamStanding[] = teams.map((team) => {
        let played = 0;
        let won = 0;
        let lost = 0;
        let tied = 0;
        let nr = 0;
        let totalRunsScored = 0;
        let totalOversFaced = 0;
        let totalRunsConceded = 0;
        let totalOversBowled = 0;
        const recentForm: ('W' | 'L' | 'T' | 'NR')[] = [];

        // Filter and sort matches involving this team chronologically
        const teamMatches = finishedMatches
          .filter((m) => m.team_a_id === team.id || m.team_b_id === team.id)
          .sort((a, b) => safeTime(a.match_date) - safeTime(b.match_date));

        for (const m of teamMatches) {
          played += 1;
          const isWinner = m.winner_team_id === team.id;
          const isTied =
            m.status === 'completed' &&
            (!m.winner_team_id || m.win_margin?.toLowerCase().includes('tie'));
          const isAbandoned =
            m.status === 'abandoned' || (m.status === 'suspended' && !m.winner_team_id);

          if (isWinner) {
            won += 1;
            recentForm.push('W');
          } else if (isTied) {
            tied += 1;
            recentForm.push('T');
          } else if (isAbandoned) {
            nr += 1;
            recentForm.push('NR');
          } else if (m.winner_team_id) {
            lost += 1;
            recentForm.push('L');
          } else {
            nr += 1;
            recentForm.push('NR');
          }

          // NRR calculation for completed matches
          if (m.status === 'completed') {
            const matchInnings = innings.filter((inn) => inn.match_id === m.id);
            const batInning = matchInnings.find((inn) => inn.batting_team_id === team.id);
            const bowlInning = matchInnings.find((inn) => inn.bowling_team_id === team.id);

            const matchMaxWickets = m.max_wickets || 10;
            const matchTotalOvers = m.total_overs || 20;

            if (batInning) {
              totalRunsScored += batInning.total_runs || 0;
              // All-out rule: If team all-out, count full allocated overs quota
              if ((batInning.total_wickets || 0) >= matchMaxWickets) {
                totalOversFaced += matchTotalOvers;
              } else {
                totalOversFaced += oversToDecimal(batInning.total_overs_bowled);
              }
            }

            if (bowlInning) {
              totalRunsConceded += bowlInning.total_runs || 0;
              // All-out rule: If opponent all-out, count full allocated overs quota
              if ((bowlInning.total_wickets || 0) >= matchMaxWickets) {
                totalOversBowled += matchTotalOvers;
              } else {
                totalOversBowled += oversToDecimal(bowlInning.total_overs_bowled);
              }
            }
          }
        }

        const points = won * 2 + tied * 1 + nr * 1;

        let nrrVal = 0;
        if (totalOversFaced > 0 && totalOversBowled > 0) {
          const forRate = totalRunsScored / totalOversFaced;
          const againstRate = totalRunsConceded / totalOversBowled;
          const diff = forRate - againstRate;
          nrrVal = isNaN(diff) ? 0 : diff;
        } else if (totalOversFaced > 0) {
          const forRate = totalRunsScored / totalOversFaced;
          nrrVal = isNaN(forRate) ? 0 : forRate;
        }

        const nrrStr = (nrrVal >= 0 ? '+' : '') + nrrVal.toFixed(3);

        return {
          team,
          played,
          won,
          lost,
          tied,
          nr,
          points,
          nrr: nrrStr,
          nrrValue: nrrVal,
          recentForm: recentForm.slice(-5),
        };
      });

      // Sort by Points DESC -> NRR DESC -> Wins DESC -> Team Name ASC
      computedStandings.sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.nrrValue !== a.nrrValue) return b.nrrValue - a.nrrValue;
        if (b.won !== a.won) return b.won - a.won;
        return a.team.name.localeCompare(b.team.name);
      });

      setStandings(computedStandings);
    } catch (err) {
      console.error('Error calculating points table:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    calculateTable();

    // Realtime subscription for instant table updates
    const channel = supabase
      .channel('points-table-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, () => {
        calculateTable();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'innings' }, () => {
        calculateTable();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-blue-950 flex items-center gap-2">
            <Trophy className="w-6 h-6 text-blue-600" />
            Tournament Standings
          </h1>
          <p className="text-sm text-slate-600">
            CSSA Cricket Fiesta &apos;27 official points table & net run rates
          </p>
        </div>
        <button
          onClick={calculateTable}
          disabled={loading}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 shadow-sm transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Table
        </button>
      </div>

      <div className="bg-white border border-blue-100 rounded-3xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gradient-to-r from-blue-700 to-blue-800 text-xs uppercase text-white font-bold">
              <tr>
                <th className="py-4 px-4 sm:px-6 text-center w-12">Pos</th>
                <th className="py-4 px-4 sm:px-6">Team</th>
                <th className="py-4 px-2.5 sm:px-3 text-center" title="Matches Played">P</th>
                <th className="py-4 px-2.5 sm:px-3 text-center" title="Won">W</th>
                <th className="py-4 px-2.5 sm:px-3 text-center" title="Lost">L</th>
                <th className="py-4 px-2.5 sm:px-3 text-center" title="Tied">T</th>
                <th className="py-4 px-2.5 sm:px-3 text-center" title="No Result">NR</th>
                <th className="py-4 px-3 sm:px-4 text-center font-extrabold" title="Points">Pts</th>
                <th className="py-4 px-3 sm:px-4 text-center font-mono" title="Net Run Rate">NRR</th>
                <th className="py-4 px-4 text-center hidden md:table-cell" title="Recent Form">Recent Form</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-50">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-16 text-center text-slate-500">
                    <div className="flex flex-col items-center gap-2">
                      <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
                      <span>Calculating standings & run rates...</span>
                    </div>
                  </td>
                </tr>
              ) : standings.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-16 text-center text-slate-500">
                    No teams registered yet.
                  </td>
                </tr>
              ) : (
                standings.map((row, idx) => (
                  <tr
                    key={row.team.id}
                    className={`transition ${
                      idx < 4 ? 'bg-blue-50/30 hover:bg-blue-50/60' : 'hover:bg-slate-50/60'
                    }`}
                  >
                    {/* Position */}
                    <td className="py-3.5 px-4 sm:px-6 text-center font-mono font-black">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs ${
                          idx === 0
                            ? 'bg-amber-400 text-amber-950 font-bold'
                            : idx < 4
                            ? 'bg-blue-100 text-blue-900 font-bold'
                            : 'text-slate-500'
                        }`}
                      >
                        {idx + 1}
                      </span>
                    </td>

                    {/* Team */}
                    <td className="py-3.5 px-4 sm:px-6">
                      <div className="flex items-center gap-2.5 sm:gap-3">
                        <TeamLogo
                          name={row.team.name}
                          shortName={row.team.short_name}
                          logoUrl={row.team.logo_url}
                          size={32}
                        />
                        <div className="min-w-0">
                          <p className="font-extrabold text-blue-950 text-xs sm:text-sm truncate">
                            {row.team.name}
                          </p>
                          <span className="text-[11px] text-blue-600 font-mono font-semibold">
                            {row.team.short_name}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Stats */}
                    <td className="py-3.5 px-2.5 sm:px-3 text-center font-mono text-slate-800 font-bold text-xs sm:text-sm">
                      {row.played}
                    </td>
                    <td className="py-3.5 px-2.5 sm:px-3 text-center font-mono text-blue-700 font-black text-xs sm:text-sm">
                      {row.won}
                    </td>
                    <td className="py-3.5 px-2.5 sm:px-3 text-center font-mono text-slate-500 text-xs sm:text-sm">
                      {row.lost}
                    </td>
                    <td className="py-3.5 px-2.5 sm:px-3 text-center font-mono text-slate-500 text-xs sm:text-sm">
                      {row.tied}
                    </td>
                    <td className="py-3.5 px-2.5 sm:px-3 text-center font-mono text-slate-400 text-xs sm:text-sm">
                      {row.nr}
                    </td>

                    {/* Points */}
                    <td className="py-3.5 px-3 sm:px-4 text-center font-mono font-black text-blue-900 text-sm sm:text-base bg-blue-50/50">
                      {row.points}
                    </td>

                    {/* NRR */}
                    <td
                      className={`py-3.5 px-3 sm:px-4 text-center font-mono text-xs sm:text-sm font-bold ${
                        row.nrrValue > 0
                          ? 'text-green-700'
                          : row.nrrValue < 0
                          ? 'text-red-600'
                          : 'text-slate-500'
                      }`}
                    >
                      {row.nrr}
                    </td>

                    {/* Recent Form (W / L / T / NR) */}
                    <td className="py-3.5 px-4 text-center hidden md:table-cell">
                      <div className="flex items-center justify-center gap-1">
                        {row.recentForm.length === 0 ? (
                          <span className="text-slate-400 text-xs font-mono">-</span>
                        ) : (
                          row.recentForm.map((result, rIdx) => (
                            <span
                              key={rIdx}
                              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black font-mono text-white ${
                                result === 'W'
                                  ? 'bg-blue-600'
                                  : result === 'L'
                                  ? 'bg-slate-400'
                                  : 'bg-amber-500'
                              }`}
                              title={result === 'W' ? 'Won' : result === 'L' ? 'Lost' : 'Tie/No Result'}
                            >
                              {result}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Legend Footer */}
        <div className="bg-slate-50/80 px-4 sm:px-6 py-3 border-t border-blue-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-100 border border-blue-300 inline-block" />
              Positions 1-4: Playoff Qualification
            </span>
          </div>
          <div className="flex items-center gap-1 text-slate-400">
            <Info className="w-3.5 h-3.5" />
            <span>P = Played, W = Won, L = Lost, T = Tied, NR = No Result, Pts = Points (Win: 2, Tie/NR: 1), NRR = Net Run Rate</span>
          </div>
        </div>
      </div>
    </div>
  );
}
