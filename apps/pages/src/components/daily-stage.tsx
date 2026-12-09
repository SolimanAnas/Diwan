import Image from 'next/image';
import type { ReactNode } from 'react';
import { withBase } from '@/lib/paths';

/**
 * The verse of the day on a parchment leaf, seen through a gilt arch at sunset.
 * The leaf keeps its own warm ink colours in both themes (see .parchment-leaf).
 */
export function DailyStage({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="relative isolate overflow-hidden rounded-(--radius-sheet) bg-[#3B2A1C] px-3 pt-36 pb-24 sm:px-10 sm:pt-48 sm:pb-32">
      <Image
        src={withBase('/brand/daily-arch.webp')}
        alt=""
        fill
        sizes="(min-width: 768px) 720px, 100vw"
        className="-z-10 object-cover object-top"
      />
      {action ? <div className="absolute end-3 top-3 sm:end-5 sm:top-5">{action}</div> : null}
      <div
        className="parchment-leaf space-y-6 px-6 py-10 sm:px-12 sm:py-14"
        style={{ backgroundImage: `url(${withBase('/brand/parchment.webp')})` }}
      >
        {children}
      </div>
    </div>
  );
}
