'use client';

import { normalizeForSearch } from '@workspace/arabic';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Verse } from '@/components/verse';
import { loadLibrary, type ClientLibrary } from '@/lib/client/library';
import { formatCount, formatInteger, VERSE_FORMS } from '@/lib/format';
import { getSqliteStatus, querySqliteSearch } from '@/lib/sqlite/client';

interface SqliteResult {
  total: number;
  hits: {
    id: string;
    sadr: string;
    ajuz: string | null;
    position: number;
    poemSlug: string;
    poemTitle: string | null;
    poetName: string | null;
  }[];
}

const LIMIT = 40;

/**
 * Search in the browser: uses the local OPFS SQLite FTS5 archive when installed
 * (1M+ verses), and falls back to the built-in curated `library-data.json` via
 * `loadLibrary()` (3,345 verses) otherwise.
 */
export function LibrarySearch() {
  const [query, setQuery] = useState('');
  const [exact, setExact] = useState(false);
  const [sqliteReady, setSqliteReady] = useState<boolean | null>(null);
  const [sqliteResult, setSqliteResult] = useState<SqliteResult | null>(null);
  const [library, setLibrary] = useState<ClientLibrary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const initial = params.get('q');
    if (initial) setQuery(initial);
    setExact(params.get('exact') === '1');
    let active = true;
    getSqliteStatus().then((st) => {
      if (active) setSqliteReady(st.installed);
    });
    return () => {
      active = false;
    };
  }, []);

  const needle = normalizeForSearch(query.trim());

  // Query OPFS SQLite FTS5 when installed.
  useEffect(() => {
    if (sqliteReady !== true || needle.length < 2) return;
    let active = true;
    querySqliteSearch({ qNorm: needle, exact, pageSize: LIMIT })
      .then((res) => {
        if (active) setSqliteResult({ total: res.total, hits: res.hits });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [needle, exact, sqliteReady]);

  // Fallback to curated library-data.json when OPFS SQLite is not installed.
  useEffect(() => {
    if (sqliteReady !== false || library || query.trim().length < 2) return;
    let live = true;
    loadLibrary()
      .then((lib) => {
        if (live) setLibrary(lib);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [library, query, sqliteReady]);

  const poemText = useMemo(() => {
    if (!library) return null;
    return library.poems.map((poem) => {
      const poetName = poem.poetIndex >= 0 ? (library.poets[poem.poetIndex]?.name ?? '') : '';
      return normalizeForSearch(`${poem.title} ${poetName}`);
    });
  }, [library]);

  const results = useMemo(() => {
    if (!library || !poemText || needle.length < 2) return null;
    const verses: number[] = [];
    let total = 0;
    library.verses.forEach((verse, index) => {
      const matchesVerse = exact
        ? ` ${verse.textNorm} `.includes(` ${needle} `)
        : verse.textNorm.includes(needle);
      if (!matchesVerse) return;
      total += 1;
      if (verses.length < LIMIT) verses.push(index);
    });
    const poems = poemText.flatMap((text, index) => {
      const matchesPoem = exact ? ` ${text} `.includes(` ${needle} `) : text.includes(needle);
      return matchesPoem ? [index] : [];
    });
    return { verses, total, poems: poems.slice(0, 12) };
  }, [library, needle, poemText, exact]);

  const usingSqlite = sqliteReady === true;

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
          if (exact) url.searchParams.set('exact', '1');
          else url.searchParams.delete('exact');
          history.replaceState(null, '', url);
        }}
      >
        <label className="block space-y-1.5">
          <span className="block text-sm font-medium">
            ابحث في الأبيات والقصائد والشعراء
            {usingSqlite ? (
              <span className="ms-2 text-xs font-normal text-gilt">(الأرشيف الكامل SQLite)</span>
            ) : null}
          </span>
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
        <label className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm text-ink-soft">
          <input
            type="checkbox"
            checked={exact}
            onChange={(event) => setExact(event.target.checked)}
            className="size-4 accent-current"
          />
          مطابقة الكلمات تمامًا
        </label>
      </form>

      <div aria-live="polite" className="mt-6">
        {failed ? (
          <p className="text-danger">تعذّر تحميل فهرس البحث. أعد المحاولة حين يعود الاتصال.</p>
        ) : needle.length >= 2 && usingSqlite && sqliteResult ? (
          <div className="space-y-6">
            <p className="text-sm text-ink-soft" data-testid="search-summary">
              {sqliteResult.total === 0
                ? 'لم نجد شيئًا. جرّب كلمة أخرى، أو جزءًا من الكلمة.'
                : `${formatCount(sqliteResult.total, VERSE_FORMS)}${
                    sqliteResult.total > LIMIT ? `، نعرض أول ${formatInteger(LIMIT)}` : ''
                  }`}
            </p>
            <ol className="space-y-3">
              {sqliteResult.hits.map((hit) => (
                <li
                  key={hit.id}
                  data-testid="search-result"
                  className="relative rounded-(--radius-sheet) border border-line bg-surface p-4 hover:border-ink-soft"
                >
                  <Verse
                    sadr={hit.sadr}
                    ajuz={hit.ajuz}
                    className="verse-compact"
                    highlight={query}
                  />
                  <Link
                    href={`/archive/?poem=${hit.poemSlug}#v${hit.position}`}
                    className="mt-2 inline-block text-sm text-ink-soft underline-offset-4 after:absolute after:inset-0 after:rounded-(--radius-sheet) after:content-[''] hover:text-ink hover:underline"
                  >
                    {hit.poetName || 'مجهول القائل'}
                    {hit.poemTitle ? ` — ${hit.poemTitle}` : ''}
                  </Link>
                </li>
              ))}
            </ol>
          </div>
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
                  const poem = library!.poems[index]!;
                  const poet =
                    poem.poetIndex >= 0 ? (library!.poets[poem.poetIndex]?.name ?? '') : '';
                  return (
                    <li key={poem.slug}>
                      <Link
                        href={`/poems/${poem.slug}/`}
                        className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm hover:border-ink-soft"
                      >
                        {poem.title || 'قصيدة'}
                        {poet ? <span className="ms-1 text-ink-soft">— {poet}</span> : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            <ol className="space-y-3">
              {results.verses.map((index) => {
                const verse = library!.verses[index]!;
                const poem = library!.poems[verse.poemIndex]!;
                const poet =
                  poem.poetIndex >= 0 ? (library!.poets[poem.poetIndex]?.name ?? '') : '';
                return (
                  <li
                    key={`${poem.slug}-${verse.position}`}
                    data-testid="search-result"
                    className="relative rounded-(--radius-sheet) border border-line bg-surface p-4 hover:border-ink-soft"
                  >
                    <Verse
                      sadr={verse.sadr}
                      ajuz={verse.ajuz}
                      className="verse-compact"
                      highlight={query}
                    />
                    <Link
                      href={`/poems/${poem.slug}/#v${verse.position}`}
                      className="mt-2 inline-block text-sm text-ink-soft underline-offset-4 after:absolute after:inset-0 after:rounded-(--radius-sheet) after:content-[''] hover:text-ink hover:underline"
                    >
                      {poet || 'مجهول القائل'}
                      {poem.title ? ` — ${poem.title}` : ''}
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
