import type { ReactNode } from 'react';

/** Verse in a post: centred, between a pair of gilt flourishes. */
export function PostVerse({ children }: { children: ReactNode }) {
  const flourish =
    'h-12 w-auto shrink-0 select-none opacity-90 saturate-[0.55] brightness-[0.92] sm:h-14';
  return (
    <div className="flex items-center justify-center gap-1.5 py-1">
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny fixed ornament */}
      <img
        src="/brand/verse-ornament.webp"
        alt=""
        aria-hidden="true"
        className={`${flourish} -scale-x-100`}
      />
      <div className="verse-post min-w-0 flex-1">{children}</div>
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny fixed ornament */}
      <img src="/brand/verse-ornament.webp" alt="" aria-hidden="true" className={flourish} />
    </div>
  );
}
