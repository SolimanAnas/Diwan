import Image from 'next/image';
import Link from 'next/link';

/**
 * A small floating «انشر» button with a quill, for the مجلس page. It sits at
 * the end corner (the left in Arabic), above the phone tab bar.
 */
export function ComposeFab() {
  return (
    <Link
      href="/compose"
      aria-label="انشر"
      className="fixed end-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 flex h-12 items-center gap-1.5 rounded-full border border-[#E2B94B]/70 bg-black ps-1 pe-4 text-sm font-semibold text-[#F1DDA6] shadow-[0_8px_24px_-6px_rgb(0_0_0/0.55),0_0_18px_-2px_rgb(226_185_75/0.45)] transition-transform duration-150 hover:scale-105 active:scale-95 sm:bottom-6 sm:end-6"
    >
      <Image
        src="/brand/quill-fab.webp"
        alt=""
        width={160}
        height={160}
        className="size-10 rounded-full"
      />
      <span>انشر</span>
    </Link>
  );
}
