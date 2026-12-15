import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { PoemReader } from '@/components/poem-reader';
import { ArchivePoem } from '@/components/archive-views';
import { ProvenancePanel } from '@/components/provenance-panel';
import { TrustMarks } from '@/components/trust-marks';
import { poemDisplayTitle } from '@/lib/poem-title';
import { getPoemPage, getPoetProfileRecord } from '@/lib/library';
import { getPoemRecordings } from '@/lib/posts';
import { getVerseGlosses } from '@/lib/verse-glossary';
import { getViewer } from '@/lib/viewer';
import { PostCard } from '@/components/post-card';
import { ReportButton } from '@/components/report-button';
import { JsonLd } from '@/components/json-ld';
import { publicMetadata, publicUrl } from '@/lib/seo';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

const loadPoem = cache(async (slug: string) => (SLUG_RE.test(slug) ? getPoemPage(slug) : null));

export async function generateMetadata({ params }: PageProps<'/poems/[slug]'>): Promise<Metadata> {
  const poem = await loadPoem((await params).slug);
  if (!poem) return { title: 'قصيدة من الأرشيف', robots: { index: false, follow: false } };
  const title = poemDisplayTitle(poem.titleAr, poem.verses[0]?.sadr);
  const first = poem.verses[0];
  const opening = first ? [first.sadr, first.ajuz].filter(Boolean).join(' … ') : title;
  const details = [
    poem.poet?.nameAr,
    poem.meterName,
    poem.rhymeLetter && `قافية ${poem.rhymeLetter}`,
  ];
  return publicMetadata({
    path: `/poems/${poem.slug}`,
    type: 'article',
    title: poem.poet ? `${title} — ${poem.poet.nameAr}` : title,
    description: [opening, ...details].filter(Boolean).join(' · '),
  });
}

export default async function PoemPage({ params }: PageProps<'/poems/[slug]'>) {
  const { slug } = await params;
  const poem = await loadPoem(slug);
  // Not in the curated library: it may be in the reader's local archive.
  if (!poem) return SLUG_RE.test(slug) ? <ArchivePoem slug={slug} /> : notFound();

  const viewer = await getViewer();
  const viewerId = viewer?.user.id ?? null;
  // Hero-collection poems live outside the database (non-UUID ids) and cannot hold recordings.
  const recordable = UUID_RE.test(poem.id);
  const recordings = recordable
    ? await getPoemRecordings(poem.id, viewerId)
    : { posts: [], nextCursor: null };

  const poetProfile = poem.poet?.slug ? await getPoetProfileRecord(poem.poet.slug) : null;

  const name = poemDisplayTitle(poem.titleAr, poem.verses[0]?.sadr);
  const url = publicUrl(`/poems/${poem.slug}`);
  const author = poem.poet && {
    '@type': 'Person',
    name: poem.poet.nameAr,
    url: publicUrl(`/poets/${poem.poet.slug}`),
  };
  const trail = [
    { name: 'المكتبة', item: publicUrl('/library') },
    ...(author ? [{ name: author.name, item: author.url }] : []),
    { name, item: url },
  ];

  return (
    <>
      <JsonLd
        data={{
          '@graph': [
            {
              '@type': 'CreativeWork',
              genre: 'شعر عربي',
              name,
              url,
              inLanguage: 'ar',
              author:
                poem.provenance.attributionConfidence === 'established'
                  ? (author ?? undefined)
                  : undefined,
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: trail.map((entry, index) => ({
                '@type': 'ListItem',
                position: index + 1,
                ...entry,
              })),
            },
          ],
        }}
      />
      <PoemReader
        poetProfile={poetProfile}
        curated
        recordable={recordable}
        recordingCount={recordings.posts.length}
        recordings={recordings.posts.map((post) => (
          <PostCard
            canModerate={viewer?.user.role === 'admin'}
            key={post.id}
            post={post}
            signedIn={Boolean(viewer?.profile)}
          />
        ))}
        poem={{
          id: poem.id,
          slug: poem.slug,
          titleAr: poem.titleAr,
          poetName: poem.poet?.nameAr ?? null,
          poetSlug: poem.poet?.slug ?? null,
          eraName: poem.poet?.eraName ?? null,
          meterName: poem.meterName,
          rhymeLetter: poem.rhymeLetter,
          completeness: poem.completeness,
          verses: poem.verses.map((verse) => {
            const glosses = getVerseGlosses(poem.slug, verse.sadr, verse.ajuz);
            return glosses ? { ...verse, glosses } : verse;
          }),
        }}
        trust={<TrustMarks catalogued provenance={poem.provenance} className="pt-1" />}
        previousPoem={poem.previousPoem}
        nextPoem={poem.nextPoem}
      >
        <ProvenancePanel
          poet={poem.poet}
          poem={{ slug: poem.slug, titleAr: poem.titleAr, meterName: poem.meterName }}
          rhymeLetter={poem.rhymeLetter}
          provenance={poem.provenance}
          linkPoem={false}
          summary="عن هذه القصيدة ومصدرها"
          footer={
            <ReportButton target={{ type: 'poem', id: poem.id }} returnTo={`/poems/${poem.slug}`} />
          }
        />
      </PoemReader>
    </>
  );
}
