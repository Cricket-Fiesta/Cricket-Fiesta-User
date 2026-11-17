import React from 'react';
import Link from 'next/link';
import { Radio, ShieldCheck, Trophy, Table } from 'lucide-react';

export default function Navbar() {
  return (
    <nav className="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 px-4 sm:px-6 py-3.5 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="bg-emerald-500 text-slate-950 p-2 rounded-xl font-black">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-black text-white tracking-wide flex items-center gap-2">
              Cricket Fiesta <span className="inline-flex items-center gap-1 text-[10px] uppercase font-bold text-red-400 bg-red-950/80 border border-red-800 px-1.5 py-0.5 rounded-full"><span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping"></span>Live</span>
            </h1>
            <p className="text-[11px] text-slate-400">Campus Cricket Tournament</p>
          </div>
        </Link>

        <div className="flex items-center gap-2 sm:gap-4 text-xs sm:text-sm font-semibold">
          <Link
            href="/"
            className="flex items-center gap-1.5 text-slate-300 hover:text-white px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-slate-800 transition"
          >
            <Radio className="w-4 h-4 text-emerald-400" />
            Live Matches
          </Link>
          <Link
            href="/teams"
            className="flex items-center gap-1.5 text-slate-300 hover:text-white px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-slate-800 transition"
          >
            <ShieldCheck className="w-4 h-4 text-blue-400" />
            Teams
          </Link>
          <Link
            href="/points-table"
            className="flex items-center gap-1.5 text-slate-300 hover:text-white px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-slate-800 transition"
          >
            <Table className="w-4 h-4 text-amber-400" />
            Points Table
          </Link>
        </div>
      </div>
    </nav>
  );
}
