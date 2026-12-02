import Link from 'next/link';
import { CorpusStats } from '@/components/corpus-stats';
import { VerseOfTheDay, type DayVerse } from '@/components/verse-of-the-day';
import { getLibrary } from '@/lib/corpus';
import { formatCount, POEM_FORMS, POET_FORMS, VERSE_FORMS } from '@/lib/format';
import { FULL_APP_URL } from '@/lib/paths';

export default function HomePage() {
  const library = getLibrary();
  // Opening verses of complete, verified poems make the best verse of the day.
  const verses: DayVerse[] = library.poems
    .filter((poem) => poem.provenance.verification.status === 'verified' && poem.verses[0]?.ajuz)
    .map((poem) => ({
      sadr: poem.verses[0]!.sadr,
      ajuz: poem.verses[0]!.ajuz,
      poemSlug: poem.slug,
      position: 1,
      poetName: poem.poet?.nameAr ?? null,
      poemTitle: poem.titleAr,
    }));

  return (
    <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
      <section aria-label="بيت اليوم" className="pt-14 pb-10 sm:pt-20 sm:pb-14">
        <VerseOfTheDay verses={verses} />
      </section>

      <div className="pb-12 sm:pb-16">
        <CorpusStats
          verses={library.verseCount}
          poems={library.poems.length}
          poets={library.poets.length}
        />
      </div>

      <ul className="tagline-doors border-t border-line py-12 sm:py-16">
        <li>
          <Link href="/library/" className="tagline-door">
            <span className="tagline-clause">اقرأ الشعر</span>
            <span className="mt-2 block text-ink-soft">
              {formatCount(library.poems.length, POEM_FORMS)} بنسبتها ومراجعها
            </span>
          </Link>
        </li>
        <li>
          <Link href="/feed/" className="tagline-door">
            <span className="tagline-clause">شارك في المجلس</span>
            <span className="mt-2 block text-ink-soft">
              انشر بيتًا ننسبه لك من المكتبة، وردّ على القرّاء
            </span>
          </Link>
        </li>
        <li>
          <Link href="/duels/" className="tagline-door">
            <span className="tagline-clause">ساجل خصمك</span>
            <span className="mt-2 block text-ink-soft">سجال الأبيات مع خصم افتراضي على جهازك</span>
          </Link>
        </li>
        <li>
          <Link href="/daily/" className="tagline-door">
            <span className="tagline-clause">أكمل البيت</span>
            <span className="mt-2 block text-ink-soft">تحدٍّ جديد كل يوم وسلسلة أيام</span>
          </Link>
        </li>
        <li>
          <Link href="/library/#search" className="tagline-door">
            <span className="tagline-clause">ابحث عن بيت</span>
            <span className="mt-2 block text-ink-soft">
              في {formatCount(library.verseCount, VERSE_FORMS)}، بالتشكيل أو بدونه
            </span>
          </Link>
        </li>
        <li>
          <Link href="/library/#poets" className="tagline-door">
            <span className="tagline-clause">تعرّف على الشعراء</span>
            <span className="mt-2 block text-ink-soft">
              {formatCount(library.poets.length, POET_FORMS)} من الجاهلية إلى العصر الحديث
            </span>
          </Link>
        </li>
      </ul>

      <p className="mx-auto mb-16 max-w-xl text-center text-sm text-ink-soft">
        هذه نسخة تعمل على جهازك دون خادم، وتعمل دون اتصال بعد أول زيارة. جلستك هي هذا المتصفح،
        والمجلس فيه منشورات تجريبية، والسجال مع خصم افتراضي. للمنشورات والسجالات الحقيقية مع الناس
        واستخدام الصوت، استخدم التطبيق الكامل
        {FULL_APP_URL ? (
          <>
            {' '}
            (
            <a href={FULL_APP_URL} className="underline underline-offset-4">
              افتحه
            </a>
            )
          </>
        ) : null}
        .
      </p>
    </div>
  );
}
