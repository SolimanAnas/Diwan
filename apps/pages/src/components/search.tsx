'use client';

import { normalizeForSearch } from '@workspace/arabic';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Verse } from '@/components/verse';
import { formatCount, formatInteger, VERSE_FORMS } from '@/lib/format';
import { withBase } from '@/lib/paths';

interface Index {
  poems: [slug: string, title: string, poet: string][];
  verses: [poem: number, position: number, sadr: string, ajuz: string][];
}

interface Prepared {
  index: Index;
  verseText: string[];
  poemText: string[];
}

const LIMIT = 40;

/**
 * Search in the browser: the index (every verse) is one static file, stored
 * by the service worker, so search works offline too. Diacritics, hamza
 * forms and tatweel are ignored, as in the full app.
 */
export function LibrarySearch() {
  const [query, setQuery] = useState('');
  const [data, setData] = useState<Prepared | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const initial = new URLSearchParams(location.search).get('q');
    if (initial) setQuery(initial);
  }, []);

  useEffect(() => {
    if (data || query.trim().length < 2) return;
    let live = true;
    fetch(withBase('/search-index.json'))
      .then((response) => response.json() as Promise<Index>)
      .then((index) => {
        if (!live) return;
        setData({
          index,
          verseText: index.verses.map(([, , sadr, ajuz]) => normalizeForSearch(`${sadr} ${ajuz}`)),
          poemText: index.poems.map(([, title, poet]) => normalizeForSearch(`${title} ${poet}`)),
        });
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [data, query]);

  const needle = normalizeForSearch(query.trim());
  const results = useMemo(() => {
    if (!data || needle.length < 2) return null;
    const verses: number[] = [];
    let total = 0;
    data.verseText.forEach((text, index) => {
      if (!text.includes(needle)) return;
      total += 1;
      if (verses.length < LIMIT) verses.push(index);
    });
    const poems = data.poemText.flatMap((text, index) => (text.includes(needle) ? [index] : []));
    return { verses, total, poems: poems.slice(0, 12) };
  }, [data, needle]);

  return (
    <section id="search" aria-labelledby="search-title" className="scroll-mt-20">
      <h2 id="search-title" className="sr-only">
        البحث
      </h2>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          const url = new URL(location.href);
          if (query.trim()) url.searchParams.set('q', query.trim());
          else url.searchParams.delete('q');
          history.replaceState(null, '', url);
        }}
      >
        <label className="block space-y-1.5">
          <span className="block text-sm font-medium">ابحث في الأبيات والقصائد والشعراء</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="كلمة من بيت، أو اسم شاعر"
            className="block min-h-12 w-full rounded-(--radius-control) border border-line bg-surface px-4 text-lg hover:border-ink-soft focus-visible:border-focus"
            dir="rtl"
            autoComplete="off"
          />
        </label>
      </form>

      <div aria-live="polite" className="mt-6">
        {failed ? (
          <p className="text-danger">تعذّر تحميل فهرس البحث. أعد المحاولة حين يعود الاتصال.</p>
        ) : needle.length >= 2 && !results ? (
          <p className="text-ink-soft">نحمّل الفهرس…</p>
        ) : results ? (
          <div className="space-y-6">
            <p className="text-sm text-ink-soft" data-testid="search-summary">
              {results.total === 0 && results.poems.length === 0
                ? 'لم نجد شيئًا. جرّب كلمة أخرى، أو جزءًا من الكلمة.'
                : `${formatCount(results.total, VERSE_FORMS)}${
                    results.total > LIMIT ? `، نعرض أول ${formatInteger(LIMIT)}` : ''
                  }`}
            </p>
            {results.poems.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {results.poems.map((index) => {
                  const [slug, title, poet] = data!.index.poems[index]!;
                  return (
                    <li key={slug}>
                      <Link
                        href={`/poems/${slug}/`}
                        className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm hover:border-ink-soft"
                      >
                        {title || 'قصيدة'}
                        {poet ? <span className="ms-1 text-ink-soft">— {poet}</span> : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            <ol className="space-y-3">
              {results.verses.map((index) => {
                const [poem, position, sadr, ajuz] = data!.index.verses[index]!;
                const [slug, title, poet] = data!.index.poems[poem]!;
                return (
                  <li
                    key={`${slug}-${position}`}
                    data-testid="search-result"
                    className="rounded-(--radius-sheet) border border-line bg-surface p-4"
                  >
                    <Verse sadr={sadr} ajuz={ajuz || null} className="verse-compact" />
                    <Link
                      href={`/poems/${slug}/#v${position}`}
                      className="mt-2 inline-block text-sm text-ink-soft underline-offset-4 hover:text-ink hover:underline"
                    >
                      {poet || 'مجهول القائل'}
                      {title ? ` — ${title}` : ''}
                    </Link>
                  </li>
                );
              })}
            </ol>
          </div>
        ) : null}
      </div>
    </section>
  );
}
