'use client';

import React, { useState } from 'react';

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
  const [imgError, setImgError] = useState(false);

  if (logoUrl && !imgError) {
    return (
      <div
        className={`relative overflow-hidden rounded-full border-2 border-blue-200 bg-white flex-shrink-0 shadow-sm ${className}`}
        style={{ width: size, height: size }}
      >
        <img
          src={logoUrl}
          alt={name}
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className={`rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs uppercase shadow-sm flex-shrink-0 border-2 border-blue-200 ${className}`}
    >
      {shortName ? shortName.slice(0, 3) : 'TM'}
    </div>
  );
}
