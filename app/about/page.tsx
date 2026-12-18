'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowDown, ChevronLeft, ChevronRight } from 'lucide-react';

const fiestaMoments = [
  {
    src: '/about/cricket-fiesta-26-trophies.png',
    alt: 'Cricket Fiesta ’26 tournament trophies',
    caption: 'The Cricket Fiesta ’26 trophies',
  },
  {
    src: '/about/cricket-fiesta-26-team-men.png',
    alt: 'A team celebrating with their trophy at Cricket Fiesta ’26',
    caption: 'A team moment with the trophy',
  },
  {
    src: '/about/cricket-fiesta-26-team-women.png',
    alt: 'A team celebrating with their trophy at Cricket Fiesta ’26',
    caption: 'Celebrating together',
  },
  {
    src: '/about/cricket-fiesta-26-community.png',
    alt: 'A large group gathered together at Cricket Fiesta ’26',
    caption: 'The Cricket Fiesta community',
  },
];

export default function AboutPage() {
  const momentsScrollRef = useRef<HTMLDivElement>(null);
  const [blurEdges, setBlurEdges] = useState({ left: false, right: false });

  const updateBlurEdges = useCallback(() => {
    const element = momentsScrollRef.current;
    if (!element) return;

    const nextEdges = {
      left: element.scrollLeft > 2,
      right: element.scrollLeft + element.clientWidth < element.scrollWidth - 2,
    };

    setBlurEdges((current) =>
      current.left === nextEdges.left && current.right === nextEdges.right ? current : nextEdges
    );
  }, []);

  const scrollMoments = (direction: 'left' | 'right') => {
    momentsScrollRef.current?.scrollBy({
      left: direction === 'left' ? -400 : 400,
      behavior: 'smooth',
    });
  };

  useEffect(() => {
    updateBlurEdges();
    window.addEventListener('resize', updateBlurEdges);
    return () => window.removeEventListener('resize', updateBlurEdges);
  }, [updateBlurEdges]);

  return (
    <div className="mx-auto max-w-6xl space-y-12 sm:space-y-16">
      <section className="relative isolate overflow-hidden rounded-[2rem] bg-gradient-to-br from-slate-950 via-blue-950 to-cyan-900 px-6 py-10 text-white shadow-xl shadow-blue-950/15 sm:px-10 sm:py-14 lg:px-14">
        <div className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-cyan-300/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-blue-400/10 blur-3xl" />
        <div className="relative max-w-3xl">
          <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.22em] text-cyan-200 sm:text-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" />
            CSSA Cricket Fiesta &apos;26
          </p>
          <h1 className="mt-6 text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl">
            Cricket brings
            <span className="block text-cyan-300">us together.</span>
          </h1>
          <p className="mt-5 max-w-2xl text-sm leading-6 text-blue-100 sm:text-base sm:leading-7">
            A celebration of cricket, teamwork, and community. Meet the spirit of Fiesta &apos;26
            through the teams, the trophies, and the moments worth remembering.
          </p>
          <Link
            href="#fiesta-moments"
            onClick={(event) => {
              event.preventDefault();
              document.getElementById('fiesta-moments')?.scrollIntoView({
                behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                  ? 'instant'
                  : 'smooth',
                block: 'start',
              });
            }}
            className="mt-7 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/20"
          >
            Explore the moments
            <ArrowDown className="h-4 w-4" />
          </Link>
        </div>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2 right-7 hidden select-none text-[9rem] font-black leading-none text-white/[0.04] lg:block"
        >
          &apos;26
        </span>
      </section>

      <section className="grid gap-5 border-y border-blue-100 py-8 sm:py-10 md:grid-cols-[0.8fr_1.2fr] md:gap-12">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-blue-600">
            About the tournament
          </p>
          <h2 className="mt-3 text-2xl font-black leading-tight text-blue-950 sm:text-3xl">
            Competition on the field. Connection beyond it.
          </h2>
        </div>
        <div className="space-y-4 text-sm leading-7 text-slate-600 sm:text-base">
          <p>
            CSSA Cricket Fiesta is about more than the score. It brings players and supporters
            together through the excitement of the game and the shared experience around it.
          </p>
          <p>
            These are a few glimpses of Fiesta &apos;26—from the trophies that marked the occasion
            to the people who made it memorable.
          </p>
        </div>
      </section>

      <section id="fiesta-moments" className="space-y-4 scroll-mt-24">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-blue-600">
              The gallery
            </p>
            <h2 className="mt-2 text-2xl font-black text-blue-950 sm:text-3xl">
              Fiesta &apos;26 moments
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollMoments('left')}
              aria-label="Scroll photos left"
              className="rounded-lg border border-blue-200 bg-white p-2 text-blue-700 shadow-sm transition hover:bg-blue-50"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollMoments('right')}
              aria-label="Scroll photos right"
              className="rounded-lg border border-blue-200 bg-white p-2 text-blue-700 shadow-sm transition hover:bg-blue-50"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="relative">
          <div
            ref={momentsScrollRef}
            onScroll={updateBlurEdges}
            className="flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain scroll-smooth pb-4 pt-1"
          >
            {fiestaMoments.map(({ src, alt, caption }) => (
              <figure
                key={src}
                className="w-[280px] flex-shrink-0 snap-start overflow-hidden rounded-2xl bg-white shadow-md shadow-blue-950/10 sm:w-[380px] lg:w-[420px]"
              >
                <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-blue-50">
                  <Image
                    src={src}
                    alt={alt}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover transition duration-300 hover:scale-105"
                  />
                </div>
                <figcaption className="px-4 py-3 text-sm font-bold text-blue-950">
                  {caption}
                </figcaption>
              </figure>
            ))}
          </div>
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-1 left-0 z-10 w-6 bg-gradient-to-r from-[#f5f9ff]/40 to-transparent backdrop-blur-[1px] transition-opacity duration-300 ${
              blurEdges.left ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-1 right-0 z-10 w-6 bg-gradient-to-l from-[#f5f9ff]/40 to-transparent backdrop-blur-[1px] transition-opacity duration-300 ${
              blurEdges.right ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </div>
      </section>
    </div>
  );
}
