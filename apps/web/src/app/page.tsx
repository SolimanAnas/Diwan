import { getBrand } from '@workspace/brand';
import Image from 'next/image';
import Link from 'next/link';
import { connection } from 'next/server';
import { AppInstallPromotion } from '@/components/app-install-promotion';
import { CorpusStats } from '@/components/corpus-stats';
import { HomeHero } from '@/components/home-hero';
import { VerseShowcase } from '@/components/verse-showcase';
import { formatInteger } from '@/lib/format';
import { getCuratedHeroVerse, getLibraryStats } from '@/lib/library';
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
  const [verse, stats] = await Promise.all([getCuratedHeroVerse(), getLibraryStats()]);

  // The three doors of the site; the first two sit side by side, the duel card spans beneath them.
  const doors = [
    {
      title: 'تصفّح الدواوين',
      lines: [
        `${formatInteger(stats.verses)} بيتًا لـ ${formatInteger(stats.poets)} شاعرًا`,
        'المختارات والأرشيف الكامل',
      ],
      icon: { src: '/brand/door-books-v2.webp', width: 360, height: 340 },
      href: '/library',
    },
    {
      title: 'انشر وألقِ',
      lines: ['شارك بيتًا من نظمك أو اختيارك', 'وأرفق إلقاءك الصوتي بالمجلس'],
      icon: { src: '/brand/door-majlis-v2.webp', width: 360, height: 355 },
      // The majlis is open to read; posting asks guests to sign in there.
      href: '/feed',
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
              لا توجد أبيات موثّقة بعد. شغّل <code dir="ltr">pnpm db:seed</code> لإضافة المجموعة
              الأولى.
            </p>
          )}
        </div>

        <div className="space-y-3 pb-3 sm:space-y-4 sm:pb-4">
          <CorpusStats verses={stats.verses} poems={stats.poems} poets={stats.poets} />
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
              <li key={door.href}>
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

        <section aria-labelledby="home-selections" className="mx-auto max-w-3xl pb-4 sm:pb-6">
          <div className="manuscript-frame rounded-2xl p-3 sm:p-4">
            <h2 id="home-selections" className="mb-1 font-verse text-xl font-bold sm:text-2xl">
              من مختارات الشعر العربي
            </h2>
            <ul className="divide-y divide-line/60 sm:grid sm:grid-cols-3 sm:gap-2 sm:divide-y-0">
              {[
                { title: 'قفا نبكِ', poet: 'معلّقة امرئ القيس', slug: 'imru-al-qays-muallaqa' },
                { title: 'على قدر أهل العزم', poet: 'المتنبي', slug: 'mutanabbi-ala-qadr' },
                {
                  title: 'إرادة الحياة',
                  poet: 'أبو القاسم الشابي',
                  slug: 'shabbi-iradat-al-hayat',
                },
              ].map(({ title, poet, slug }) => (
                <li key={slug}>
                  <Link
                    href={`/poems/${slug}`}
                    prefetch={false}
                    className="flex min-h-11 flex-wrap items-baseline justify-between gap-x-2 rounded-lg px-1.5 py-2 hover:bg-paper hover:text-rubric sm:h-full sm:flex-col sm:justify-center sm:border sm:border-line sm:bg-paper/40 sm:px-3"
                  >
                    <span className="font-verse text-lg leading-tight font-bold">{title}</span>
                    <span className="text-xs text-ink-soft">{poet}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <nav
              aria-label="تصفّح الشعر"
              className="mt-2 grid grid-cols-3 gap-1.5 border-t border-line/60 pt-2 text-center text-xs leading-tight font-medium sm:text-sm"
            >
              <Link
                href="/library#topics"
                aria-label="المختارات حسب الموضوع"
                className="flex min-h-11 items-center justify-center rounded-lg border border-line bg-paper px-1 text-rubric hover:border-rubric"
              >
                حسب الموضوع
              </Link>
              <Link
                href="/poets"
                className="flex min-h-11 items-center justify-center rounded-lg border border-line bg-paper px-1 hover:border-rubric hover:text-rubric"
              >
                سير الشعراء
              </Link>
              <Link
                href="/matun"
                className="flex min-h-11 items-center justify-center rounded-lg border border-line bg-paper px-1 hover:border-rubric hover:text-rubric"
              >
                المتون العلمية
              </Link>
            </nav>
          </div>
          <AppInstallPromotion>
            <Link
              href="/app"
              className="mt-2 flex min-h-12 items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2 text-start transition-colors hover:border-ink-soft"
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
        </section>
      </div>
    </>
  );
}
