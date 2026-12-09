'use client';

import React from 'react';
import { ScoreBurstEvent } from '@/lib/useScoreBurst';

interface ScoreBurstBadgeProps {
  burst: ScoreBurstEvent | null;
  size?: 'sm' | 'lg';
}

export default function ScoreBurstBadge({ burst, size = 'sm' }: ScoreBurstBadgeProps) {
  if (!burst) return null;

  const colorClasses =
    burst.type === '4'
      ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/45 ring-4 ring-emerald-400/35'
      : burst.type === '6'
      ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-lg shadow-violet-500/45 ring-4 ring-violet-400/35'
      : burst.type === 'W'
      ? 'bg-red-600 text-white shadow-lg shadow-red-600/45 ring-4 ring-red-400/35'
      : 'bg-sky-500 text-white shadow-lg shadow-sky-500/40 ring-4 ring-sky-300/35';

  const sizeClasses =
    size === 'lg'
      ? 'px-3.5 py-1 text-lg sm:text-xl'
      : 'px-2.5 py-0.5 text-sm sm:text-base';

  return (
    <div
      key={burst.id}
      className="pointer-events-none absolute -top-3 right-0 z-30 animate-score-burst"
    >
      <span
        className={`inline-flex items-center justify-center rounded-full font-black tracking-tight whitespace-nowrap ${colorClasses} ${sizeClasses}`}
      >
        {burst.label}
      </span>
    </div>
  );
}
