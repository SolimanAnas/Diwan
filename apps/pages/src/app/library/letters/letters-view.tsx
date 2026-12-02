'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { LibrarySwitch } from '@/components/library-switch';
import { LibraryGate } from '@/components/use-library';
import { Verse } from '@/components/verse';
import { poemOf, poetOf, type ClientLibrary } from '@/lib/client/library';
import { formatCount, formatInteger, VERSE_FORMS } from '@/lib/format';

const PAGE = 40;

function Results({ library }: { library: ClientLibrary }) {
  const params = useSearchParams();
  const rhyme = params.get('rhyme');
  const start = params.get('start');
  const popular = params.get('verified') === '1';
  const [shown, setShown] = useState(PAGE);

  const verses = library.verses.filter((verse) => {
    const poem = poemOf(library, verse);
    if (popular && !poem.verified) return false;
    if (rhyme) return poem.rhyme === rhyme;
    if (start) return verse.firstLetter === start;
    return false;
  });
  const title = rhyme ? `قافية ${rhyme}` : start ? `بداية البيت بحرف ${start}` : 'أبيات الحرف';

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-10 pt-4 sm:px-6 sm:pb-14 sm:pt-14">
      <LibrarySwitch active="library" />
      <Link href="/library/" className="text-sm text-ink-soft hover:text-rubric">
        ← المكتبة
      </Link>
      <h1 className="mt-2 font-verse text-3xl font-bold">{title}</h1>
      <p className="mt-1 text-ink-soft">
        {formatCount(verses.length, VERSE_FORMS)}
        {popular ? ' — الموثّقة والمشهورة فقط' : ''}
      </p>
      <ul className="mt-6 space-y-5">
        {verses.slice(0, shown).map((verse) => {
          const poem = poemOf(library, verse);
          const poet = poetOf(library, verse);
          return (
            <li key={verse.id} className="border-b border-line/60 pb-4">
              <Verse
                sadr={verse.sadr}
                ajuz={verse.ajuz}
                poetName={poet?.name}
                poemTitle={poem.title}
              />
              <p className="mt-2 text-sm text-ink-soft">
                <Link
                  href={`/poems/${poem.slug}/#v${verse.position}`}
                  className="hover:text-rubric"
                >
                  {poem.title}
                </Link>
                {poet ? ` · ${poet.name}` : ''}
              </p>
            </li>
          );
        })}
      </ul>
      {shown < verses.length ? (
        <button
          type="button"
          onClick={() => setShown((count) => count + PAGE)}
          className="mt-6 min-h-11 w-full cursor-pointer rounded-(--radius-control) border border-line bg-surface text-sm font-medium hover:border-rubric"
        >
          أظهر المزيد ({formatInteger(verses.length - shown)})
        </button>
      ) : null}
    </div>
  );
}

export function LettersView() {
  return (
    <Suspense fallback={<p className="p-10 text-center text-ink-soft">جارٍ التحميل…</p>}>
      <LibraryGate>{(library) => <Results library={library} />}</LibraryGate>
    </Suspense>
  );
}
