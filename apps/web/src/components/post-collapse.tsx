'use client';

import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';

/**
 * A post's body folds to a fixed height with a fade and «عرض المزيد»; pressing
 * it again restores the fold. A body that already fits shows no control.
 * `enabled` is off on a post's own page, where everything is shown.
 */
export function PostCollapse({
  children,
  enabled = true,
  maxHeight = 340,
}: {
  children: ReactNode;
  enabled?: boolean;
  maxHeight?: number;
}) {
  const inner = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const element = inner.current;
    if (!element || !enabled) return;
    const measure = () => setOverflows(element.offsetHeight > maxHeight + 24);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [enabled, maxHeight]);

  const folded = enabled && overflows && !open;
  return (
    <div>
      <div
        className={
          folded ? 'overflow-hidden [mask-image:linear-gradient(#000_75%,transparent)]' : ''
        }
        style={folded ? { maxHeight } : undefined}
      >
        <div ref={inner}>{children}</div>
      </div>
      {enabled && overflows ? (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="mt-1 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-full text-sm font-medium text-rubric hover:bg-ink/5"
        >
          {open ? 'عرض أقل' : 'عرض المزيد'}
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      ) : null}
    </div>
  );
}
