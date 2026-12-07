'use client';

import {
  querySqlitePoem,
  querySqlitePoet,
  querySqliteSearch,
  type SqliteStatus,
} from '@workspace/archive-client';
import { useArchiveGate } from '@/components/archive-gate';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { VerifiedSeal } from '@/components/trust-marks';
import { Verse } from '@/components/verse';
import { copyToClipboard } from '@/lib/clipboard';
import { pairKey } from '@/lib/curated-pairs';
import { buttonClass } from '@/components/ui/button';
import { formatInteger } from '@/lib/format';
import { libraryHref, LIBRARY_PAGE_SIZE, type LibraryQuery } from '@/lib/library-params';

/*
 * Views backed by the browser's local archive. Each one validates the real
 * database first (getSqliteStatus runs the worker's integrity checks); if the
 * archive is missing, evicted or damaged the hint cookie is cleared by the client
 * and onUnavailable runs, so the page falls back to the curated library.
 */

function Unavailable({ status, onFallback }: { status: SqliteStatus; onFallback?: () => void }) {
  useEffect(() => {
    onFallback?.();
  }, [onFallback]);
  return (
    <div className="mt-6 rounded-(--radius-sheet) border border-line bg-surface p-6" role="status">
      <p>
        {status.damaged
          ? (status.reason ?? 'الأرشيف المحلي غير صالح.')
          : 'الأرشيف الكامل غير مُثبّت على هذا الجهاز.'}
      </p>
      <p className="mt-2 text-sm text-ink-soft">
        <Link href="/settings#settings-archive" className="text-ink underline">
          حمّل الأرشيف الكامل من الإعدادات
        </Link>{' '}
        لتصفّحه دون اتصال.
      </p>
    </div>
  );
}

