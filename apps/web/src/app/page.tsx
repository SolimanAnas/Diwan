import { getBrand } from '@workspace/brand';
import Image from 'next/image';
import Link from 'next/link';
import { connection } from 'next/server';
import { CorpusStats } from '@/components/corpus-stats';
import { HomeHero } from '@/components/home-hero';
import { VerseShowcase } from '@/components/verse-showcase';
import { formatCount, POEM_FORMS, POET_FORMS, VERSE_FORMS } from '@/lib/format';
import { getLibraryStats, getRandomVerifiedVerse } from '@/lib/library';
import { getViewer } from '@/lib/viewer';

export default async function HomePage() {
  await connection(); // A fresh verse on every visit.
  const brand = getBrand();
  const [viewer, verse, stats] = await Promise.all([
    getViewer(),
    getRandomVerifiedVerse(),
    getLibraryStats(),
  ]);
  const signedIn = Boolean(viewer?.profile);

  // The tagline is the map of the site: each clause opens the place where it is done.
  const doors = [
    {
      clause: 'اقرأ الشعر،',
      icon: { src: '/brand/door-library.webp', width: 300, height: 242 },
      href: '/library',
      place: 'المكتبة',
      line: `${formatCount(stats.verses, VERSE_FORMS)} من ${formatCount(stats.poems, POEM_FORMS)}، و${formatCount(stats.poets, POET_FORMS)}، كلها بنسبتها ومرجعها.`,
    },
    {
      clause: 'وألقِه،',
      icon: { src: '/brand/door-majlis.webp', width: 300, height: 226 },
      href: signedIn ? '/feed' : '/sign-in?next=%2Ffeed',
      place: 'المجلس',
      line: 'انشر بيتًا تحبه أو من نظمك، وأرفق إلقاءك بصوتك.',
    },
    {
      clause: 'وساجِل به.',
      icon: { src: '/brand/door-sijal.webp', width: 300, height: 274 },
      href: signedIn ? '/duels' : '/sign-in?next=%2Fduels',
      place: 'السجال',
      line: 'بيت ببيت مع صديق، أو مع خصم افتراضي.',
    },
  ];

  return (
    <>
      <HomeHero name={brand.name} tagline={brand.tagline} />
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="relative pt-4 pb-10 sm:pt-6 sm:pb-14">
          {verse ? (
            <VerseShowcase initialVerse={verse} />
          ) : (
            <p className="mx-auto max-w-xl rounded-(--radius-sheet) border border-line bg-surface p-6 text-center text-ink-soft">
              لا توجد أبيات موثّقة بعد. شغّل <code dir="ltr">pnpm db:seed</code> لإضافة المجموعة
              الأولى.
            </p>
          )}
        </div>

        <div className="space-y-4 pb-12 sm:pb-16">
          <CorpusStats verses={stats.verses} poems={stats.poems} poets={stats.poets} />
          <div className="mx-auto max-w-2xl">
            <Link
              href="/daily"
              className="manuscript-frame group flex items-center justify-between gap-4 px-5 py-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-rubric/50"
            >
              <span className="flex min-w-0 items-center gap-2.5 text-sm font-medium text-ink">
                <span aria-hidden="true" className="size-1.5 rotate-45 bg-rubric" />
                <span className="text-pretty">الورد اليومي: بيت اليوم وتحدّي «أكمل البيت»</span>
              </span>
              <span className="shrink-0 whitespace-nowrap text-sm text-ink-soft transition-colors group-hover:text-rubric">
                العب ←
              </span>
            </Link>
          </div>
        </div>

        <nav
          aria-labelledby="home-doors"
          className="border-t border-line pt-10 pb-10 sm:pt-14 sm:pb-16"
        >
          <h1 id="home-doors" className="sr-only">
            {brand.tagline}
          </h1>
          <ol className="tagline-doors">
            {doors.map((door) => (
              <li key={door.href}>
                <Link href={door.href} className="tagline-door group">
                  <Image
                    src={door.icon.src}
                    alt=""
                    width={door.icon.width}
                    height={door.icon.height}
                    className="tagline-icon"
                  />
                  <span className="tagline-body">
                    <span className="tagline-clause">{door.clause}</span>
                    <span className="sr-only md:not-sr-only md:mt-3 md:block md:text-base md:font-semibold md:text-ink">
                      {door.place}
                    </span>
                    <span className="mt-0.5 block text-pretty text-sm leading-6 text-ink-soft md:mx-auto md:mt-1 md:max-w-[34ch]">
                      {door.line}
                    </span>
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
