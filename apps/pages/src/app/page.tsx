import { getBrand } from '@workspace/brand';
import Image from 'next/image';
import Link from 'next/link';
import { CorpusStats } from '@/components/corpus-stats';
import { HomeHero } from '@/components/home-hero';
import { VerseShowcase, type ShowcaseVerse } from '@/components/verse-showcase';
import { getLibrary } from '@/lib/corpus';
import { formatCount, POEM_FORMS, POET_FORMS, VERSE_FORMS } from '@/lib/format';
import { FULL_APP_URL, withBase } from '@/lib/paths';

export default function HomePage() {
  const brand = getBrand();
  const library = getLibrary();
  const verses: ShowcaseVerse[] = library.poems
    .filter((poem) => poem.provenance.verification.status === 'verified' && poem.verses[0]?.ajuz)
    .map((poem) => ({
      verseId: `${poem.slug}#${poem.verses[0]!.position}`,
      sadr: poem.verses[0]!.sadr,
      ajuz: poem.verses[0]!.ajuz,
      position: poem.verses[0]!.position,
      poemSlug: poem.slug,
      poemTitle: poem.titleAr,
      meterName: poem.meterName,
      rhymeLetter: poem.rhymeLetter,
      poetName: poem.poet?.nameAr ?? null,
      poetSlug: poem.poet?.slug ?? null,
      eraName: poem.poet?.era?.nameAr ?? null,
      sourceName: poem.provenance.source.title,
      sourceLocator: poem.provenance.sourceLocator,
      verificationStatus: poem.provenance.verification.status,
      textOrigin: poem.provenance.textOrigin,
      rightsStatus: poem.provenance.rightsStatus,
    }));

  // The tagline is the map of the site: each clause opens the place where it is done.
  const doors = [
    {
      clause: 'اقرأ الشعر،',
      icon: { src: withBase('/brand/door-library.webp'), width: 300, height: 242 },
      href: '/library/',
      place: 'المكتبة',
      line: `${formatCount(library.verseCount, VERSE_FORMS)} من ${formatCount(library.poems.length, POEM_FORMS)}، و${formatCount(library.poets.length, POET_FORMS)}، كلها بنسبتها ومرجعها.`,
    },
    {
      clause: 'وألقِه،',
      icon: { src: withBase('/brand/door-majlis.webp'), width: 300, height: 226 },
      href: '/feed/',
      place: 'المجلس',
      line: 'انشر بيتًا ننسبه لك من المكتبة، وردّ على القرّاء على جهازك.',
    },
    {
      clause: 'وساجِل به.',
      icon: { src: withBase('/brand/door-sijal.webp'), width: 300, height: 274 },
      href: '/duels/',
      place: 'السجال',
      line: 'بيت ببيت مع خصم افتراضي يجيب من أبيات المكتبة.',
    },
  ];

  return (
    <>
      <HomeHero name={brand.name} tagline={brand.tagline} />
      <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
        <div className="relative pt-4 pb-10 sm:pt-6 sm:pb-14">
          <VerseShowcase verses={verses} />
        </div>

        <div className="space-y-4 pb-12 sm:pb-16">
          <CorpusStats
            verses={library.verseCount}
            poems={library.poems.length}
            poets={library.poets.length}
          />
          <div className="mx-auto max-w-2xl">
            <Link
              href="/daily/"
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
    </>
  );
}
