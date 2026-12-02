import { getBrand } from '@workspace/brand';
import Link from 'next/link';
import { connection } from 'next/server';
import { CorpusStats } from '@/components/corpus-stats';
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
      href: '/library',
      place: 'المكتبة',
      line: `${formatCount(stats.verses, VERSE_FORMS)} من ${formatCount(stats.poems, POEM_FORMS)}، و${formatCount(stats.poets, POET_FORMS)}، كلها بنسبتها ومرجعها.`,
    },
    {
      clause: 'وألقِه،',
      href: signedIn ? '/feed' : '/sign-in?next=%2Ffeed',
      place: 'المجلس',
      line: 'انشر بيتًا تحبه أو من نظمك، وأرفق إلقاءك بصوتك.',
    },
    {
      clause: 'وساجِل به.',
      href: signedIn ? '/duels' : '/sign-in?next=%2Fduels',
      place: 'السجال',
      line: 'بيت ببيت مع صديق، أو مع خصم افتراضي.',
    },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6">
      <div className="pt-10 pb-10 sm:pt-16 sm:pb-14">
        {verse ? (
          <VerseShowcase initialVerse={verse} />
        ) : (
          <p className="mx-auto max-w-xl rounded-(--radius-sheet) border border-line bg-surface p-6 text-center text-ink-soft">
            لا توجد أبيات موثّقة بعد. شغّل <code dir="ltr">pnpm db:seed</code> لإضافة المجموعة الأولى.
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
            <span className="flex items-center gap-2.5 text-sm font-medium text-ink">
              <span aria-hidden="true" className="size-1.5 rotate-45 bg-rubric" />
              <span>الورد اليومي: بيت اليوم وتحدّي «أكمل البيت»</span>
            </span>
            <span className="text-sm text-ink-soft transition-colors group-hover:text-rubric">
              العب ←
            </span>
          </Link>
        </div>
      </div>

      <nav
        aria-labelledby="home-doors"
        className="border-t border-line pt-12 pb-16 sm:pt-16 sm:pb-24"
      >
        <h1 id="home-doors" className="sr-only">
          {brand.tagline}
        </h1>
        <ol className="tagline-doors">
          {doors.map((door) => (
            <li key={door.href}>
              <Link href={door.href} className="tagline-door group">
                <span className="tagline-clause">{door.clause}</span>
                <span className="mt-3 block text-base font-semibold text-ink">{door.place}</span>
                <span className="mt-1 block max-w-[34ch] text-sm text-ink-soft">{door.line}</span>
              </Link>
            </li>
          ))}
        </ol>
        <p className="mx-auto mt-12 max-w-[52ch] text-center text-sm text-ink-soft">
          كل بيت هنا منسوب إلى قائله ومرجعه. وما لم نتحقق منه نقول ذلك صراحة، ولا ننسبه إلى أحد
          بالظن.{' '}
          <Link href="/about/trust" className="text-ink underline underline-offset-4">
            كيف نوثّق الشعر
          </Link>
        </p>
      </nav>
    </div>
  );
}
