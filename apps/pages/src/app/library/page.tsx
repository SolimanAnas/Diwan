import type { Metadata } from 'next';
import Link from 'next/link';
import { LibrarySearch } from '@/components/search';
import { getLibrary, poemsBy, type Poet } from '@/lib/corpus';
import { formatCount, POEM_FORMS, POET_FORMS, VERSE_FORMS } from '@/lib/format';

export const metadata: Metadata = {
  title: 'المكتبة',
  description: 'شعر عربي موثّق بنسبته ومرجعه، يُقرأ ويُبحث فيه دون اتصال.',
};

export default function LibraryPage() {
  const library = getLibrary();
  const eras = new Map<string, { name: string; poets: Poet[] }>();
  for (const poet of library.poets) {
    const key = poet.era?.slug ?? 'unknown';
    const group = eras.get(key) ?? { name: poet.era?.nameAr ?? 'عصر غير محدد', poets: [] };
    group.poets.push(poet);
    eras.set(key, group);
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="font-verse text-3xl font-bold sm:text-4xl">المكتبة</h1>
      <p className="mt-2 text-ink-soft">
        {formatCount(library.poems.length, POEM_FORMS)}،{' '}
        {formatCount(library.verseCount, VERSE_FORMS)}، لـ
        {formatCount(library.poets.length, POET_FORMS)}. كل قصيدة بنسبتها ومرجعها.
      </p>

      <div className="mt-8">
        <LibrarySearch />
      </div>

      <section id="poets" aria-labelledby="poets-title" className="mt-14 scroll-mt-20">
        <h2 id="poets-title" className="font-verse text-2xl font-bold">
          الشعراء
        </h2>
        <div className="mt-6 space-y-10">
          {[...eras.values()].map((era) => (
            <section key={era.name} aria-label={era.name}>
              <h3 className="flex items-center gap-3 text-sm font-medium text-ink-soft">
                <span aria-hidden="true" className="size-1.5 rotate-45 bg-rubric" />
                {era.name}
                <span aria-hidden="true" className="h-px flex-1 bg-line" />
              </h3>
              <ul className="mt-3 grid gap-x-8 sm:grid-cols-2">
                {era.poets.map((poet) => (
                  <li key={poet.slug}>
                    <Link
                      href={`/poets/${poet.slug}/`}
                      className="flex min-h-12 items-baseline justify-between gap-3 border-b border-line/60 py-2 hover:text-rubric"
                    >
                      <span className="font-verse text-xl">{poet.nameAr}</span>
                      <span className="text-sm text-ink-soft tabular-nums">
                        {formatCount(poemsBy(poet.slug).length, POEM_FORMS)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </section>
    </div>
  );
}
