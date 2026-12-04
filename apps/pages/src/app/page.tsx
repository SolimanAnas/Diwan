import { getBrand } from '@workspace/brand';
import Image from 'next/image';
import Link from 'next/link';
import { HomeHero } from '@/components/home-hero';
import { MyLibraryDoor } from '@/components/library-switch';
import { CorpusStats } from '@/components/corpus-stats';
import { VerseOfTheDay, type DayVerse } from '@/components/verse-of-the-day';
import { getLibrary } from '@/lib/corpus';
import { formatCount, POEM_FORMS, POET_FORMS, VERSE_FORMS } from '@/lib/format';
import { FULL_APP_URL, withBase } from '@/lib/paths';

export default function HomePage() {
  const brand = getBrand();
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
    <>
      <HomeHero name={brand.name} tagline={brand.tagline} />
      <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
        <section aria-label="بيت اليوم" className="relative pt-4 pb-8 sm:pt-6 sm:pb-14">
          <VerseOfTheDay verses={verses} />
        </section>

        <div className="pb-8 sm:pb-12">
          <CorpusStats
            verses={library.verseCount}
            poems={library.poems.length}
            poets={library.poets.length}
          />
        </div>

        <ul className="index-doors">
          <li>
            <Link href="/library/" className="index-door">
              <Image
                src={withBase('/brand/door-library.webp')}
                alt=""
                width={300}
                height={242}
                className="index-door-icon"
              />
              <span className="index-door-body">
                <span className="index-door-title">اقرأ الشعر</span>
                <span className="index-door-hint">
                  {formatCount(library.poems.length, POEM_FORMS)} بنسبتها ومراجعها
                </span>
              </span>
            </Link>
          </li>
          <li>
            <MyLibraryDoor />
          </li>
          <li>
            <Link href="/feed/" className="index-door">
              <Image
                src={withBase('/brand/door-majlis.webp')}
                alt=""
                width={300}
                height={226}
                className="index-door-icon"
              />
              <span className="index-door-body">
                <span className="index-door-title">شارك في المجلس</span>
                <span className="index-door-hint">
                  انشر بيتًا ننسبه لك من المكتبة، وردّ على القرّاء
                </span>
              </span>
            </Link>
          </li>
          <li>
            <Link href="/duels/" className="index-door">
              <Image
                src={withBase('/brand/door-sijal.webp')}
                alt=""
                width={300}
                height={274}
                className="index-door-icon"
              />
              <span className="index-door-body">
                <span className="index-door-title">ساجل خصمك</span>
                <span className="index-door-hint">سجال الأبيات مع خصم افتراضي على جهازك</span>
              </span>
            </Link>
          </li>
          <li>
            <Link href="/daily/" className="index-door">
              <span className="index-door-body">
                <span className="index-door-title">أكمل البيت</span>
                <span className="index-door-hint">تحدٍّ جديد كل يوم وسلسلة أيام</span>
              </span>
            </Link>
          </li>
          <li>
            <Link href="/library/#search" className="index-door">
              <span className="index-door-body">
                <span className="index-door-title">ابحث عن بيت</span>
                <span className="index-door-hint">
                  في {formatCount(library.verseCount, VERSE_FORMS)}، بالتشكيل أو بدونه
                </span>
              </span>
            </Link>
          </li>
          <li>
            <Link href="/library/#poets" className="index-door">
              <span className="index-door-body">
                <span className="index-door-title">تعرّف على الشعراء</span>
                <span className="index-door-hint">
                  {formatCount(library.poets.length, POET_FORMS)} من الجاهلية إلى العصر الحديث
                </span>
              </span>
            </Link>
          </li>
        </ul>

        <p className="mx-auto mb-16 mt-10 max-w-xl text-center text-sm text-ink-soft">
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
    </>
  );
}
