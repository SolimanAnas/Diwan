import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ComposeFab } from '@/components/compose-fab';
import { MajlisBanner } from '@/components/majlis-banner';
import { OfflineSnapshot } from '@/components/offline-snapshot';
import { PostCard } from '@/components/post-card';
import { ButtonLink, buttonClass } from '@/components/ui/button';
import { decodeCursor } from '@/lib/feed-cursor';
import { getDiscoverFeed, getFollowingFeed, getProfilePosts, getRecordingsFeed } from '@/lib/posts';
import { getViewer } from '@/lib/viewer';
import { publicMetadata } from '@/lib/seo';

export const metadata: Metadata = publicMetadata({
  path: '/feed',
  title: 'مجلس الشعر والإلقاء الصوتي',
  description: 'أبيات وقصائد وخواطر ينشرها أهل المجلس، بنسبتها الموثّقة.',
});

export default async function FeedPage({ searchParams }: PageProps<'/feed'>) {
  const params = await searchParams;
  const viewer = await getViewer();
  const signedIn = Boolean(viewer?.profile);
  // «اكتشف» comes first: a new reader follows no one yet, so it is what they should land on.
  const tab: 'following' | 'discover' | 'recordings' | 'mine' =
    params.tab === 'recordings'
      ? 'recordings'
      : signedIn && (params.tab === 'following' || params.tab === 'mine')
        ? params.tab
        : 'discover';
  const cursor = decodeCursor(typeof params.cursor === 'string' ? params.cursor : null);

  const feed =
    tab === 'recordings'
      ? await getRecordingsFeed(viewer?.user.id ?? null, cursor)
      : tab === 'mine' && viewer
        ? await getProfilePosts(viewer.user.id, viewer.user.id, cursor)
        : tab === 'following' && viewer
          ? await getFollowingFeed(viewer.user.id, cursor)
          : await getDiscoverFeed(viewer?.user.id ?? null, cursor);

  // The newest page of each tab is kept on this device (without recordings), so the
  // مجلس can still be read offline.
  const snapshot =
    viewer && signedIn && !cursor && feed.posts.length > 0
      ? {
          tab,
          posts: feed.posts.map((post) => ({
            ...post,
            audio: post.audio ? { ...post.audio, url: null } : null,
          })),
        }
      : null;

  const tabClass = (active: boolean) =>
    `inline-flex min-h-11 min-w-0 items-center justify-center border-b-2 px-1 text-center text-base wrap-anywhere transition-colors duration-150 ${
      active
        ? 'border-rubric font-semibold text-ink'
        : 'border-transparent text-ink-soft hover:text-ink'
    }`;

  return (
    <div className="majlis-theme">
      <div className="mx-auto w-full max-w-2xl px-0 py-1.5 sm:px-4 sm:py-3">
        <div className="px-3 sm:px-0">
          <MajlisBanner subtitle="أبيات وقصائد وخواطر ينشرها أهل المجلس، بنسبتها الموثّقة." />
          <p className="mt-1 text-sm">
            <Link href="/groups" className="text-ink-soft underline underline-offset-4">
              المجموعات: حلقات مفتوحة حول ذوق واحد
            </Link>
          </p>
        </div>

        {/* Signed out there is only one view, and a tab bar with one tab is noise. */}
        {signedIn ? (
          <nav
            aria-label="أقسام المجلس"
            className="majlis-tabs sticky top-14 z-10 mt-2 grid grid-cols-4 border-b border-line bg-paper/90 backdrop-blur-xl"
          >
            <Link
              href="/feed"
              aria-current={tab === 'discover' ? 'page' : undefined}
              className={tabClass(tab === 'discover')}
            >
              اكتشف
            </Link>
            <Link
              href="/feed?tab=following"
              aria-current={tab === 'following' ? 'page' : undefined}
              className={tabClass(tab === 'following')}
            >
              من تتابعهم
            </Link>
            <Link
              href="/feed?tab=recordings"
              aria-current={tab === 'recordings' ? 'page' : undefined}
              className={tabClass(tab === 'recordings')}
            >
              تسجيلات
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
          <p className="manuscript-frame mx-3 mt-3 p-3 text-sm sm:mx-0">
            <Link href="/sign-in?next=%2Ffeed" className="font-medium underline underline-offset-4">
              ادخل المجلس
            </Link>{' '}
            لتنشر وتردّ وتتابع من تحب قراءته.
          </p>
        ) : null}

        {feed.posts.length === 0 ? (
          <div className="manuscript-frame mx-3 mt-3 p-6 text-center sm:mx-0">
            {tab === 'mine' ? (
              <>
                <p className="text-lg">لم تنشر شيئًا بعد.</p>
                <p className="mt-2 text-ink-soft">
                  بيت تحبه، أو خاطرة، أو شيء من نظمك: ابدأ من هنا.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <ButtonLink href="/compose">انشر بيتًا</ButtonLink>
                  <Link href="/feed" className={buttonClass('secondary')}>
                    اكتشف
                  </Link>
                </div>
              </>
            ) : tab === 'recordings' ? (
              <>
                <p className="text-lg">لا تسجيلات بعد.</p>
                <p className="mt-2 text-ink-soft">
                  افتح قصيدة من المكتبة واضغط «إضافة تسجيل» لتكون أول من يسجّل، وتكسب نقاطًا.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <ButtonLink href="/library">تصفّح المكتبة</ButtonLink>
                </div>
              </>
            ) : tab === 'following' ? (
              <>
                <p className="text-lg">لا منشورات ممن تتابعهم بعد.</p>
                <p className="mt-2 text-ink-soft">تابع قرّاء من «اكتشف»، أو كن أول من ينشر.</p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <Link href="/feed" className={buttonClass('secondary')}>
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
          <div className="mt-3 space-y-3 px-3 sm:px-0">
            {feed.posts.map((post) => (
              <PostCard
                canModerate={viewer?.user.role === 'admin'}
                key={post.id}
                post={post}
                signedIn={signedIn}
                framed
              />
            ))}
          </div>
        )}

        {feed.nextCursor ? (
          <div className="mt-3 flex justify-center pb-24 sm:pb-6">
            <Link
              href={`/feed?${new URLSearchParams({ ...(tab !== 'discover' ? { tab } : {}), cursor: feed.nextCursor }).toString()}`}
              className={buttonClass('secondary')}
            >
              منشورات أقدم
            </Link>
          </div>
        ) : null}
        {viewer && snapshot ? (
          <OfflineSnapshot userId={viewer.user.id} snapshotKey={`feed:${tab}`} data={snapshot} />
        ) : null}
        {signedIn ? <ComposeFab /> : null}
      </div>
    </div>
  );
}
