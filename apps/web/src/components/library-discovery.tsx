import Image from 'next/image';
import Link from 'next/link';

const CARDS = [
  {
    href: '/library?poetSort=era#poets',
    title: 'العصور',
    note: 'من الجاهلي إلى الحديث',
    art: '/brand/lib-eras.webp',
    width: 190,
    height: 80,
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
    width: 333,
    height: 130,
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

/** Four ways into the library, each a small illustrated card that jumps to its section below. */
export function LibraryDiscovery() {
  return (
    <ul className="mt-3 grid grid-cols-2 gap-2.5">
      {CARDS.map((card) => (
        <li key={card.title}>
          <Link
            href={card.href}
            className="group relative flex h-[4.25rem] items-center gap-2 overflow-hidden rounded-2xl border border-line/80 bg-surface ps-2 pe-2.5 shadow-[0_6px_16px_-12px_rgb(80_55_10/0.35)] transition-colors hover:border-accent sm:h-20"
          >
            <span className="flex h-full w-[4.1rem] shrink-0 items-center justify-center sm:w-20">
              <Image
                src={card.art}
                alt=""
                width={card.width}
                height={card.height}
                sizes="80px"
                className="max-h-[3.1rem] w-full object-contain sm:max-h-14"
              />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-verse text-lg font-bold leading-tight text-ink">
                {card.title}
              </span>
              <span className="mt-0.5 block text-xs leading-snug text-ink-soft">{card.note}</span>
            </span>
            <svg
              viewBox="0 0 16 16"
              aria-hidden="true"
              className="size-4 shrink-0 text-ink-soft transition-transform group-hover:-translate-x-0.5"
            >
              <path
                d="M10 3.5 5.5 8l4.5 4.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>
        </li>
      ))}
    </ul>
  );
}
