'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import CricketLoader from '@/components/CricketLoader';

export default function InitialPageLoader() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 750);
    return () => window.clearTimeout(timer);
  }, []);

  if (pathname.startsWith('/live/')) return null;

  return (
    <div
      className={`cricket-loader-overlay transition-opacity duration-300 ${
        visible ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
      role="status"
      aria-label="Loading Cricket Fiesta"
      aria-hidden={!visible}
    >
      <CricketLoader />
    </div>
  );
}
