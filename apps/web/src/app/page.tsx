import { getBrand } from '@workspace/brand';
import Image from 'next/image';
import Link from 'next/link';
import { connection } from 'next/server';
import { AppInstallPromotion } from '@/components/app-install-promotion';
import { CorpusStats } from '@/components/corpus-stats';
import { HomeHero } from '@/components/home-hero';
import { VerseShowcase } from '@/components/verse-showcase';
import { formatInteger } from '@/lib/format';
import { getHeroVerse, getLibraryStats } from '@/lib/library';
import { LibraryPublicationUnavailable } from '@/lib/published-library';
import { JsonLd } from '@/components/json-ld';
import { publicMetadata, publicUrl } from '@/lib/seo';

const description =
  'اقرأ قصائد الشعر العربي من المعلقات إلى الشعر الحديث، وابحث عن بيت بقافيته أو باسم شاعره. تعرّف على سير الشعراء، واستمع للإلقاء وجرّب تحدي أكمل البيت.';

export const metadata = publicMetadata({
  path: '/',
  title: 'مكتبة الشعر العربي وقصائد الشعراء',
  description,
});

export default async function HomePage() {
  await connection(); // A fresh verse on every visit.
  const brand = getBrand();
  const [verse, stats] = await Promise.all([getHeroVerse(), getLibraryStats()]).catch((error) => {
    if (!(error instanceof LibraryPublicationUnavailable)) throw error;
    return [null, null] as const;
  });

  // Three reading/community doors share one row; the duel keeps its full-width card.
  const doors = [
    {
      title: 'دواوين الشعر',
      lines: [
        stats
          ? `${formatInteger(stats.verses)} بيتًا لـ ${formatInteger(stats.poets)} شاعرًا`
          : 'مكتبة الشعر العربي',
        'المختارات والأرشيف الكامل',
      ],
      icon: { src: '/brand/door-books-v2.webp', width: 360, height: 340 },
      href: '/library',
    },
    {
      title: 'مجلس الشعر',
      lines: ['شارك بيتًا أو إلقاءً'],
      icon: { src: '/brand/door-majlis-v2.webp', width: 360, height: 355 },
      // The majlis is open to read; posting asks guests to sign in there.
      href: '/feed',
    },
    {
      title: 'درر شعرية',
      lines: ['مختارات حسب الموضوع'],
      icon: { src: '/brand/door-poetry-gems.webp', width: 344, height: 360 },
      href: '/library#topics',
    },
    {
      title: 'ميدانُ السجال',
      lines: ['نازِل صديقًا أو خصمًا افتراضيًا بيتًا ببيت'],
      icon: { src: '/brand/door-swords-v2.webp', width: 360, height: 338 },
      href: '/duels',
    },
  ];

  return (
    <>
      <JsonLd
        data={{
          '@type': 'WebSite',
          name: brand.name,
          alternateName: 'Diwan',
          url: publicUrl('/'),
          inLanguage: 'ar',
          description,
        }}
      />
      <HomeHero name={brand.name} />
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="relative -mt-6 pb-4 sm:-mt-10 sm:pt-6 sm:pb-10">
          {verse ? (
            <VerseShowcase initialVerse={verse} />
          ) : (
            <p className="mx-auto max-w-xl rounded-(--radius-sheet) border border-line bg-surface p-6 text-center text-ink-soft">
              {stats
                ? 'لا توجد أبيات موثّقة بعد.'
                : 'المكتبة غير متاحة مؤقتًا. أعد المحاولة بعد قليل.'}
            </p>
          )}
        </div>

        <div className="space-y-3 pb-3 sm:space-y-4 sm:pb-4">
          {stats && <CorpusStats verses={stats.verses} poems={stats.poems} poets={stats.poets} />}
          <Link href="/daily" className="challenge-banner" aria-label="تحدي اليوم: أكمل البيت">
            <span className="challenge-banner-text">
              <span className="challenge-banner-kicker">تحدّي اليوم</span>
              <span className="challenge-banner-title">اختبر ذاكرتك الشعرية</span>
              <span className="challenge-banner-sub">أكمل البيت</span>
            </span>
          </Link>
        </div>

        <nav aria-labelledby="home-doors" className="pb-6 sm:pb-10">
          <h2 id="home-doors" className="sr-only">
            {brand.tagline}
          </h2>
          <ol className="door-cards">
            {doors.map((door) => (
              <li key={door.href} className={door.href === '/duels' ? 'door-duel' : 'door-primary'}>
                <Link href={door.href} className="door-card">
                  <span className="door-body">
                    <span className="door-title">{door.title}</span>
                    <span className="door-sub">
                      {door.lines.map((line) => (
                        <span key={line}>{line}</span>
                      ))}
                    </span>
                  </span>
                  <Image
                    src={door.icon.src}
                    alt=""
                    width={door.icon.width}
                    height={door.icon.height}
                    className="door-icon"
                  />
                  <span aria-hidden="true" className="door-go">
                    <svg
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M10 3.5 5.5 8l4.5 4.5" />
                    </svg>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mx-auto max-w-3xl pb-4 sm:pb-6">
          <AppInstallPromotion>
            <Link
              href="/app"
              className="flex min-h-12 items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2 text-start transition-colors hover:border-ink-soft"
            >
              <Image
                src={brand.assets.icon192}
                alt=""
                width={36}
                height={36}
                className="size-9 rounded-lg"
              />
              <span className="flex-1">
                <span className="block text-sm font-semibold">تطبيق {brand.name} على هاتفك</span>
                <span className="text-xs text-ink-soft">أندرويد وتطبيق الويب</span>
              </span>
              <span aria-hidden="true" className="text-xl">
                ←
              </span>
            </Link>
          </AppInstallPromotion>
        </div>
      </div>
    </>
  );
}
