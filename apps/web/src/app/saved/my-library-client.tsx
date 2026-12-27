'use client';

import { poemDisplayTitle } from '@/lib/poem-title';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { DuelFavoriteButton } from '@/components/duel-favorite-button';
import { FavoriteButton } from '@/components/favorite-button';
import { useMyLibrary } from '@/components/my-library-provider';
import { UiIcon } from '@/components/ui-icon';
import { buttonClass } from '@/components/ui/button';
import { Verse } from '@/components/verse';
import { duelFavoriteKey, useDuelFavorites } from '@/lib/duels/duel-favorites';
import { formatInteger } from '@/lib/format';

interface ResolvedVerse {
  id: string;
  sadr: string;
  ajuz: string | null;
  poetName: string | null;
  poetSlug: string | null;
  poemTitle: string | null;
  poemSlug: string;
}

interface ResolvedPoet {
  id: string;
  slug: string;
  nameAr: string;
  eraName: string | null;
}

interface ResolvedPoem {
  id: string;
  slug: string;
  titleAr: string | null;
  poetName: string | null;
  poetSlug: string | null;
}

type Tab = 'all' | 'verses' | 'poems' | 'poets' | 'duel';

export function MyLibraryClient({ hasPosts, initialTab }: { hasPosts: boolean; initialTab: Tab }) {
  const { signedIn, ready, failed, retry, verseIds, poetIds, poemIds, toggleVerse } =
    useMyLibrary();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [verses, setVerses] = useState<ResolvedVerse[]>([]);
  const [poets, setPoets] = useState<ResolvedPoet[]>([]);
  const [poems, setPoems] = useState<ResolvedPoem[]>([]);
  const [fetchedKey, setFetchedKey] = useState<string | null>(null);

  const duelVerses = useDuelFavorites();

  const hasAny = verseIds.length > 0 || poetIds.length > 0 || poemIds.length > 0;
  const requestKey = `${verseIds.join(',')}|${poetIds.join(',')}|${poemIds.join(',')}`;

  useEffect(() => {
    if (!ready || !hasAny) return;

    let active = true;
    fetch('/api/library/saved/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ verseIds, poetIds, poemIds }),
    })
      .then((res) =>
        res.ok
          ? (res.json() as Promise<{
              verses: ResolvedVerse[];
              poets: ResolvedPoet[];
              poems: ResolvedPoem[];
            }>)
          : null,
      )
      .then((data) => {
        if (!active || !data) return;
        setVerses(data.verses);
        setPoets(data.poets);
        setPoems(data.poems);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setFetchedKey(requestKey);
      });

    return () => {
      active = false;
    };
  }, [hasAny, poemIds, poetIds, ready, requestKey, verseIds]);

  const loading = !ready || (hasAny && fetchedKey !== requestKey);
  const visibleVerses = verses.filter((v) => verseIds.includes(v.id));
  const visiblePoets = poets.filter((p) => poetIds.includes(p.id));
  const visiblePoems = poems.filter((p) => poemIds.includes(p.id));
  const totalCount =
    visibleVerses.length + visiblePoems.length + visiblePoets.length + duelVerses.length;

  const tabClass = (active: boolean) =>
    `inline-flex min-h-9 cursor-pointer items-center rounded-full border px-3.5 text-sm font-medium transition-colors ${
      active
        ? 'border-action bg-action text-on-action'
        : 'border-line bg-surface text-ink-soft hover:border-ink-soft hover:text-ink'
    }`;

  return (
    <div className="mt-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="أقسام مكتبتي" className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('all')}
            aria-pressed={tab === 'all'}
            className={tabClass(tab === 'all')}
          >
            الكل ({formatInteger(totalCount)})
          </button>
          <button
            type="button"
            onClick={() => setTab('verses')}
            aria-pressed={tab === 'verses'}
            className={tabClass(tab === 'verses')}
          >
            الأبيات ({formatInteger(visibleVerses.length)})
          </button>
          <button
            type="button"
            onClick={() => setTab('poems')}
            aria-pressed={tab === 'poems'}
            className={tabClass(tab === 'poems')}
          >
            القصائد ({formatInteger(visiblePoems.length)})
          </button>
          <button
            type="button"
            onClick={() => setTab('poets')}
            aria-pressed={tab === 'poets'}
            className={tabClass(tab === 'poets')}
          >
            الشعراء ({formatInteger(visiblePoets.length)})
          </button>
          <button
            type="button"
            onClick={() => setTab('duel')}
            aria-pressed={tab === 'duel'}
            className={tabClass(tab === 'duel')}
          >
            أبيات السجال ({formatInteger(duelVerses.length)})
          </button>
        </nav>

        {!signedIn && !failed ? (
          <Link
            href="/sign-in?next=/saved"
            className="text-xs text-rubric underline underline-offset-4 hover:text-ink"
          >
            سجّل الدخول لمزامنة مكتبتك
          </Link>
        ) : null}
      </div>

      {tab === 'duel' || (tab === 'all' && duelVerses.length > 0) ? (
        <section aria-labelledby="my-duel-verses-heading">
          <h2 id="my-duel-verses-heading" className="font-verse text-2xl font-bold">
            أبيات السجال
          </h2>
          <p className="mt-1 text-sm text-ink-soft">محفوظة في هذا المتصفح ولا تُزامَن مع حسابك.</p>
          {duelVerses.length > 0 ? (
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {duelVerses.map((verse) => (
                <li key={duelFavoriteKey(verse)} className="py-4">
                  <Verse sadr={verse.sadr} ajuz={verse.ajuz} className="verse-compact" />
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <Link
                      prefetch={false}
                      href={`/poems/${encodeURIComponent(verse.poemSlug)}`}
                      className="min-w-0 underline underline-offset-4"
                    >
                      {[verse.poetName, poemDisplayTitle(verse.poemTitle)]
                        .filter(Boolean)
                        .join(' · ')}
                    </Link>
                    <DuelFavoriteButton verse={verse} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-ink-soft">
              اضغط القلب بجانب أي بيت موثّق في{' '}
              <Link href="/duels" className="text-rubric underline underline-offset-4">
                السجال
              </Link>{' '}
              لتحفظه هنا.
            </p>
          )}
        </section>
      ) : null}

      {tab === 'duel' ? null : failed ? (
        <div role="alert" className="py-8 text-center text-sm text-ink-soft">
          <p>تعذّر تحميل محفوظاتك. تحقّق من اتصالك.</p>
          <button
            type="button"
            onClick={retry}
            className={buttonClass('secondary', 'mt-3 min-h-10 px-4 text-sm')}
          >
            أعد المحاولة
          </button>
        </div>
      ) : !ready || loading ? (
        <p className="py-8 text-center text-sm text-ink-soft">جارٍ تحميل مكتبتك…</p>
      ) : totalCount === 0 && !hasPosts ? (
        <div className="manuscript-frame p-8 text-center text-ink-soft">
          <p>مكتبتك فارغة بعد.</p>
          <p className="mt-2 text-sm">
            اضغط مطوّلًا على أي بيت لحفظه، أو أضف شاعرًا أو قصيدة من{' '}
            <Link href="/library" className="text-ink underline underline-offset-4">
              المكتبة
            </Link>
            .
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {(tab === 'all' || tab === 'poets') && visiblePoets.length > 0 ? (
            <section aria-labelledby="my-poets-heading">
              <h2
                id="my-poets-heading"
                className="flex items-center gap-2 font-verse text-2xl font-bold"
              >
                <UiIcon name="user-heart" size="md" />
                <span>الشعراء المفضّلون</span>
              </h2>
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {visiblePoets.map((poet) => (
                  <li key={poet.id} className="flex items-center justify-between gap-3 py-3">
                    <Link
                      prefetch={false}
                      href={`/poets/${poet.slug}`}
                      className="min-w-0 flex-1 hover:text-rubric"
                    >
                      <span className="font-verse text-xl font-bold">{poet.nameAr}</span>
                      {poet.eraName ? (
                        <span className="ms-2 text-xs text-ink-soft">{poet.eraName}</span>
                      ) : null}
                    </Link>
                    <FavoriteButton
                      kind="poet"
                      targetId={poet.id}
                      label={poet.nameAr}
                      variant="icon"
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {(tab === 'all' || tab === 'poems') && visiblePoems.length > 0 ? (
            <section aria-labelledby="my-poems-heading">
              <h2
                id="my-poems-heading"
                className="flex items-center gap-2 font-verse text-2xl font-bold"
              >
                <UiIcon name="book-heart" size="md" />
                <span>القصائد المحفوظة</span>
              </h2>
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {visiblePoems.map((poem) => (
                  <li key={poem.id} className="flex items-center justify-between gap-3 py-3">
                    <Link
                      prefetch={false}
                      href={`/poems/${poem.slug}`}
                      className="min-w-0 flex-1 hover:text-rubric"
                    >
                      <span className="font-verse text-xl font-bold">
                        {poemDisplayTitle(poem.titleAr)}
                      </span>
                      {poem.poetName ? (
                        <span className="mt-0.5 block text-xs text-ink-soft">{poem.poetName}</span>
                      ) : null}
                    </Link>
                    <FavoriteButton
                      kind="poem"
                      targetId={poem.id}
                      label={poem.titleAr ?? 'القصيدة'}
                      variant="icon"
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {(tab === 'all' || tab === 'verses') && visibleVerses.length > 0 ? (
            <section aria-labelledby="my-verses-heading">
              <h2
                id="my-verses-heading"
                className="flex items-center gap-2 font-verse text-2xl font-bold"
              >
                <UiIcon name="doc-heart" size="md" />
                <span>الأبيات المحفوظة</span>
              </h2>
              <div className="mt-3 divide-y divide-line border-y border-line">
                {visibleVerses.map((verse) => (
                  <div key={verse.id} className="py-5">
                    <Link
                      prefetch={false}
                      href={`/verses/${verse.id}`}
                      className="block rounded-lg"
                    >
                      <Verse
                        verseId={verse.id}
                        sadr={verse.sadr}
                        ajuz={verse.ajuz}
                        className="verse-compact"
                        poetName={verse.poetName}
                        poemTitle={verse.poemTitle}
                        sharePath={`/verses/${verse.id}`}
                      />
                    </Link>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-soft">
                      <span>
                        {[verse.poetName, verse.poemTitle ? `«${verse.poemTitle}»` : null]
                          .filter(Boolean)
                          .join('، ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => void toggleVerse(verse.id)}
                        className="inline-flex cursor-pointer items-center gap-1 text-ink-soft underline underline-offset-4 hover:text-rubric"
                      >
                        <UiIcon name="trash" size="xs" />
                        <span>إزالة من مكتبتي</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
