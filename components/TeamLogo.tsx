import React from 'react';
import Image from 'next/image';

interface TeamLogoProps {
  name: string;
  shortName: string;
  logoUrl?: string | null;
  size?: number;
  className?: string;
}

export default function TeamLogo({
  name,
  shortName,
  logoUrl,
  size = 48,
  className = '',
}: TeamLogoProps) {
  if (logoUrl) {
    return (
      <div
        className={`relative overflow-hidden rounded-full border border-slate-700 bg-slate-800 flex-shrink-0 shadow-md ${className}`}
        style={{ width: size, height: size }}
      >
        <Image
          src={logoUrl}
          alt={name}
          fill
          sizes={`${size}px`}
          className="object-cover"
        />
      </div>
    );
  }

  // Fallback badge
  return (
    <div
      style={{ width: size, height: size }}
      className={`rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs uppercase shadow flex-shrink-0 border border-blue-400 ${className}`}
    >
      {shortName ? shortName.slice(0, 3) : 'TM'}
    </div>
  );
}
