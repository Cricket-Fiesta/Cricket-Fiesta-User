import React from 'react';
import Image from 'next/image';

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
  if (photoUrl) {
    return (
      <div
        className={`relative overflow-hidden rounded-full border border-slate-700 bg-slate-800 flex-shrink-0 shadow ${className}`}
        style={{ width: size, height: size }}
      >
        <Image
          src={photoUrl}
          alt={name}
          fill
          sizes={`${size}px`}
          className="object-cover"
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
      className={`rounded-full bg-slate-700 text-slate-200 font-semibold flex items-center justify-center text-xs flex-shrink-0 border border-slate-600 ${className}`}
    >
      {initials || 'P'}
    </div>
  );
}
