import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { BarChart3, Radio, ShieldCheck, Table } from 'lucide-react';
import ThemeToggleButton from '@/components/ThemeToggleButton';

export default function Navbar() {
  return (
    <nav className="bg-gradient-to-r from-blue-600 via-blue-700 to-blue-800 border-b border-blue-800 px-4 sm:px-6 py-3 sticky top-0 z-50 shadow-md">
      <div className="relative max-w-7xl mx-auto flex flex-col gap-3 md:flex-row md:items-center">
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

        <div className="flex items-center justify-between gap-0 text-[11px] font-semibold sm:gap-1 sm:text-[13px] md:order-2 md:ml-auto md:justify-end md:gap-2 md:text-sm">
          <Link
            href="/"
            className="flex flex-1 items-center justify-center gap-1 whitespace-nowrap text-white/90 hover:text-white px-1 sm:px-2 md:flex-none md:gap-1.5 md:px-3 py-1.5 rounded-lg hover:bg-blue-600 transition"
          >
            <Radio className="w-3 h-3 flex-shrink-0 sm:w-3.5 sm:h-3.5 md:w-4 md:h-4" />
            Live Matches
          </Link>
          <Link
            href="/teams"
            className="flex flex-1 items-center justify-center gap-1 whitespace-nowrap text-white/90 hover:text-white px-1 sm:px-2 md:flex-none md:gap-1.5 md:px-3 py-1.5 rounded-lg hover:bg-blue-600 transition"
          >
            <ShieldCheck className="w-3 h-3 flex-shrink-0 sm:w-3.5 sm:h-3.5 md:w-4 md:h-4" />
            Teams
          </Link>
          <Link
            href="/points-table"
            className="flex flex-1 items-center justify-center gap-1 whitespace-nowrap text-white/90 hover:text-white px-1 sm:px-2 md:flex-none md:gap-1.5 md:px-3 py-1.5 rounded-lg hover:bg-blue-600 transition"
          >
            <Table className="w-3 h-3 flex-shrink-0 sm:w-3.5 sm:h-3.5 md:w-4 md:h-4" />
            Points Table
          </Link>
          <Link
            href="/stats"
            className="flex flex-1 items-center justify-center gap-1 whitespace-nowrap text-white/90 hover:text-white px-1 sm:px-2 md:flex-none md:gap-1.5 md:px-3 py-1.5 rounded-lg hover:bg-blue-600 transition"
          >
            <BarChart3 className="w-3 h-3 flex-shrink-0 sm:w-3.5 sm:h-3.5 md:w-4 md:h-4" />
            Stats
          </Link>
        </div>
        <ThemeToggleButton className="absolute right-0 top-0 z-10 md:static md:order-3 md:ml-2" />
      </div>
    </nav>
  );
}
