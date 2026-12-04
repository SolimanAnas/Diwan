import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { MajlisBanner } from '@/components/majlis-banner';
import { PostCard } from '@/components/post-card';
import { ButtonLink, buttonClass } from '@/components/ui/button';
import { decodeCursor } from '@/lib/feed-cursor';
import { getDiscoverFeed, getFollowingFeed, getProfilePosts } from '@/lib/posts';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = {
  title: 'المجلس',
  description: 'أبيات وقصائد وخواطر ينشرها أهل المجلس، بنسبتها الموثّقة.',
};

export default async function FeedPage({ searchParams }: PageProps<'/feed'>) {
  const params = await searchParams;
  const viewer = await getViewer();
  const signedIn = Boolean(viewer?.profile);
  const tab: 'following' | 'discover' | 'mine' = !signedIn
    ? 'discover'
    : params.tab === 'discover' || params.tab === 'mine'
      ? params.tab
      : 'following';
  const cursor = decodeCursor(typeof params.cursor === 'string' ? params.cursor : null);

  const feed =
    tab === 'mine' && viewer
      ? await getProfilePosts(viewer.user.id, viewer.user.id, cursor)
      : tab === 'following' && viewer
        ? await getFollowingFeed(viewer.user.id, cursor)
        : await getDiscoverFeed(viewer?.user.id ?? null, cursor);

  const tabClass = (active: boolean) =>
    `inline-flex min-h-11 items-center border-b-2 px-1 text-base transition-colors duration-150 ${
      active
        ? 'border-rubric font-semibold text-ink'
        : 'border-transparent text-ink-soft hover:text-ink'
    }`;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-5 sm:px-6 sm:py-10">
      <MajlisBanner
        subtitle="أبيات وقصائد وخواطر ينشرها أهل المجلس، بنسبتها الموثّقة."
        composeHref={signedIn ? '/compose' : undefined}
      />

      {/* Signed out there is only one view, and a tab bar with one tab is noise. */}
      {signedIn ? (
        <nav aria-label="أقسام المجلس" className="mt-6 flex gap-6 border-b border-line">
          <Link
            href="/feed"
            aria-current={tab === 'following' ? 'page' : undefined}
            className={tabClass(tab === 'following')}
          >
            من تتابعهم
          </Link>
          <Link
            href="/feed?tab=discover"
            aria-current={tab === 'discover' ? 'page' : undefined}
            className={tabClass(tab === 'discover')}
          >
            اكتشف
          </Link>
          <Link
            href="/feed?tab=mine"
            aria-current={tab === 'mine' ? 'page' : undefined}
            className={tabClass(tab === 'mine')}
          >
            منشوراتي
          </Link>
        </nav>
      ) : null}

      {!signedIn && feed.posts.length > 0 ? (
        <p className="manuscript-frame mt-6 p-4 text-sm">
          <Link href="/sign-in?next=%2Ffeed" className="font-medium underline underline-offset-4">
            ادخل المجلس
          </Link>{' '}
          لتنشر وتردّ وتتابع من تحب قراءته.
        </p>
      ) : null}

      {feed.posts.length === 0 ? (
        <div className="manuscript-frame mt-6 p-8 text-center">
          {tab === 'mine' ? (
            <>
              <p className="text-lg">لم تنشر شيئًا بعد.</p>
              <p className="mt-2 text-ink-soft">بيت تحبه، أو خاطرة، أو شيء من نظمك: ابدأ من هنا.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <ButtonLink href="/compose">انشر بيتًا</ButtonLink>
                <Link href="/feed?tab=discover" className={buttonClass('secondary')}>
                  اكتشف
                </Link>
              </div>
            </>
          ) : tab === 'following' ? (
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
            <>
              <Image
                src="/brand/inkwell.webp"
                alt=""
                width={480}
                height={321}
                className="mx-auto mb-4 h-auto w-40"
              />
              <p className="text-lg">لم ينشر أحد في المجلس بعد.</p>
              <p className="mx-auto mt-2 max-w-[40ch] text-pretty text-ink-soft">
                هنا ينشر القرّاء بيتًا أحبّوه أو خاطرة، بنسبتها الموثّقة، ويردّ بعضهم على بعض.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {signedIn ? (
                  <ButtonLink href="/compose">انشر بيتًا</ButtonLink>
                ) : (
                  <ButtonLink href="/sign-in?next=%2Fcompose">ادخل لتنشر أول بيت</ButtonLink>
                )}
                <Link href="/daily" className={buttonClass('secondary')}>
                  بيت اليوم
                </Link>
              </div>
            </>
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
            href={`/feed?${new URLSearchParams({ ...(tab !== 'following' ? { tab } : {}), cursor: feed.nextCursor }).toString()}`}
            className={buttonClass('secondary')}
          >
            منشورات أقدم
          </Link>
        </div>
      ) : null}
    </div>
  );
}
