import { AppInstallPromotion } from '@/components/app-install-promotion';
import { schema } from '@workspace/db';
import { and, eq, or } from 'drizzle-orm';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BreadcrumbSeparator } from '@/components/breadcrumb-separator';
import { JsonLd } from '@/components/json-ld';
import { ShareButton } from '@/components/share-button';
import { TopicLinks } from '@/components/topic-links';
import { ButtonLink } from '@/components/ui/button';
import { Verse } from '@/components/verse';
import { poetryTopics, topicPath } from '@/content/poetry-topics';
import { getDb } from '@/lib/db';
import { formatInteger } from '@/lib/format';
import { ATTRIBUTION_LABELS } from '@/lib/labels';
import { visiblePoem } from '@/lib/library';
import { cachedWithLibrary } from '@/lib/library-cache';
import { publicMetadata, publicUrl } from '@/lib/seo';

// Render on the first visit so builds never require an already populated database.
export const revalidate = 3600;
export function generateStaticParams() {
  return [];
}

type Props = PageProps<'/library/topics/[slug]'>;

function getTopic(slug: string) {
  return poetryTopics.find((topic) => topic.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, title, description } = getTopic((await params).slug);
  return publicMetadata({ path: topicPath(slug), title, description });
}

type Picks = (typeof poetryTopics)[number]['picks'];

const getSelections = cachedWithLibrary('topic', async (picks: Picks) => {
  const { poems, poets, verses } = schema;
  const rows = await getDb()
    .select({
      poem: poems.slug,
      title: poems.titleAr,
      attribution: poems.attributionConfidence,
      poet: poets.nameAr,
      poetSlug: poets.slug,
      id: verses.id,
      position: verses.position,
      sadr: verses.sadr,
      ajuz: verses.ajuz,
    })
    .from(poems)
    .innerJoin(verses, eq(verses.poemId, poems.id))
    .innerJoin(poets, eq(poets.id, poems.poetId))
    .where(
      and(
        visiblePoem,
        eq(poems.verificationStatus, 'verified'),
        or(
          ...picks.map(({ poem, position }) =>
            and(eq(poems.slug, poem), eq(verses.position, position)),
          ),
        ),
      ),
    );

  // The order matters, especially when the next line is a reply to the previous one.
  return picks.flatMap((pick) => {
    const verse = rows.find((row) => row.poem === pick.poem && row.position === pick.position);
    return verse ? [{ ...pick, ...verse, href: `/poems/${verse.poem}#v${verse.position}` }] : [];
  });
});

const link = 'font-medium underline underline-offset-4 hover:text-rubric';

export default async function TopicPage({ params }: Props) {
  const topic = getTopic((await params).slug);
  const selections = await getSelections(topic.picks);
  if (!selections.length) notFound();
  const path = topicPath(topic.slug);

  return (
    <article className="mx-auto w-full max-w-3xl px-4 pt-2 pb-6 sm:px-6 sm:pt-3 sm:pb-8">
      <JsonLd
        data={{
          '@type': 'CollectionPage',
          name: topic.title,
          url: publicUrl(path),
          inLanguage: 'ar',
          description: topic.description,
          mainEntity: {
            '@type': 'ItemList',
            itemListElement: selections.map((item, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              name: item.sadr,
              url: publicUrl(item.href),
            })),
          },
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <nav aria-label="مسار التصفح" className="flex flex-wrap items-center text-sm text-ink-soft">
          <Link href="/library" className="hover:underline">
            المكتبة
          </Link>
          <BreadcrumbSeparator />
          <Link href="/library#topics" className="hover:underline">
            مختارات الشعر العربي
          </Link>
        </nav>
        <ShareButton title={topic.title} text={topic.title} path={path} />
      </div>
      <header className="mt-1.5 space-y-2">
        <h1 className="text-balance font-verse text-3xl font-bold leading-tight sm:text-4xl">
          {topic.title}
        </h1>
        <p className="leading-relaxed text-ink-soft">{topic.intro}</p>
        {topic.action || topic.slug === 'duels' ? (
          <div className="flex flex-wrap items-center gap-2">
            {topic.action ? (
              <ButtonLink href={topic.action.href}>{topic.action.label}</ButtonLink>
            ) : null}
            {topic.slug === 'duels' ? (
              <ButtonLink variant="secondary" href="/duel-helper" prefetch={false}>
                بدايات القوافي لكل حرف
              </ButtonLink>
            ) : null}
          </div>
        ) : null}
      </header>

      <ol className="mt-3 mb-5 space-y-3 sm:mt-4 sm:space-y-4">
        {selections.map((item, i) => (
          <li key={item.id} className="manuscript-frame space-y-3 p-4 sm:p-6">
            <h2 className="flex items-center gap-3 font-verse text-xl font-bold text-rubric sm:text-2xl">
              <span className="font-sans text-sm tabular-nums">{formatInteger(i + 1)}</span>
              {item.heading}
            </h2>
            <blockquote>
              <Verse
                verseId={item.id}
                sadr={item.sadr}
                ajuz={item.ajuz}
                poetName={item.poet}
                poemTitle={item.title}
                sharePath={`/verses/${item.id}`}
              />
            </blockquote>
            <p className="text-sm leading-loose text-ink-soft">{item.note}</p>
            <div className="flex flex-wrap items-center justify-between gap-x-4 border-t border-line pt-1 text-sm">
              <span>
                {item.attribution !== 'established' ? (
                  <span className="text-ink-soft">{ATTRIBUTION_LABELS[item.attribution]} · </span>
                ) : null}
                <Link prefetch={false} href={`/poets/${item.poetSlug}`} className={link}>
                  {item.poet}
                </Link>
              </span>
              <Link
                prefetch={false}
                href={item.href}
                className="inline-flex min-h-11 items-center gap-2 font-medium text-rubric hover:underline"
              >
                اقرأ في القصيدة <span aria-hidden="true">←</span>
              </Link>
            </div>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-line py-5">
        <AppInstallPromotion>
          <ButtonLink href="/app">تطبيق ديوان على هاتفك</ButtonLink>
        </AppInstallPromotion>
        <Link className={link} href={topic.slug === 'duels' ? '/duels' : '/library'}>
          {topic.slug === 'duels' ? 'ابدأ السجال' : 'ابحث في المكتبة'}
        </Link>
      </div>
      <TopicLinks current={topic.slug} />
    </article>
  );
}
