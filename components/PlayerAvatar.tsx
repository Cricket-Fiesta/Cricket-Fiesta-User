'use client';

import React, { useState } from 'react';

interface PlayerAvatarProps {
  name: string;
  photoUrl?: string | null;
  size?: number;
  className?: string;
}

export default function PlayerAvatar({
  name,
  photoUrl,
  size = 44,
  className = '',
}: PlayerAvatarProps) {
  const [imgError, setImgError] = useState(false);

  if (photoUrl && !imgError) {
    return (
      <div
        className={`relative overflow-hidden rounded-full border-2 border-blue-200 bg-white flex-shrink-0 shadow-sm ${className}`}
        style={{ width: size, height: size }}
      >
        <img
          src={photoUrl}
          alt={name}
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  const initials = name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      style={{ width: size, height: size }}
      className={`rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs flex-shrink-0 border-2 border-blue-200 ${className}`}
    >
      {initials || 'P'}
    </div>
  );
}
