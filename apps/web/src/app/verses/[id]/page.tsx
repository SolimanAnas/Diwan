import { BreadcrumbSeparator } from '@/components/breadcrumb-separator';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { ProvenancePanel } from '@/components/provenance-panel';
import { ReadingFontScope } from '@/components/reading-font-scope';
import { ReportButton } from '@/components/report-button';
import { ShareButton } from '@/components/share-button';
import { TrustMarks } from '@/components/trust-marks';
import { SaveVerseButton } from '@/components/save-verse-button';
import { ButtonLink, buttonClass } from '@/components/ui/button';
import { Verse } from '@/components/verse';
import { formatInteger } from '@/lib/format';
import { getVersePage } from '@/lib/library';
import { isVerseSaved } from '@/lib/posts';
import { getVerseGlosses } from '@/lib/verse-glossary';
import { getViewer } from '@/lib/viewer';
import { publicMetadata } from '@/lib/seo';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

const loadVerse = cache(async (id: string) => (UUID_RE.test(id) ? getVersePage(id) : null));

export async function generateMetadata({ params }: PageProps<'/verses/[id]'>): Promise<Metadata> {
  const verse = await loadVerse((await params).id);
  if (!verse) return { title: 'بيت غير موجود' };
  const text = verse.ajuz ? `${verse.sadr} … ${verse.ajuz}` : verse.sadr;
  return publicMetadata({
    path: `/verses/${verse.id}`,
    type: 'article',
    title: verse.poet ? `${verse.poet.nameAr}: ${verse.sadr}` : verse.sadr,
    description: text,
  });
}

export default async function VersePage({ params }: PageProps<'/verses/[id]'>) {
  const verse = await loadVerse((await params).id);
  if (!verse) notFound();
  const glosses = getVerseGlosses(verse.poem.slug, verse.sadr, verse.ajuz);
  const shareText = verse.ajuz ? `${verse.sadr} … ${verse.ajuz}` : verse.sadr;
  const viewer = await getViewer();
  const saved = viewer?.profile ? await isVerseSaved(viewer.user.id, verse.id) : false;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <nav aria-label="مسار التصفح" className="text-sm text-ink-soft">
        <Link href="/library" className="hover:text-ink hover:underline">
          المكتبة
        </Link>
        {verse.poet ? (
          <>
            <BreadcrumbSeparator />
            <Link href={`/poets/${verse.poet.slug}`} className="hover:text-ink hover:underline">
              {verse.poet.nameAr}
            </Link>
          </>
        ) : null}
        <BreadcrumbSeparator />
        <Link href={`/poems/${verse.poem.slug}`} className="hover:text-ink hover:underline">
          {verse.poem.titleAr ?? 'القصيدة'}
        </Link>
      </nav>

      <ReadingFontScope baseRem={1.85}>
        <figure className="manuscript-frame mt-4 px-5 py-8 sm:px-10 sm:py-12">
          <div aria-hidden="true" className="mb-6 flex items-center justify-center gap-3">
            <span className="h-px w-10 bg-line" />
            <span className="size-1.5 rotate-45 bg-rubric/80" />
            <span className="h-px w-10 bg-line" />
          </div>
          <h1 className="sr-only">
            بيت {verse.poet ? `لـ${verse.poet.nameAr}` : 'مجهول القائل'}: {verse.sadr}
          </h1>
          <Verse
            glosses={glosses}
            verseId={verse.id}
            sadr={verse.sadr}
            ajuz={verse.ajuz}
            poetName={verse.poet?.nameAr}
            poemTitle={verse.poem.titleAr}
            sharePath={`/verses/${verse.id}`}
          />
          <figcaption className="mt-8 space-y-1 text-center">
            <p className="font-verse text-2xl font-bold">
              {verse.poet ? (
                <Link
                  href={`/poets/${verse.poet.slug}`}
                  className="hover:underline underline-offset-8"
                >
                  {verse.poet.nameAr}
                </Link>
              ) : (
                'مجهول القائل'
              )}
            </p>
            <p className="text-ink-soft">
              من{' '}
              <Link
                href={`/poems/${verse.poem.slug}#v${verse.position}`}
                className="hover:text-ink hover:underline"
              >
                «{verse.poem.titleAr ?? 'القصيدة'}»
              </Link>
              {verse.sourceLine !== null ? `، البيت ${formatInteger(verse.sourceLine)}` : ''}
            </p>
            <TrustMarks catalogued provenance={verse.provenance} className="justify-center pt-2" />
          </figcaption>
        </figure>
      </ReadingFontScope>

      <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
        {viewer?.profile ? (
          <>
            <ButtonLink href={`/compose?verse=${verse.id}`} className="min-h-11 px-4 text-sm">
              انشره في المجلس
            </ButtonLink>
            <SaveVerseButton verseId={verse.id} initiallySaved={saved} />
          </>
        ) : null}
        <ShareButton
          title={verse.poet?.nameAr ?? 'بيت من الشعر'}
          text={shareText}
          path={`/verses/${verse.id}`}
          verse={{
            sadr: verse.sadr,
            ajuz: verse.ajuz,
            poetName: verse.poet?.nameAr,
            poemTitle: verse.poem.titleAr,
          }}
        />
      </div>

      <nav
        aria-label="أبيات القصيدة"
        className="mt-10 flex items-center justify-between gap-4 border-t border-line pt-6"
      >
        {verse.previous ? (
          <Link href={`/verses/${verse.previous.id}`} className={buttonClass('quiet')} rel="prev">
            البيت السابق
          </Link>
        ) : (
          <span />
        )}
        {verse.next ? (
          <Link href={`/verses/${verse.next.id}`} className={buttonClass('quiet')} rel="next">
            البيت التالي
          </Link>
        ) : (
          <span />
        )}
      </nav>

      <div className="mx-auto mt-8 max-w-2xl">
        <ProvenancePanel
          poet={verse.poet}
          poem={verse.poem}
          rhymeLetter={verse.rhymeLetter}
          provenance={verse.provenance}
          summary="عن هذا البيت ومصدره"
          footer={
            <ReportButton
              target={{ type: 'verse', id: verse.id }}
              returnTo={`/verses/${verse.id}`}
            />
          }
        />
      </div>
    </div>
  );
}
