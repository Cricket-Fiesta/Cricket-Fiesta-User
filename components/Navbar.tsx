import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { BarChart3, Radio, ShieldCheck, Table } from 'lucide-react';

export default function Navbar() {
  return (
    <nav className="bg-gradient-to-r from-blue-600 via-blue-700 to-blue-800 border-b border-blue-800 px-4 sm:px-6 py-3 sticky top-0 z-50 shadow-md">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="relative w-14 h-12 flex-shrink-0">
            <Image
              src="/logo.png?v=2"
              alt="CSSA Cricket Fiesta Logo"
              fill
              sizes="56px"
              unoptimized
              className="object-contain drop-shadow-sm"
              priority
            />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-wide leading-tight flex items-baseline">
              <span>Cricket Fiesta</span>
              <span className="inline-block animate-year-loop text-blue-100">&apos;27</span>
            </h1>
            <p className="text-xs text-blue-100">CSSA Cricket Tournament</p>
          </div>
        </Link>

        <div className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm font-semibold">
          <Link
            href="/"
            className="flex items-center gap-1.5 text-white/90 hover:text-white px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-blue-600 transition"
          >
            <Radio className="w-4 h-4" />
            Live Matches
          </Link>
          <Link
            href="/teams"
            className="flex items-center gap-1.5 text-white/90 hover:text-white px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-blue-600 transition"
          >
            <ShieldCheck className="w-4 h-4" />
            Teams
          </Link>
          <Link
            href="/points-table"
            className="flex items-center gap-1.5 text-white/90 hover:text-white px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-blue-600 transition"
          >
            <Table className="w-4 h-4" />
            Points Table
          </Link>
          <Link
            href="/stats"
            className="flex items-center gap-1.5 text-white/90 hover:text-white px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-blue-600 transition"
          >
            <BarChart3 className="w-4 h-4" />
            Stats
          </Link>
        </div>
      </div>
    </nav>
  );
}
