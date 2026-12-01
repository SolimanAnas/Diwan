import type { Metadata } from 'next';
import Link from 'next/link';
import { PostCard } from '@/components/post-card';
import { ButtonLink, buttonClass } from '@/components/ui/button';
import { decodeCursor } from '@/lib/feed-cursor';
import { getDiscoverFeed, getFollowingFeed } from '@/lib/posts';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = {
  title: 'المجلس',
  description: 'أبيات وقصائد وخواطر ينشرها أهل المجلس، بنسبتها الموثّقة.',
};

export default async function FeedPage({ searchParams }: PageProps<'/feed'>) {
  const params = await searchParams;
  const viewer = await getViewer();
  const signedIn = Boolean(viewer?.profile);
  const tab = signedIn && params.tab !== 'discover' ? 'following' : 'discover';
  const cursor = decodeCursor(typeof params.cursor === 'string' ? params.cursor : null);

  const feed =
    tab === 'following' && viewer
      ? await getFollowingFeed(viewer.user.id, cursor)
      : await getDiscoverFeed(viewer?.user.id ?? null, cursor);

  const tabClass = (active: boolean) =>
    `inline-flex min-h-11 items-center border-b-2 px-1 text-base transition-colors duration-150 ${
      active
        ? 'border-rubric font-semibold text-ink'
        : 'border-transparent text-ink-soft hover:text-ink'
    }`;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="font-verse text-3xl font-bold">المجلس</h1>
        {signedIn ? (
          <ButtonLink href="/compose" className="min-h-10 px-4 text-sm">
            انشر
          </ButtonLink>
        ) : null}
      </div>

      <nav aria-label="أقسام المجلس" className="mt-6 flex gap-6 border-b border-line">
        {signedIn ? (
          <Link
            href="/feed"
            aria-current={tab === 'following' ? 'page' : undefined}
            className={tabClass(tab === 'following')}
          >
            من تتابعهم
          </Link>
        ) : null}
        <Link
          href="/feed?tab=discover"
          aria-current={tab === 'discover' ? 'page' : undefined}
          className={tabClass(tab === 'discover')}
        >
          اكتشف
        </Link>
      </nav>

      {!signedIn ? (
        <p className="mt-6 rounded-(--radius-sheet) border border-line bg-surface p-4 text-sm">
          <Link href="/sign-in?next=%2Ffeed" className="font-medium underline underline-offset-4">
            ادخل المجلس
          </Link>{' '}
          لتنشر وتردّ وتتابع من تحب قراءته.
        </p>
      ) : null}

      {feed.posts.length === 0 ? (
        <div className="mt-10 rounded-(--radius-sheet) border border-line bg-surface p-8 text-center">
          {tab === 'following' ? (
            <>
              <p className="text-lg">لا منشورات ممن تتابعهم بعد.</p>
              <p className="mt-2 text-ink-soft">تابع قرّاء من «اكتشف»، أو كن أول من ينشر.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link href="/feed?tab=discover" className={buttonClass('secondary')}>
                  اكتشف
                </Link>
                <ButtonLink href="/compose">انشر بيتًا</ButtonLink>
              </div>
            </>
          ) : (
            <p className="text-lg text-ink-soft">لم ينشر أحد بعد. كن أول من ينشر.</p>
          )}
        </div>
      ) : (
        <div className="divide-y divide-line">
          {feed.posts.map((post) => (
            <PostCard key={post.id} post={post} signedIn={signedIn} />
          ))}
        </div>
      )}

      {feed.nextCursor ? (
        <div className="mt-6 flex justify-center">
          <Link
            href={`/feed?${new URLSearchParams({ ...(tab === 'discover' ? { tab } : {}), cursor: feed.nextCursor }).toString()}`}
            className={buttonClass('secondary')}
          >
            منشورات أقدم
          </Link>
        </div>
      ) : null}
    </div>
  );
}
