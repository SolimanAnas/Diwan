import Image from 'next/image';
import Link from 'next/link';
import { UiIcon } from './ui-icon';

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
    note: 'حياتهم وأشهر قصائدهم',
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

const shortcut =
  'flex min-h-12 min-w-0 items-center justify-center gap-1.5 rounded-2xl border border-line/80 bg-surface px-1 font-verse text-lg font-bold text-ink shadow-[0_6px_16px_-12px_rgb(80_55_10/0.35)] transition-colors hover:border-accent';

export function LibraryDiscovery() {
  return (
    <>
      <ul className="mt-1.5 grid grid-cols-2 gap-1.5 lg:grid-cols-4">
        {CARDS.map((card) => (
          <li key={card.title} className="min-w-0">
            <Link
              href={card.href}
              className="group flex h-full min-h-[4.75rem] items-center py-2 rounded-2xl border border-line/80 bg-surface ps-2.5 pe-2 sm:ps-4 sm:pe-3 shadow-[0_6px_16px_-12px_rgb(80_55_10/0.35)] transition-colors hover:border-accent sm:min-h-24"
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
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        <Link href="/saved" className={shortcut}>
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
        <Link href="/duel-helper" prefetch={false} className={shortcut}>
          <UiIcon name="quill" size="lg" />
          بدايات القوافي
        </Link>
      </div>
    </>
  );
}
