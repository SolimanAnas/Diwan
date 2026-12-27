import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { PageHero } from '@/components/page-hero';
import { formatCount, formatHijriGregorian, formatInteger, POEM_FORMS } from '@/lib/format';
import type { PoetBioListItem } from '@/lib/library';
import { cachedPoetBios } from '@/lib/library-cache';
import { publicMetadata } from '@/lib/seo';

export const metadata: Metadata = publicMetadata({
  path: '/poets',
  title: 'سير الشعراء العرب ودواوينهم',
  description: 'سِيَر الشعراء العرب موثّقةً بمراجعها، من الجاهلية إلى العصر الحديث.',
});

const NO_ERA = 'unknown';

function groupByEra(
  list: PoetBioListItem[],
): { slug: string; name: string; poets: PoetBioListItem[] }[] {
  const groups = new Map<string, { slug: string; name: string; poets: PoetBioListItem[] }>();
  for (const poet of list) {
    const slug = poet.eraSlug ?? NO_ERA;
    const group = groups.get(slug) ?? { slug, name: poet.eraName ?? 'عصر غير محدد', poets: [] };
    group.poets.push(poet);
    groups.set(slug, group);
  }
  return [...groups.values()];
}

function PoetCard({ poet }: { poet: PoetBioListItem }) {
  const years = formatHijriGregorian(poet.deathYearAh, poet.deathYearCe);
  return (
    <li className="min-w-0">
      <Link
        prefetch={false}
        href={`/poets/${poet.slug}`}
        className="manuscript-frame group flex h-full flex-col gap-1.5 p-4 transition-colors hover:border-ink-soft"
      >
        <span className="font-verse text-xl font-bold leading-snug group-hover:underline underline-offset-4">
          {poet.nameAr}
        </span>
        {poet.epithet ? <span className="text-sm font-medium text-ink">{poet.epithet}</span> : null}
        <span className="text-xs text-ink-soft">
          {[years ? `ت ${years}` : null, poet.birthplace, formatCount(poet.poemCount, POEM_FORMS)]
            .filter(Boolean)
            .join(' · ')}
        </span>
        <span className="line-clamp-3 text-[0.95rem] leading-relaxed text-ink-soft">
          {poet.bio}
        </span>
        {poet.knownFor.length > 0 ? (
          <span className="mt-auto flex flex-wrap gap-1.5 pt-1">
            {poet.knownFor.slice(0, 2).map((item) => (
              <span
                key={item}
                className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs text-ink-soft"
              >
                {item}
              </span>
            ))}
          </span>
        ) : null}
      </Link>
    </li>
  );
}

export default async function PoetBiographiesPage() {
  // Never at build time: a build without a database would publish an empty list until the next one.
  await connection();
  const poets = await cachedPoetBios();
  const eras = groupByEra(poets);

  return (
    <>
      <PageHero
        src="/brand/library-banner2.webp"
        darkSrc="/brand/library-banner-dark.webp"
        width={1200}
        height={298}
        title="سير الشعراء"
        tagline="سيرة كل شاعر، موثّقة بمرجعها"
      />
      <div className="mx-auto w-full max-w-5xl px-4 pt-3 pb-24 sm:px-6">
        {poets.length === 0 ? (
          <p className="manuscript-frame p-4 text-center text-ink-soft">لا توجد سير منشورة بعد.</p>
        ) : (
          <>
            <nav aria-label="العصور" className="-mx-1 overflow-x-auto px-1 pb-1">
              <ol className="flex w-max min-w-full gap-1.5">
                {eras.map((era) => (
                  <li key={era.slug}>
                    <a
                      href={`#era-${era.slug}`}
                      className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface px-3 text-sm text-ink-soft transition-colors hover:border-gilt hover:text-ink"
                    >
                      {era.name}
                      <span className="text-gilt tabular-nums">
                        {formatInteger(era.poets.length)}
                      </span>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>

            <p className="mt-2 text-sm text-ink-soft">
              {formatInteger(poets.length)} شاعرًا لهم سيرة منشورة. لا ننشر سيرة إلا بمرجع موثّق.
            </p>

            <div className="mt-4 space-y-8">
              {eras.map((era) => (
                <section
                  key={era.slug}
                  id={`era-${era.slug}`}
                  aria-labelledby={`era-${era.slug}-title`}
                  className="scroll-mt-20"
                >
                  <h2 id={`era-${era.slug}-title`} className="font-verse text-2xl font-bold">
                    {era.name}
                  </h2>
                  <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                    {era.poets.map((poet) => (
                      <PoetCard key={poet.slug} poet={poet} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}
