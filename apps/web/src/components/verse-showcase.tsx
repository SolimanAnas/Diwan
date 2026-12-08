'use client';

import Link from 'next/link';
import { useState, type CSSProperties } from 'react';
import { copyToClipboard } from '@/lib/clipboard';
import { ATTRIBUTION_LABELS } from '@/lib/labels';
import type { FeaturedVerse } from '@/lib/library';
import { useMyLibrary } from './my-library-provider';
import { ProvenancePanel } from './provenance-panel';
import { UiIcon } from './ui-icon';
import { Verse } from './verse';
import { VerseShareSheet } from './verse-share-sheet';

/** The home page verse, its attribution, and the evidence behind it. */
export function VerseShowcase({ initialVerse }: { initialVerse: FeaturedVerse }) {
  const [verse, setVerse] = useState(initialVerse);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const { isVerseSaved, toggleVerse } = useMyLibrary();

  async function showAnother() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/verses/random?exclude=${encodeURIComponent(verse.id)}`, {
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(String(response.status));
      setVerse((await response.json()) as FeaturedVerse);
    } catch {
      setError('تعذّر جلب بيت آخر. تحقّق من الاتصال ثم حاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  }

  const { poet, poem } = verse;
  // Each half of the verse stays on one line: the type shrinks (never below a floor) until
  // the longer half fits the card. Marks above and below the letters take no width.
  const letters = (text: string) => text.replace(/[\p{M}\u0640]/gu, '').length;
  const longest = Math.max(letters(verse.sadr), letters(verse.ajuz ?? ''));
  const fit = Math.max(4.2, Math.min(8.6, 74 / (longest * 0.4)));
  const saved = isVerseSaved(verse.id);

  async function copyVerse() {
    const lines = [verse.sadr, verse.ajuz].filter(Boolean).join('\n');
    const source = [poet?.nameAr, poem.titleAr ? `«${poem.titleAr}»` : null]
      .filter(Boolean)
      .join(' — ');
    const ok = await copyToClipboard(source ? `${lines}\n— ${source}` : lines);
    setNotice(ok ? 'نُسخ البيت' : 'تعذّر النسخ');
    setTimeout(() => setNotice(null), 2500);
  }

  return (
    <section aria-labelledby="verse-heading" className="space-y-3 sm:space-y-6">
      <h2 id="verse-heading" className="sr-only">
        بيت من الديوان
      </h2>

      <figure
        key={verse.id}
        className="verse-card parchment-leaf motion-safe:animate-[verse-in_420ms_ease-out]"
        aria-live="polite"
      >
        <div
          className="verse-card-verse"
          style={{ '--verse-fit': `${fit.toFixed(2)}cqw` } as CSSProperties}
        >
          <Link
            href={`/verses/${verse.id}`}
            className="block rounded-lg transition-opacity duration-150 hover:opacity-90"
            aria-label="افتح صفحة البيت"
          >
            <Verse
              sadr={verse.sadr}
              ajuz={verse.ajuz}
              className="verse-hero"
              poetName={poet?.nameAr}
              poemTitle={poem.titleAr}
              sharePath={`/verses/${verse.id}`}
            />
          </Link>
        </div>

        <figcaption className="verse-card-caption">
          <div className="verse-card-poet">
            <p className="font-verse font-bold">
              {poet ? (
                <Link href={`/poets/${poet.slug}`} className="hover:underline underline-offset-4">
                  {poet.nameAr}
                </Link>
              ) : (
                ATTRIBUTION_LABELS.unknown
              )}
            </p>
            <button
              type="button"
              onClick={showAnother}
              disabled={loading}
              aria-label="بيت آخر"
              title="بيت آخر"
              className="verse-card-refresh"
            >
              <UiIcon
                name="refresh"
                size="sm"
                className={loading ? 'motion-safe:animate-spin' : ''}
              />
            </button>
          </div>
          {poem.titleAr ? (
            <p className="verse-card-poem">
              من{' '}
              <Link href={`/poems/${poem.slug}`} className="hover:underline underline-offset-4">
                «{poem.titleAr}»
              </Link>
            </p>
          ) : null}
        </figcaption>

        <div className="verse-card-actions">
          <button
            type="button"
            aria-pressed={saved}
            onClick={() => void toggleVerse(verse.id)}
            className={saved ? 'is-on' : ''}
          >
            <UiIcon name={saved ? 'heart-filled' : 'heart-outline'} size="xs" />
            <span>{saved ? 'في المفضلة' : 'إضافة للمفضلة'}</span>
          </button>
          <button type="button" onClick={copyVerse}>
            <UiIcon name="copy" size="xs" />
            <span>نسخ</span>
          </button>
          <button type="button" onClick={() => setShareOpen(true)}>
            <UiIcon name="share" size="xs" />
            <span>مشاركة</span>
          </button>
        </div>
      </figure>
      {notice ? (
        <p role="status" className="text-center text-sm text-ink-soft">
          {notice}
        </p>
      ) : null}
      {shareOpen ? (
        <VerseShareSheet
          open={shareOpen}
          onOpenChange={setShareOpen}
          verse={{
            verseId: verse.id,
            sadr: verse.sadr,
            ajuz: verse.ajuz,
            poetName: poet?.nameAr,
            poemTitle: poem.titleAr,
            sharePath: `/verses/${verse.id}`,
          }}
        />
      ) : null}

      <div className="mx-auto max-w-2xl space-y-3">
        <ProvenancePanel
          poet={poet}
          poem={poem}
          rhymeLetter={verse.rhymeLetter}
          provenance={verse.provenance}
          summary="عن هذا البيت ومصدره"
        />
        {error ? (
          <p role="alert" className="text-center text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
