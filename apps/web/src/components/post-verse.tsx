import type { ReactNode } from 'react';

/** Verse in a post: centred on a subtle parchment surface with understated side ornaments. */
export function PostVerse({ children }: { children: ReactNode }) {
  const flourish = 'h-8 w-auto shrink-0 select-none opacity-45 saturate-[0.35] sm:h-9';
  return (
    <div className="flex items-center justify-center gap-2 rounded-2xl border border-line/60 bg-paper/75 px-3 py-1.5 sm:px-5 sm:py-2.5">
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
