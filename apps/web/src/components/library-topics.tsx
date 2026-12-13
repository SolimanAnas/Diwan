'use client';

import Image from 'next/image';
import { useEffect, useRef, type ReactNode } from 'react';

export function LibraryTopics({ children }: { children: ReactNode }) {
  const panel = useRef<HTMLDetailsElement>(null);

  // Client navigation and hydration can replace the panel after the browser
  // reveals the fragment. Restore it only for visitors who followed #topics.
  useEffect(() => {
    const details = panel.current;
    if (window.location.hash === '#topics' && details) {
      details.open = true;
      details.scrollIntoView({ block: 'start' });
    }
  }, []);

  return (
    <details
      ref={panel}
      className="group mt-2 scroll-mt-20 rounded-2xl border border-line/80 bg-surface shadow-xs"
    >
      <summary className="cursor-pointer list-none px-2.5 sm:px-3 hover:text-rubric [&::-webkit-details-marker]:hidden">
        <h2
          id="topics-heading"
          className="flex min-h-12 items-center gap-2 font-verse text-lg font-bold sm:text-xl"
        >
          <Image
            src="/brand/poetry-topics-icon.webp"
            alt=""
            width={240}
            height={81}
            unoptimized
            className="h-auto w-16 shrink-0 sm:w-[4.5rem]"
          />
          <span className="flex-1">مختارات الشعر العربي</span>
          <svg
            viewBox="0 0 16 16"
            aria-hidden="true"
            className="size-4 shrink-0 transition-transform group-open:rotate-180"
          >
            <path
              d="M3.5 6l4.5 4.5L12.5 6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </h2>
      </summary>
      <div className="border-t border-line/70 p-2">{children}</div>
    </details>
  );
}
