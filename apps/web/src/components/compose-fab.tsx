import Image from 'next/image';
import Link from 'next/link';

/**
 * The floating «انشر» button of the مجلس page: the ready-made quill button
 * picture itself, at the end corner (the left in Arabic) above the phone tab bar.
 */
export function ComposeFab() {
  return (
    <Link
      href="/compose"
      aria-label="انشر"
      className="fixed end-3 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 block w-32 drop-shadow-[0_8px_10px_rgb(0_0_0/0.35)] transition-transform duration-150 hover:scale-105 active:scale-95 sm:bottom-6 sm:end-6 sm:w-36"
    >
      <Image
        src="/brand/publish-btn.webp"
        alt=""
        width={420}
        height={182}
        className="h-auto w-full"
      />
    </Link>
  );
}