/** Library search over the local archive, shown in place of the curated results. */
export function ArchiveResults({ query }: { query: LibraryQuery }) {
  const gate = useArchiveGate();
  const router = useRouter();
  type SearchResult = Awaited<ReturnType<typeof querySqliteSearch>>;
  const [settled, setSettled] = useState<{
    key: string;
    result: SearchResult | null;
    error: string | null;
  } | null>(null);

  const key = JSON.stringify([
    query.qNorm,
    query.era,
    query.meter,
    query.rhyme,
    query.start,
    query.poet,
    query.verified,
    query.page,
  ]);

  useEffect(() => {
    if (gate.state !== 'ready') return;
    let active = true;
    querySqliteSearch({
      qNorm: query.qNorm,
      era: query.era ?? '',
      meter: query.meter ?? '',
      rhyme: query.rhyme ?? '',
      start: query.start ?? '',
      poet: query.poet ?? '',
      verified: query.verified,
      page: query.page,
      pageSize: LIBRARY_PAGE_SIZE,
    })
      .then((next) => active && setSettled({ key, result: next, error: null }))
      .catch((err: unknown) => {
        if (!active) return;
        setSettled({
          key,
          result: null,
          error: err instanceof Error ? err.message : 'تعذّر البحث في الأرشيف المحلي.',
        });
      });
    return () => {
      active = false;
    };
    // `key` captures every query field the effect reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gate.state, key]);

  // Which hits are also curated verses, decided by the server from poem slug + position.
  // When it cannot be reached (offline, error) the archive's own status is used instead.
  const [curated, setCurated] = useState<{ key: string; keys: Set<string> | null } | null>(null);
  const hitsSource = settled?.key === key ? settled.result : null;
  useEffect(() => {
    if (!hitsSource || hitsSource.hits.length === 0) return;
    let active = true;
    const pairs = hitsSource.hits.map((hit) => pairKey(hit.poemSlug, hit.position)).join(',');
    fetch(`/api/library/curated?pairs=${encodeURIComponent(pairs)}`)
      .then((res) => (res.ok ? (res.json() as Promise<{ curated: string[] }>) : null))
      .then((body) => active && setCurated({ key, keys: body ? new Set(body.curated) : null }))
      .catch(() => active && setCurated({ key, keys: null }));
    return () => {
      active = false;
    };
  }, [hitsSource, key]);
  const curatedKeys = curated?.key === key ? curated.keys : null;

  const current = settled?.key === key ? settled : null;
  const result = current?.result ?? null;
  const error = current?.error ?? null;

  if (gate.state === 'checking') {
    return <p className="mt-10 text-sm text-ink-soft">جارٍ فتح الأرشيف المحلي…</p>;
  }
  if (gate.state === 'unavailable') {
    // The hint cookie is already cleared; ask the server for the curated results.
    return <Unavailable status={gate.status} onFallback={() => router.refresh()} />;
  }
  if (error) {
    return (
      <p role="alert" className="mt-10 text-sm text-danger">
        {error}
      </p>
    );
  }
  if (!result) return <p className="mt-10 text-sm text-ink-soft">جارٍ البحث…</p>;

  return (
    <section aria-labelledby="results-heading" className="mt-10" data-testid="archive-results">
      <p className="mb-4 text-xs text-ink-soft">من الأرشيف الكامل على جهازك.</p>
      <h2 id="results-heading" className="text-sm font-medium text-ink-soft" aria-live="polite">
        {result.total === 0 ? 'لا نتائج' : `${formatInteger(result.total)} نتيجة`}
      </h2>
      {result.hits.length === 0 ? (
        <div className="mt-6 rounded-(--radius-sheet) border border-line bg-surface p-6">
          <p>لم نجد أبياتًا تطابق بحثك في الأرشيف.</p>
        </div>
      ) : (
        <ol className="divide-y divide-line">
          {result.hits.map((hit) => {
            const verified = curatedKeys
              ? curatedKeys.has(pairKey(hit.poemSlug, hit.position))
              : hit.verificationStatus === 'verified';
            return (
              <li key={`${hit.poemSlug}-${hit.position}`} className="relative py-6">
                <Link
                  href={`/poems/${hit.poemSlug}#v${hit.position}`}
                  className="block rounded-lg after:absolute after:inset-0 after:content-[''] focus-visible:outline-offset-8"
                  aria-label={`افتح القصيدة: ${hit.sadr}`}
                >
                  <Verse
                    sadr={hit.sadr}
                    ajuz={hit.ajuz}
                    className="verse-compact"
                    poetName={hit.poetName}
                    poemTitle={hit.poemTitle}
                    sharePath={null}
                    highlight={query.q}
                  />
                </Link>
                <p className="relative z-10 mt-3 flex w-fit flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
                  {verified ? (
                    <span className="inline-flex items-center text-gilt" title="موثّق">
                      <VerifiedSeal className="size-4" />
                      <span className="sr-only">موثّق</span>
                    </span>
                  ) : null}
                  {hit.poetSlug ? (
                    <Link
                      href={`/poets/${hit.poetSlug}`}
                      className="font-medium text-ink hover:underline"
                    >
                      {hit.poetName}
                    </Link>
                  ) : (
                    <span>مجهول القائل</span>
                  )}
                  {hit.poemTitle ? (
                    <Link
                      href={`/poems/${hit.poemSlug}`}
                      className="hover:text-ink hover:underline"
                    >
                      «{hit.poemTitle}»
                    </Link>
                  ) : null}
                  {hit.meterName ? <span>— {hit.meterName}</span> : null}
                </p>
              </li>
            );
          })}
        </ol>
      )}
      {query.page > 1 || result.hasMore ? (
        <nav aria-label="صفحات النتائج" className="mt-6 flex items-center justify-between gap-4">
          {query.page > 1 ? (
            <Link
              href={libraryHref({ ...query, page: query.page - 1 })}
              className={buttonClass('secondary')}
            >
              السابق
            </Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-ink-soft">الصفحة {formatInteger(query.page)}</span>
          {result.hasMore ? (
            <Link
              href={libraryHref({ ...query, page: query.page + 1 })}
              className={buttonClass('secondary')}
            >
              التالي
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </section>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">{children}</div>;
}

/** /poems/[slug] for a poem the curated library does not hold: read it from the archive. */
export function ArchivePoem({ slug }: { slug: string }) {
  const gate = useArchiveGate();
  const [data, setData] = useState<Awaited<ReturnType<typeof querySqlitePoem>> | undefined>();

  useEffect(() => {
    if (gate.state !== 'ready') return;
    let active = true;
    void querySqlitePoem(slug)
      .then((next) => active && setData(next))
      .catch(() => active && setData(null));
    return () => {
      active = false;
    };
  }, [gate.state, slug]);

  if (gate.state === 'checking') {
    return (
      <Shell>
        <p className="text-sm text-ink-soft">جارٍ فتح الأرشيف المحلي…</p>
      </Shell>
    );
  }
  if (gate.state === 'unavailable') {
    return (
      <Shell>
        <h1 className="font-verse text-3xl font-bold">القصيدة غير متاحة في المكتبة الموثّقة</h1>
        <p className="mt-3 text-ink-soft">
          هذه القصيدة جزء من الأرشيف الكامل. حمّله على جهازك لتقرأها.
        </p>
        <Unavailable status={gate.status} />
      </Shell>
    );
  }
  if (data === undefined) {
    return (
      <Shell>
        <p className="text-sm text-ink-soft">جارٍ التحميل…</p>
      </Shell>
    );
  }
  if (data === null) {
    return (
      <Shell>
        <h1 className="font-verse text-3xl font-bold">قصيدة غير موجودة</h1>
        <p className="mt-3">
          <Link href="/library" className="underline">
            العودة إلى المكتبة
          </Link>
        </p>
      </Shell>
    );
  }

  const { poem, verses } = data;
  return (
    <Shell>
      <nav aria-label="مسار التصفح" className="text-sm text-ink-soft">
        <Link href="/library" className="hover:text-ink hover:underline">
          المكتبة
        </Link>
        {poem.poetSlug ? (
          <>
            <span aria-hidden="true" className="mx-2">
              ‹
            </span>
            <Link href={`/poets/${poem.poetSlug}`} className="hover:text-ink hover:underline">
              {poem.poetName}
            </Link>
          </>
        ) : null}
      </nav>
      <header className="manuscript-frame mt-4 space-y-3 p-6 sm:p-8">
        <h1 className="font-verse text-3xl font-bold leading-[1.5] sm:text-4xl">
          {poem.titleAr ?? 'قصيدة بلا عنوان'}
        </h1>
        {poem.poetName ? <p className="text-lg">{poem.poetName}</p> : null}
        <p className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          {poem.meterName ? (
            <span className="rounded-full border border-line bg-paper px-3 py-0.5">
              بحر {poem.meterName}
            </span>
          ) : null}
          <span className="rounded-full border border-line bg-paper px-3 py-0.5 tabular-nums">
            {formatInteger(verses.length)} بيت
          </span>
        </p>
      </header>
      <ol className="mt-6 divide-y divide-line">
        {verses.map((verse) => (
          <li key={verse.position} id={`v${verse.position}`} className="scroll-mt-24 py-5">
            <Verse sadr={verse.sadr} ajuz={verse.ajuz} sharePath={null} />
          </li>
        ))}
      </ol>
      <PoemActions
        title={poem.titleAr ?? 'قصيدة'}
        poet={poem.poetName}
        lines={verses.map((v) => (v.ajuz ? `${v.sadr} … ${v.ajuz}` : v.sadr))}
      />
      <p className="mt-8 border-t border-line/70 pt-4 text-xs leading-6 text-ink-soft">
        المصدر: {poem.sourceTitle}
        {poem.sourceLicense ? ` (${poem.sourceLicense})` : ''}. من الأرشيف الكامل، ولم تُراجع نسبته
        بعد؛ والنشر في المجلس والسجال للأبيات الموثّقة.
      </p>
    </Shell>
  );
}

/** Copy and share the whole poem as text: reading and sharing never depend on review status. */
function PoemActions({
  title,
  poet,
  lines,
}: {
  title: string;
  poet: string | null;
  lines: string[];
}) {
  const [note, setNote] = useState<string | null>(null);
  const text = `${title}${poet ? ` — ${poet}` : ''}\n\n${lines.join('\n')}`;

  function flash(message: string) {
    setNote(message);
    setTimeout(() => setNote(null), 3000);
  }

  async function share() {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text });
        return;
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return;
      }
    }
    flash((await copyToClipboard(text)) ? 'تم نسخ القصيدة.' : 'تعذّر النسخ.');
  }

  return (
    <div className="mt-6 flex flex-wrap items-center gap-3">
      <button type="button" onClick={() => void share()} className={buttonClass('secondary')}>
        مشاركة
      </button>
      <button
        type="button"
        onClick={async () =>
          flash((await copyToClipboard(text)) ? 'تم نسخ القصيدة.' : 'تعذّر النسخ.')
        }
        className={buttonClass('secondary')}
      >
        نسخ القصيدة
      </button>
      {note ? (
        <span role="status" className="text-sm text-ink-soft">
          {note}
        </span>
      ) : null}
    </div>
  );
}

type PoetData = NonNullable<Awaited<ReturnType<typeof querySqlitePoet>>>;

/** A poet's poems from the archive, a page at a time, so thousands of poems never load at once. */
function usePoetPoems(slug: string, enabled: boolean) {
  const [data, setData] = useState<PoetData | null | undefined>();
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void querySqlitePoet(slug)
      .then((next) => active && setData(next))
      .catch(() => active && setData(null));
    return () => {
      active = false;
    };
  }, [enabled, slug]);

  async function loadMore() {
    setBusy(true);
    try {
      const next = await querySqlitePoet(slug, page + 1);
      if (next) {
        setData((current) =>
          current
            ? { ...next, poet: current.poet, poems: [...current.poems, ...next.poems] }
            : current,
        );
        setPage(page + 1);
      }
    } finally {
      setBusy(false);
    }
  }

  return { data, busy, loadMore };
}

function PoemRows({
  data,
  busy,
  loadMore,
  skip,
}: {
  data: PoetData;
  busy: boolean;
  loadMore: () => Promise<void>;
  skip?: ReadonlySet<string>;
}) {
  const poems = skip ? data.poems.filter((poem) => !skip.has(poem.slug)) : data.poems;
  return (
    <>
      <ul className="mt-6 divide-y divide-line border-y border-line">
        {poems.map((poem) => (
          <li key={poem.slug}>
            <Link
              href={`/poems/${poem.slug}`}
              className="block min-h-11 rounded-lg px-2 py-3 hover:bg-surface"
            >
              <span className="font-verse text-lg font-bold">
                {poem.titleAr ?? 'قصيدة بلا عنوان'}
              </span>
              <span className="mt-1 block text-sm text-ink-soft">
                {poem.firstSadr}
                {poem.firstAjuz ? ` … ${poem.firstAjuz}` : ''}
              </span>
              <span className="mt-1 block text-xs text-ink-soft">
                {poem.verificationStatus === 'verified' ? 'موثّق · ' : ''}
                {formatInteger(poem.verseCount)} بيت
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {data.hasMore ? (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={busy}
            className={buttonClass('secondary')}
          >
            {busy ? 'جارٍ التحميل…' : 'عرض المزيد'}
          </button>
        </div>
      ) : null}
    </>
  );
}

/**
 * On a curated poet's page, the rest of that poet's poems from the reader's archive,
 * below the curated list. Renders nothing unless the archive validates.
 */
export function ArchivePoetMore({ slug, curatedSlugs }: { slug: string; curatedSlugs: string[] }) {
  const gate = useArchiveGate();
  const { data, busy, loadMore } = usePoetPoems(slug, gate.state === 'ready');
  if (gate.state !== 'ready' || !data || data.total === 0) return null;
  const skip = new Set(curatedSlugs);
  return (
    <section aria-labelledby="archive-poems-heading" className="mt-12" data-testid="archive-poems">
      <h2 id="archive-poems-heading" className="font-verse text-2xl font-bold">
        من الأرشيف الكامل
      </h2>
      <p className="mt-1 text-sm text-ink-soft">
        {formatInteger(data.total)} قصيدة لهذا الشاعر في أرشيفك المحلي.
      </p>
      <PoemRows data={data} busy={busy} loadMore={loadMore} skip={skip} />
    </section>
  );
}

/** /poets/[slug] for a poet the curated library does not hold. */
export function ArchivePoet({ slug }: { slug: string }) {
  const gate = useArchiveGate();
  const { data, busy, loadMore } = usePoetPoems(slug, gate.state === 'ready');

  if (gate.state === 'checking' || (gate.state === 'ready' && data === undefined)) {
    return (
      <Shell>
        <p className="text-sm text-ink-soft">جارٍ فتح الأرشيف المحلي…</p>
      </Shell>
    );
  }
  if (gate.state === 'unavailable') {
    return (
      <Shell>
        <h1 className="font-verse text-3xl font-bold">الشاعر غير متاح في المكتبة الموثّقة</h1>
        <Unavailable status={gate.status} />
      </Shell>
    );
  }
  if (!data) {
    return (
      <Shell>
        <h1 className="font-verse text-3xl font-bold">شاعر غير موجود</h1>
      </Shell>
    );
  }
  const { poet } = data;
  return (
    <Shell>
      <nav aria-label="مسار التصفح" className="text-sm text-ink-soft">
        <Link href="/library" className="hover:text-ink hover:underline">
          المكتبة
        </Link>
      </nav>
      <h1 className="mt-4 font-verse text-3xl font-bold sm:text-4xl">{poet.nameAr}</h1>
      <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
        {poet.eraName ? <span>{poet.eraName}</span> : null}
        <span>— {formatInteger(data.total)} قصيدة</span>
      </p>
      <PoemRows data={data} busy={busy} loadMore={loadMore} />
    </Shell>
  );
}
