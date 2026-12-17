import Image from 'next/image';
import Link from 'next/link';

/**
 * The floating «انشر» button of the مجلس page: the ready-made quill icon
 * picture itself, at the end corner (the left in Arabic) above the phone tab bar.
 * Inside a group it opens the composer for that group.
 */
export function ComposeFab({ href = '/compose' }: { href?: string }) {
  return (
    <Link
      href={href}
      aria-label="انشر"
      className="fixed end-3 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 block w-24 drop-shadow-[0_6px_8px_rgb(0_0_0/0.3)] transition-transform duration-150 hover:scale-105 active:scale-95 sm:bottom-6 sm:end-6 sm:w-28"
    >
      <Image
        src="/brand/publish-full.webp"
        alt=""
        width={420}
        height={182}
        className="h-auto w-full"
      />
    </Link>
  );
}
