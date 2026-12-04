'use client';

import Image from 'next/image';
import { withBase } from '@/lib/paths';
import Link from 'next/link';
import { Verse } from '@/components/verse';
import { useHydrated } from '@/lib/use-hydrated';

export interface DayVerse {
  sadr: string;
  ajuz: string | null;
  poemSlug: string;
  position: number;
  poetName: string | null;
  poemTitle: string | null;
}

/** One verse a day, chosen in the browser by the date (the page itself is built once). */
export function VerseOfTheDay({ verses }: { verses: DayVerse[] }) {
  const hydrated = useHydrated();
  const day = Math.floor(Date.now() / 86_400_000);
  const verse = verses[hydrated ? day % verses.length : 0]!;
  return (
    <figure
      key={hydrated ? 'day' : 'build'}
      className="motion-safe:animate-[verse-in_600ms_ease-out]"
    >
      <Verse
        sadr={verse.sadr}
        ajuz={verse.ajuz}
        className="verse-hero"
        poetName={verse.poetName}
        poemTitle={verse.poemTitle}
        sharePath={`/poems/${verse.poemSlug}/#v${verse.position}`}
      />
      <figcaption className="mt-6 text-center text-ink-soft">
        <Image
          src={withBase('/brand/separator.webp')}
          alt=""
          width={640}
          height={48}
          className="mx-auto mb-5 h-auto w-full max-w-md"
        />
        <Link
          href={`/poems/${verse.poemSlug}/#v${verse.position}`}
          className="underline-offset-4 hover:text-ink hover:underline"
        >
          {verse.poetName ?? 'مجهول القائل'}
          {verse.poemTitle ? `، ${verse.poemTitle}` : ''}
        </Link>
      </figcaption>
    </figure>
  );
}
