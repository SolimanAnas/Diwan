import Image from 'next/image';
import Link from 'next/link';

const CARDS = [
  {
    href: '/library?poetSort=era#poets',
    title: 'العصور',
    note: 'من الجاهلي إلى الحديث',
    art: '/brand/lib2-eras.webp',
    width: 389,
    height: 400,
  },
  {
    href: '/poets',
    title: 'سير الشعراء',
    note: 'سيرة كل شاعر وأبرز ما اشتهر به',
    art: '/brand/lib2-poets.webp',
    width: 392,
    height: 400,
  },
  {
    href: '/library#meters',
    title: 'البحور',
    note: 'اكتشف حسب الوزن',
    art: '/brand/lib2-meters.webp',
    width: 454,
    height: 400,
  },
  {
    href: '/library#rhymes',
    title: 'القوافي',
    note: 'تصفّح حسب حرف الروي',
    art: '/brand/lib2-rhymes.webp',
    width: 389,
    height: 400,
  },
] as const;

/** Four ways into the library, each a small illustrated card that jumps to its section below, then the reader's saved list. */
export function LibraryDiscovery() {
  return (
    <>
      <ul className="mt-1.5 grid grid-cols-2 gap-1.5">
        {CARDS.map((card) => (
          <li key={card.title} className="min-w-0">
            <Link
              href={card.href}
              className="group flex min-h-[4.75rem] items-center py-2 rounded-2xl border border-line/80 bg-surface ps-4 pe-3 shadow-[0_6px_16px_-12px_rgb(80_55_10/0.35)] transition-colors hover:border-accent sm:min-h-24"
            >
              <span className="min-w-0 basis-[62%]">
                <span className="block font-verse text-lg font-bold leading-tight wrap-anywhere text-ink sm:text-xl">
                  {card.title}
                </span>
                <span className="mt-0.5 block text-[0.75rem] leading-snug wrap-anywhere text-ink-soft sm:text-sm">
                  {card.note}
                </span>
              </span>
              <span className="flex h-14 min-w-0 basis-[38%] items-center justify-center sm:h-16">
                <Image
                  src={card.art}
                  alt=""
                  width={card.width}
                  height={card.height}
                  sizes="80px"
                  className="max-h-full max-w-full object-contain"
                />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href="/saved"
        className="mt-1.5 flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-line/80 bg-surface font-verse text-lg font-bold text-ink shadow-[0_6px_16px_-12px_rgb(80_55_10/0.35)] transition-colors hover:border-accent"
      >
        <Image
          src="/brand/lib2-saved.webp"
          alt=""
          width={415}
          height={400}
          sizes="40px"
          className="h-8 w-auto"
        />
        محفوظاتي
      </Link>
    </>
  );
}
