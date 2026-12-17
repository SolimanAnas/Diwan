'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { memo, useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { loadMorePosts, newPostsSince, reloadPost, type FeedSourceInput } from '@/app/actions/feed';
import { onPostChange } from '@/lib/post-changes';
import type { GroupPostTools } from '@/lib/group-rules';
import type { PostView } from '@/lib/posts';
import { PostCard } from './post-card';
import { PostCardSkeleton } from './post-card-skeleton';
import { buttonClass } from './ui/button';

/** How often an open, visible list checks for newer posts. */
const NEW_POSTS_POLL_MS = 60_000;

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arabicNumber = (n: number) => String(n).replace(/\d/gu, (d) => ARABIC_DIGITS[Number(d)]!);

function newPostsLabel(count: number, capped: boolean): string {
  if (capped) return `أكثر من ${arabicNumber(count - 1)} منشورًا جديدًا`;
  if (count === 1) return 'منشور جديد';
  if (count === 2) return 'منشوران جديدان';
  if (count <= 10) return `${arabicNumber(count)} منشورات جديدة`;
  return `${arabicNumber(count)} منشورًا جديدًا`;
}

/**
 * A list of post cards that keeps loading older posts as the reader nears its
 * end, and (when `newestCursor` is given) watches for newer ones, offering a
 * pill to show them. Without JavaScript the «منشورات أقدم» link still pages.
 *
 * Give it a `key` that changes with the first page (for example the top post's
 * id), so a refreshed page starts the list over.
 */
/**
 * One post of a long list. Memoised, so appending a page renders only the new posts, and
 * drawn lazily by the browser (content-visibility) while it is far off screen.
 */
const FeedItem = memo(function FeedItem(props: {
  post: PostView;
  signedIn: boolean;
  canModerate: boolean;
  framed: boolean;
  withinGroupId?: string;
  groupTools?: GroupPostTools;
}) {
  return (
    <div className={props.framed ? 'feed-item feed-item-framed' : 'feed-item'}>
      <PostCard {...props} />
    </div>
  );
});

