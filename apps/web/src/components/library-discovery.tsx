import Image from 'next/image';
import Link from 'next/link';

const CARDS = [
  {
    href: '/library?poetSort=era#poets',
    title: 'العصور',
    note: 'من الجاهلي إلى الحديث',
    art: '/brand/lib-eras.webp',
    width: 203,
    height: 200,
  },
  {
    href: '/library#poets',
    title: 'الشعراء',
    note: 'تصفّح حسب الشاعر',
    art: '/brand/lib-poets.webp',
    width: 248,
    height: 200,
  },
  {
    href: '/library#meters',
    title: 'البحور',
    note: 'اكتشف حسب الوزن',
    art: '/brand/lib-meters.webp',
    width: 360,
    height: 237,
  },
  {
    href: '/library#rhymes',
    title: 'القوافي',
    note: 'تصفّح حسب حرف الروي',
    art: '/brand/lib-rhymes.webp',
    width: 96,
    height: 100,
  },
] as const;

/** Four ways into the library, each a small illustrated card that jumps to its section below, then the reader's saved list. */
export function LibraryDiscovery() {
  return (
    <>
      <ul className="mt-3 grid grid-cols-2 gap-2.5">
        {CARDS.map((card) => (
          <li key={card.title} className="min-w-0">
            <Link
              href={card.href}
              className="group flex h-[4.75rem] items-center overflow-hidden rounded-2xl border border-line/80 bg-surface ps-1.5 pe-3 shadow-[0_6px_16px_-12px_rgb(80_55_10/0.35)] transition-colors hover:border-accent sm:h-24"
            >
              <span className="min-w-0 basis-[62%]">
                <span className="block truncate font-verse text-lg font-bold leading-tight text-ink sm:text-xl">
                  {card.title}
                </span>
                <span className="mt-0.5 line-clamp-2 block text-[0.75rem] leading-snug text-ink-soft sm:text-sm">
                  {card.note}
                </span>
              </span>
              <span className="flex h-full basis-[38%] items-center justify-center py-2.5">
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
        className="mt-2.5 flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line/80 bg-surface font-verse text-lg font-bold text-ink shadow-[0_6px_16px_-12px_rgb(80_55_10/0.35)] transition-colors hover:border-accent"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-5 fill-none stroke-current text-accent"
          strokeWidth="1.8"
          strokeLinejoin="round"
        >
          <path d="M7 4h10v16l-5-3.5L7 20z" />
        </svg>
        محفوظاتي
      </Link>
    </>
  );
}
