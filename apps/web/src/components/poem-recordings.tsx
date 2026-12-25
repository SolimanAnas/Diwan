'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { loadPoemRecordings, type PoemRecordingsView } from '@/app/actions/feed';
import { authClient } from '@/lib/auth-client';
import { formatInteger } from '@/lib/format';
import { readerViewScope } from '@/lib/reader-view-scope';
import { onPostChange } from '@/lib/post-changes';
import { PostCard } from './post-card';
import { PostCardSkeleton } from './post-card-skeleton';
import { buttonClass } from './ui/button';

export function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
      <path
        d="M6 11a6 6 0 0 0 12 0M12 17v4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Readers' recordings of a poem. Who may hear one depends on the reader and can change at any
 * moment (consent withdrawn, a block, a deletion), so they are never cached with the page: the
 * list is read when the reader nears this section, and only for poems that have recordings.
 */
export function PoemRecordings({ poemId, count }: { poemId: string; count: number | null }) {
  const { data: session, isPending } = authClient.useSession();
  const scope = readerViewScope(session?.user.id ?? null, isPending);
  return (
    <ViewerRecordings
      key={`${poemId}:${scope}`}
      poemId={poemId}
      count={count}
      enabled={!isPending}
    />
  );
}

function ViewerRecordings({
  poemId,
  count,
  enabled,
}: {
  poemId: string;
  count: number | null;
  enabled: boolean;
}) {
  const section = useRef<HTMLElement>(null);
  const [view, setView] = useState<PoemRecordingsView | null>(null);
  const [failed, setFailed] = useState(false);
  const recorded = count !== null;
  const shown = view?.posts.length ?? 0;

  const load = useCallback(
    () =>
      loadPoemRecordings(poemId).then(
        (next) => {
          setView(next);
          setFailed(false);
        },
        () => setFailed(true),
      ),
    [poemId],
  );

  useEffect(() => {
    const element = section.current;
    if (!element || !recorded || !enabled) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        void load();
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [recorded, enabled, load]);

  // A recording edited, deleted or hidden from its own menu.
  useEffect(() => (enabled ? onPostChange(() => void load()) : undefined), [enabled, load]);

  return (
    <section
      ref={section}
      id="recordings"
      aria-labelledby="recordings-heading"
      className="manuscript-frame mt-6 scroll-mt-20 p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="recordings-heading"
            className="flex items-center gap-2 font-verse text-xl font-bold"
          >
            <MicIcon />
            التسجيلات
            {shown > 0 ? (
              <span className="font-sans text-sm font-normal text-ink-soft tabular-nums">
                ({formatInteger(shown)})
              </span>
            ) : null}
          </h2>
          <p className="mt-0.5 text-sm text-ink-soft">أصوات القرّاء وهم يُلقون هذه القصيدة.</p>
        </div>
        <Link
          href={`/compose?poem=${poemId}`}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-action px-4 text-sm font-semibold text-on-action transition-opacity hover:opacity-90"
        >
          <MicIcon />
          أضف تسجيلك
        </Link>
      </div>
      {view && view.posts.length > 0 ? (
        <div className="mt-4 divide-y divide-line/70 border-t border-line/70">
          {view.posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              signedIn={view.signedIn}
              canModerate={view.canModerate}
            />
          ))}
        </div>
      ) : failed && !view ? (
        <div role="alert" className="mt-4 text-center text-sm text-ink-soft">
          <p>تعذّر تحميل التسجيلات. تحقّق من اتصالك.</p>
          <button
            type="button"
            onClick={() => void load()}
            className={buttonClass('secondary', 'mt-3 min-h-10 px-4 text-sm')}
          >
            أعد المحاولة
          </button>
        </div>
      ) : recorded && !view ? (
        <div className="mt-4 border-t border-line/70">
          <PostCardSkeleton framed={false} />
        </div>
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-line bg-paper/60 p-4 text-center text-sm text-ink-soft">
          لا تسجيلات لهذه القصيدة بعد. كن أول من يُلقيها.
        </p>
      )}
    </section>
  );
}