export function FeedList({
  source,
  initialPosts,
  initialCursor,
  olderHref,
  newestCursor = null,
  signedIn,
  canModerate,
  maxNewCount = 20,
  framed = true,
  className = 'mt-3 flex flex-col gap-3 px-3 sm:px-0',
  groupTools,
}: {
  source: FeedSourceInput;
  initialPosts: PostView[];
  initialCursor: string | null;
  /** The no-JavaScript address of the next page, with `{cursor}` where the cursor goes. */
  olderHref: string;
  /** The top post's cursor; set only on a list's first page, where new posts would appear. */
  newestCursor?: string | null;
  signedIn: boolean;
  canModerate: boolean;
  maxNewCount?: number;
  /** Raised cards (the مجلس) or flat rows (groups, profiles). */
  framed?: boolean;
  className?: string;
  /** On a group's page, the pin and take-out tools for those who run it. */
  groupTools?: GroupPostTools;
}) {
  const router = useRouter();
  const [posts, setPosts] = useState(initialPosts);
  // A refresh from the server (after an edit, a delete or a new post of the reader's)
  // brings a new first page: take it, and keep the older pages already loaded.
  const [firstPage, setFirstPage] = useState(initialPosts);
  if (firstPage !== initialPosts) {
    const previous = new Set(firstPage.map((post) => post.id));
    const fresh = new Set(initialPosts.map((post) => post.id));
    setFirstPage(initialPosts);
    setPosts((current) => [
      ...initialPosts,
      ...current.filter((post) => !fresh.has(post.id) && !previous.has(post.id)),
    ]);
  }
  const [cursor, setCursor] = useState(initialCursor);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [newCount, setNewCount] = useState(0);
  const [refreshing, startRefresh] = useTransition();
  const sentinel = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);
  const sourceKey = JSON.stringify(source);
  const hidesMutedGroups = source.type === 'feed' && source.tab !== 'mine';

  const loadMore = useCallback(async () => {
    if (!cursor || inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setFailed(false);
    try {
      const next = await loadMorePosts(JSON.parse(sourceKey) as FeedSourceInput, cursor);
      setPosts((current) => {
        const seen = new Set(current.map((post) => post.id));
        return [...current, ...next.posts.filter((post) => !seen.has(post.id))];
      });
      setCursor(next.nextCursor);
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [cursor, sourceKey]);

  // Start loading well before the reader reaches the end, so the next page is usually ready.
  useEffect(() => {
    const element = sentinel.current;
    if (!element || !cursor || failed) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { rootMargin: '1200px 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [cursor, failed, loadMore]);

  // A post edited, deleted or taken down anywhere on the page: the refresh only redraws
  // the first page, so bring the pages loaded by scrolling up to date here too.
  useEffect(
    () =>
      onPostChange((change) => {
        if (change.type === 'group-hidden') {
          // A muted group leaves the مجلس tabs only; its own page and profiles keep its posts.
          if (hidesMutedGroups) {
            setPosts((current) => current.filter((post) => post.group?.id !== change.groupId));
          }
          return;
        }
        if (change.type === 'author-hidden') {
          setPosts((current) => current.filter((post) => post.author.userId !== change.authorId));
          return;
        }
        if (change.type === 'removed') {
          setPosts((current) => current.filter((post) => post.id !== change.postId));
          return;
        }
        void reloadPost(change.postId)
          .then((fresh) =>
            setPosts((current) =>
              fresh
                ? current.map((post) => (post.id === fresh.id ? fresh : post))
                : current.filter((post) => post.id !== change.postId),
            ),
          )
          .catch(() => {
            // Offline: the next visit shows the change.
          });
      }),
    [hidesMutedGroups],
  );

  // Watch for newer posts while the page is open and visible.
  useEffect(() => {
    if (!newestCursor) return;
    let stopped = false;
    async function check() {
      if (document.visibilityState !== 'visible') return;
      try {
        const count = await newPostsSince(JSON.parse(sourceKey) as FeedSourceInput, newestCursor!);
        if (!stopped) setNewCount(count);
      } catch {
        // Offline or a hiccup: try again on the next tick.
      }
    }
    const timer = window.setInterval(() => void check(), NEW_POSTS_POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [newestCursor, sourceKey]);

  function showNewPosts() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    // The page gives the list a new key once the newer posts arrive, which starts it over.
    startRefresh(() => router.refresh());
  }

  return (
    <>
      {newCount > 0 ? (
        <div className="pointer-events-none sticky top-28 z-20 flex justify-center">
          <button
            type="button"
            onClick={showNewPosts}
            disabled={refreshing}
            className="pointer-events-auto mt-2 inline-flex min-h-10 items-center gap-2 rounded-full bg-action px-4 text-sm font-semibold text-on-action shadow-lg transition-transform duration-200 hover:-translate-y-0.5 motion-safe:animate-[pill-in_220ms_ease-out]"
            data-testid="new-posts-pill"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="size-4 fill-none stroke-current"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 19V5M5 12l7-7 7 7" />
            </svg>
            {refreshing ? 'جارٍ التحديث…' : newPostsLabel(newCount, newCount >= maxNewCount)}
          </button>
        </div>
      ) : null}

      <div className={className} data-testid="feed-list">
        {posts.map((post) => (
          <FeedItem
            key={post.id}
            post={post}
            signedIn={signedIn}
            canModerate={canModerate}
            framed={framed}
            withinGroupId={source.type === 'group' ? source.groupId : undefined}
            groupTools={groupTools}
          />
        ))}
        {loading ? (
          <div aria-hidden="true">
            <PostCardSkeleton framed={framed} />
          </div>
        ) : null}
      </div>

      <div ref={sentinel} aria-hidden="true" />
      <p role="status" className="sr-only">
        {loading ? 'جارٍ تحميل منشورات أقدم…' : ''}
      </p>

      {cursor ? (
        <div className="mt-3 flex flex-col items-center gap-2 pb-24 sm:pb-6">
          {failed ? (
            <p className="text-sm text-ink-soft">تعذّر تحميل المزيد. تحقّق من اتصالك.</p>
          ) : null}
          {/* The link pages without JavaScript; with it, it loads in place. */}
          <Link
            href={olderHref.replace('{cursor}', encodeURIComponent(cursor))}
            onClick={(event) => {
              event.preventDefault();
              void loadMore();
            }}
            aria-disabled={loading || undefined}
            className={buttonClass('secondary', 'min-w-48 rounded-full')}
          >
            {failed ? 'أعد المحاولة' : loading ? 'جارٍ التحميل…' : 'منشورات أقدم'}
          </Link>
        </div>
      ) : posts.length > 0 ? (
        <p className="mt-6 pb-24 text-center text-sm text-ink-soft sm:pb-8">
          وصلت إلى آخر المنشورات.
        </p>
      ) : null}
    </>
  );
}
