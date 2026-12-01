'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { formatInteger } from '@/lib/format';
import type { LibraryStats as LibraryStatsData } from '@/lib/library';

const ANIMATION_MS = 950;

interface StatCard {
  key: keyof LibraryStatsData;
  label: string;
  href: string;
  target: number;
  delayClass: string;
}

/** Animated corpus dashboard on the home page (بيت، قصيدة، شاعر). */
export function LibraryStats({ stats }: { stats: LibraryStatsData }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const hasAnimatedRef = useRef(false);
  const [counts, setCounts] = useState<LibraryStatsData>(stats);

  useEffect(() => {
    const node = containerRef.current;
    if (!node || hasAnimatedRef.current) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      hasAnimatedRef.current = true;
      return;
    }

    let rafId = 0;

    function startCountUp() {
      if (hasAnimatedRef.current) return;
      hasAnimatedRef.current = true;
      const start = performance.now();

      function tick(now: number) {
        const progress = Math.min(1, (now - start) / ANIMATION_MS);
        const eased = 1 - Math.pow(1 - progress, 3);
        setCounts({
          verses: Math.round(stats.verses * eased),
          poems: Math.round(stats.poems * eased),
          poets: Math.round(stats.poets * eased),
        });
        if (progress < 1) {
          rafId = requestAnimationFrame(tick);
        }
      }

      rafId = requestAnimationFrame(tick);
    }

    if (typeof IntersectionObserver === 'undefined') {
      startCountUp();
      return () => cancelAnimationFrame(rafId);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          startCountUp();
        }
      },
      { threshold: 0.2 },
    );

    observer.observe(node);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [stats]);

  const cards: readonly StatCard[] = [
    {
      key: 'verses',
      label: 'بيت',
      href: '/library',
      target: stats.verses,
      delayClass: 'motion-safe:animate-[verse-in_420ms_ease-out]',
    },
    {
      key: 'poems',
      label: 'قصيدة',
      href: '/library',
      target: stats.poems,
      delayClass: 'motion-safe:animate-[verse-in_420ms_80ms_ease-out_backwards]',
    },
    {
      key: 'poets',
      label: 'شاعر',
      href: '/library#poets-heading',
      target: stats.poets,
      delayClass: 'motion-safe:animate-[verse-in_420ms_160ms_ease-out_backwards]',
    },
  ];

  return (
    <div ref={containerRef} className="mx-auto max-w-2xl">
      <ul
        aria-label="إحصاءات الديوان"
        className="grid grid-cols-3 gap-2.5 sm:gap-4"
      >
        {cards.map((card) => {
          const display = formatInteger(counts[card.key]);
          const finalText = formatInteger(card.target);
          return (
            <li key={card.key} className={card.delayClass}>
              <Link
                href={card.href}
                aria-label={`${finalText} ${card.label}`}
                className="group flex flex-col items-center justify-center rounded-(--radius-sheet) border border-line bg-surface px-3 py-5 text-center transition-colors duration-150 hover:border-ink-soft sm:px-6 sm:py-6"
              >
                <span
                  aria-hidden="true"
                  className="mb-2.5 block size-2 rotate-45 bg-rubric transition-transform duration-200 group-hover:scale-125"
                />
                <span className="font-verse text-3xl font-bold leading-none tabular-nums text-ink sm:text-4xl">
                  {display}
                </span>
                <span className="mt-2 text-sm font-medium text-ink-soft sm:text-base">
                  {card.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
