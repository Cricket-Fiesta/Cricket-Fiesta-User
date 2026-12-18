import type { Metadata } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';
import InitialPageLoader from '@/components/InitialPageLoader';
import RainDelayTheme from '@/components/RainDelayTheme';

export const metadata: Metadata = {
  title: 'CSSA Cricket Fiesta - Live Scores & Tournament Hub',
  description: 'Real-time ball-by-ball cricket scores, team squads, logos, and points table',
  icons: {
    icon: '/logo.png',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-[#f5f9ff] text-blue-950 min-h-screen flex flex-col">
        <InitialPageLoader />
        <RainDelayTheme />
        <Navbar />
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </main>
        <footer className="border-t border-blue-100 bg-white/70 backdrop-blur-sm py-4 mt-8">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center text-xs font-semibold text-slate-500">
            Powered by <span className="font-extrabold text-blue-900">CSSA</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
