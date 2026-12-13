import { getBrand } from '@workspace/brand';
import Image from 'next/image';
import Link from 'next/link';
import { connection } from 'next/server';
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

        <section className="mx-auto max-w-2xl space-y-4 pb-10 text-center sm:pb-16">
          <h2 className="font-verse text-2xl font-bold sm:text-3xl">من مختارات الشعر العربي</h2>
          <p className="text-balance leading-loose text-ink-soft">
            ابدأ بقراءة{' '}
            <Link
              prefetch={false}
              href="/poems/imru-al-qays-muallaqa"
              className="text-ink underline underline-offset-4"
            >
              معلّقة امرئ القيس
            </Link>
            ، أو{' '}
            <Link
              prefetch={false}
              href="/poems/mutanabbi-ala-qadr"
              className="text-ink underline underline-offset-4"
            >
              «على قدر أهل العزم» للمتنبي
            </Link>
            ، أو{' '}
            <Link
              prefetch={false}
              href="/poems/shabbi-iradat-al-hayat"
              className="text-ink underline underline-offset-4"
            >
              «إرادة الحياة» لأبي القاسم الشابي
            </Link>
            . وتصفّح{' '}
            <Link href="/poets" className="text-ink underline underline-offset-4">
              سير الشعراء
            </Link>{' '}
            و
            <Link href="/matun" className="text-ink underline underline-offset-4">
              المتون العلمية وشروحها
            </Link>
            .
          </p>
          <Link
            href="/library#topics"
            className="inline-flex min-h-11 items-center gap-2 font-medium text-rubric hover:underline"
          >
            تصفّح مختارات الشعر العربي حسب الموضوع <span aria-hidden="true">←</span>
          </Link>
          <Link
            href="/app"
            className="manuscript-frame flex items-center gap-3 px-4 py-3 text-start transition-colors hover:border-ink-soft"
          >
            <Image
              src={brand.assets.icon192}
              alt=""
              width={48}
              height={48}
              className="rounded-xl"
            />
            <span className="flex-1">
              <span className="block font-semibold">تطبيق {brand.name} على هاتفك</span>
              <span className="text-sm text-ink-soft">جرّب نسخة أندرويد أو ثبّت تطبيق الويب</span>
            </span>
            <span aria-hidden="true" className="text-xl">
              ←
            </span>
          </Link>
        </section>
      </div>
    </>
  );
}
