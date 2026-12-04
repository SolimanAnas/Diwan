'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { buttonClass } from '@/components/button';
import { LibrarySwitch } from '@/components/library-switch';
import { WithQuery } from '@/components/query-page';
import { ReadingFontScope } from '@/components/reading-font-scope';
import { SaveButton } from '@/components/save-button';
import { LibrarySearch } from '@/components/search';
import { SqliteArchiveCard } from '@/components/sqlite-archive-card';
import { Verse } from '@/components/verse';
import {
  formatCount,
  formatHijriGregorian,
  formatInteger,
  POEM_FORMS,
  VERSE_FORMS,
} from '@/lib/format';
import {
  getSqliteStatus,
  querySqliteFacets,
  querySqlitePoem,
  querySqlitePoet,
  type SqliteStatus,
} from '@/lib/sqlite/client';

type FacetsData = Awaited<ReturnType<typeof querySqliteFacets>>;
type PoetData = NonNullable<Awaited<ReturnType<typeof querySqlitePoet>>>;
type PoemData = NonNullable<Awaited<ReturnType<typeof querySqlitePoem>>>;

function ArchiveInner({
  poetSlug,
  poemSlug,
}: {
  poetSlug: string | null;
  poemSlug: string | null;
}) {
  const [status, setStatus] = useState<SqliteStatus | null>(null);
  const [facets, setFacets] = useState<FacetsData | null>(null);
  const [poetData, setPoetData] = useState<PoetData | null>(null);
  const [poemData, setPoemData] = useState<PoemData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getSqliteStatus().then(async (st) => {
      if (!active) return;
      setStatus(st);
      if (!st.installed) {
        setLoading(false);
        return;
      }
      try {
        if (poemSlug) {
          const data = await querySqlitePoem(poemSlug);
          if (active) setPoemData(data);
        } else if (poetSlug) {
          const data = await querySqlitePoet(poetSlug);
          if (active) setPoetData(data);
        } else {
          const data = await querySqliteFacets();
          if (active) setFacets(data);
        }
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [poemSlug, poetSlug]);

  if (loading || !status) {
    return <p className="py-12 text-center text-ink-soft">جارٍ فتح الأرشيف المحلي…</p>;
  }

  if (!status.installed) {
    return (
      <div className="space-y-6">
        <SqliteArchiveCard />
        <p className="text-sm text-ink-soft">
          يمكنك أيضًا تصفّح{' '}
          <Link href="/library/" className="text-ink underline underline-offset-4">
            المكتبة الأساسية
          </Link>{' '}
          في أي وقت دون تحميل إضافي.
        </p>
      </div>
    );
  }

  if (poemSlug) {
    if (!poemData) {
      return <p className="py-10 text-center text-ink-soft">القصيدة غير موجودة في الأرشيف.</p>;
    }
    const { poem, verses } = poemData;
    return (
      <div className="space-y-8">
        <nav aria-label="مسار التصفح" className="text-sm text-ink-soft">
          <Link href="/archive/" className="hover:text-ink hover:underline">
            الأرشيف الكامل
          </Link>
          {poem.poetSlug && poem.poetName ? (
            <>
              <span aria-hidden="true" className="mx-2">
                ‹
              </span>
              <Link
                href={`/archive/?poet=${poem.poetSlug}`}
                className="hover:text-ink hover:underline"
              >
                {poem.poetName}
              </Link>
            </>
          ) : null}
        </nav>

        <header className="manuscript-frame space-y-3 p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h1 className="font-verse text-3xl font-bold leading-[1.5] sm:text-4xl">
              {poem.titleAr ?? 'قصيدة بلا عنوان'}
            </h1>
            <SaveButton kind="poems" id={poem.slug} label={poem.titleAr ?? 'القصيدة'} />
          </div>
          {poem.poetName ? <p className="text-lg">{poem.poetName}</p> : null}
          <div className="flex flex-wrap gap-2 text-sm text-ink-soft">
            {poem.eraName ? (
              <span className="rounded-full border border-line bg-paper px-3 py-0.5">
                {poem.eraName}
              </span>
            ) : null}
            {poem.meterName ? (
              <span className="rounded-full border border-line bg-paper px-3 py-0.5">
                بحر {poem.meterName}
              </span>
            ) : null}
            {poem.rhymeLetter ? (
              <span className="rounded-full border border-line bg-paper px-3 py-0.5">
                قافيتها {poem.rhymeLetter}
              </span>
            ) : null}
            <span className="rounded-full border border-line bg-paper px-3 py-0.5 tabular-nums">
              {formatCount(verses.length, VERSE_FORMS)}
            </span>
          </div>
          <p className="text-xs text-ink-soft">
            المصدر: {poem.sourceTitle} · الحالة:{' '}
            {poem.verificationStatus === 'verified' ? 'موثّقة' : 'أرشيف تاريخي قيد المراجعة'}
          </p>
        </header>

        <ReadingFontScope baseRem={1.65}>
          <ol className="space-y-5 rounded-(--radius-sheet) border border-line bg-surface/75 px-4 py-6 sm:px-8 sm:py-8">
            {verses.map((v) => (
              <li
                key={v.position}
                id={`v${v.position}`}
                className="grid grid-cols-[2.25rem_1fr] items-start gap-2 sm:grid-cols-[3rem_1fr]"
              >
                <span className="mt-3 text-sm text-ink-soft tabular-nums">
                  {formatInteger(v.sourceLine ?? v.position)}
                </span>
                <Verse
                  sadr={v.sadr}
                  ajuz={v.ajuz}
                  poetName={poem.poetName}
                  poemTitle={poem.titleAr}
                  sharePath={`/archive/?poem=${poem.slug}#v${v.position}`}
                />
              </li>
            ))}
          </ol>
        </ReadingFontScope>
      </div>
    );
  }

  if (poetSlug) {
    if (!poetData) {
      return <p className="py-10 text-center text-ink-soft">الشاعر غير موجود في الأرشيف.</p>;
    }
    const { poet, poems } = poetData;
    const born = formatHijriGregorian(poet.birthYearAh, poet.birthYearCe);
    const died = formatHijriGregorian(poet.deathYearAh, poet.deathYearCe);
    return (
      <div className="space-y-8">
        <nav aria-label="مسار التصفح" className="text-sm text-ink-soft">
          <Link href="/archive/" className="hover:text-ink hover:underline">
            الأرشيف الكامل
          </Link>
        </nav>

        <header className="manuscript-frame p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-verse text-3xl font-bold sm:text-4xl">{poet.nameAr}</h1>
              {poet.fullNameAr ? (
                <p className="mt-1 text-lg text-ink-soft">{poet.fullNameAr}</p>
              ) : null}
            </div>
            <SaveButton kind="poets" id={poet.slug} label={poet.nameAr} />
          </div>
          {born || died || poet.eraName ? (
            <p className="mt-3 text-sm text-ink-soft">
              {[poet.eraName, born ? `وُلد ${born}` : null, died ? `تُوفي ${died}` : null]
                .filter(Boolean)
                .join(' · ')}
            </p>
          ) : null}
        </header>

        <section aria-labelledby="archive-poet-poems">
          <h2 id="archive-poet-poems" className="font-verse text-2xl font-bold">
            القصائد ({formatInteger(poems.length)})
          </h2>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {poems.map((poem) => (
              <li key={poem.slug} className="py-4">
                <Link
                  href={`/archive/?poem=${poem.slug}`}
                  className="block rounded-lg py-1 hover:text-rubric"
                >
                  <span className="font-verse text-xl font-bold">
                    {poem.titleAr ?? 'قصيدة بلا عنوان'}
                  </span>
                  <span className="mt-1 block text-xs text-ink-soft">
                    {[
                      poem.meterName,
                      poem.rhymeLetter ? `قافيتها ${poem.rhymeLetter}` : null,
                      formatCount(poem.verseCount, VERSE_FORMS),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  {poem.firstSadr ? (
                    <Verse
                      sadr={poem.firstSadr}
                      ajuz={poem.firstAjuz}
                      className="verse-compact mt-3"
                    />
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <LibrarySwitch active="library" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-verse text-3xl font-bold sm:text-4xl">الأرشيف الكامل</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {status.counts
              ? `${formatInteger(status.counts.poets)} شاعرًا · ${formatInteger(status.counts.poems)} قصيدة · ${formatInteger(status.counts.verses)} بيت`
              : ''}
          </p>
        </div>
        <Link href="/library/" className={buttonClass('secondary')}>
          المكتبة الأساسية
        </Link>
      </div>

      <LibrarySearch />

      {facets ? (
        <section aria-labelledby="archive-poets-list">
          <h2 id="archive-poets-list" className="font-verse text-2xl font-bold">
            الشعراء ({formatInteger(facets.poets.length)})
          </h2>
          <ul className="mt-4 grid gap-x-8 divide-y divide-line/60 border-y border-line sm:grid-cols-2">
            {facets.poets.map((poet) => (
              <li key={poet.slug}>
                <Link
                  href={`/archive/?poet=${poet.slug}`}
                  className="flex min-h-12 items-baseline justify-between gap-3 py-2 hover:text-rubric"
                >
                  <span className="font-verse text-lg">{poet.nameAr}</span>
                  <span className="text-xs text-ink-soft tabular-nums">
                    {formatCount(poet.poemCount, POEM_FORMS)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

export function ArchiveView() {
  return (
    <WithQuery name="poem">
      {(poemSlug) => (
        <WithQuery name="poet">
          {(poetSlug) => <ArchiveInner poetSlug={poetSlug} poemSlug={poemSlug} />}
        </WithQuery>
      )}
    </WithQuery>
  );
}
