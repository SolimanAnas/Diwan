import { getBrand } from '@workspace/brand';
import Image from 'next/image';
import Link from 'next/link';
import { connection } from 'next/server';
import { CorpusStats } from '@/components/corpus-stats';
import { HomeHero } from '@/components/home-hero';
import { VerseShowcase } from '@/components/verse-showcase';
import { formatInteger } from '@/lib/format';
import { getCuratedHeroVerse, getLibraryStats } from '@/lib/library';
import { getViewer } from '@/lib/viewer';

export default async function HomePage() {
  await connection(); // A fresh verse on every visit.
  const brand = getBrand();
  const [viewer, verse, stats] = await Promise.all([
    getViewer(),
    getCuratedHeroVerse(),
    getLibraryStats(),
  ]);
  const signedIn = Boolean(viewer?.profile);

  // The three doors of the site; the first two sit side by side, the duel card spans beneath them.
  const doors = [
    {
      title: 'تصفّح الدواوين',
      lines: [
        `${formatInteger(stats.verses)} بيتًا لـ ${formatInteger(stats.poets)} شاعرًا`,
        'من عيون الشعر العربي ومصادره',
      ],
      icon: { src: '/brand/door-books-v2.webp', width: 360, height: 340 },
      href: '/library',
    },
    {
      title: 'انشر وألقِ',
      lines: ['شارك بيتًا من نظمك أو اختيارك', 'وأرفق إلقاءك الصوتي بالمجلس'],
      icon: { src: '/brand/door-majlis-v2.webp', width: 360, height: 355 },
      href: signedIn ? '/feed' : '/sign-in?next=%2Ffeed',
    },
    {
      title: 'ميدانُ السجال',
      lines: ['نازِل صديقًا أو خصمًا افتراضيًا بيتًا ببيت'],
      icon: { src: '/brand/door-swords-v2.webp', width: 360, height: 338 },
      href: signedIn ? '/duels' : '/sign-in?next=%2Fduels',
    },
  ];

  return (
    <>
      <HomeHero name={brand.name} />
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="relative -mt-3 pb-4 sm:mt-0 sm:pt-6 sm:pb-10">
          {verse ? (
            <VerseShowcase initialVerse={verse} />
          ) : (
            <p className="mx-auto max-w-xl rounded-(--radius-sheet) border border-line bg-surface p-6 text-center text-ink-soft">
              لا توجد أبيات موثّقة بعد. شغّل <code dir="ltr">pnpm db:seed</code> لإضافة المجموعة
              الأولى.
            </p>
          )}
        </div>

        <div className="space-y-3 pb-6 sm:space-y-4 sm:pb-16">
          <CorpusStats verses={stats.verses} poems={stats.poems} poets={stats.poets} />
          <Link href="/daily" className="challenge-banner" aria-label="تحدي اليوم: أكمل البيت">
            <span className="challenge-banner-text">
              <span className="challenge-banner-kicker">تحدّي اليوم</span>
              <span className="challenge-banner-title">اختبر ذاكرتك الشعرية</span>
              <span className="challenge-banner-sub">أكمل البيت</span>
            </span>
          </Link>
        </div>

        <nav
          aria-labelledby="home-doors"
          className="border-t border-line pt-4 pb-6 sm:pt-10 sm:pb-16"
        >
          <h1 id="home-doors" className="sr-only">
            {brand.tagline}
          </h1>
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
      </div>
    </>
  );
}
