import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { CommunitySidebar } from '@/components/community-sidebar';
import { ComposeFab } from '@/components/compose-fab';
import { FeedComposerPrompt } from '@/components/feed-composer-prompt';
import { MajlisBanner } from '@/components/majlis-banner';
import { OfflineSnapshot } from '@/components/offline-snapshot';
import { FeedList } from '@/components/feed-list';
import { ButtonLink, buttonClass } from '@/components/ui/button';
import { avatarUrlFor } from '@/lib/avatar';
import {
  getActiveGroups,
  getSuggestedReaders,
  getTrendingPoets,
  getTrendingVerses,
} from '@/lib/community';
import { decodeCursor } from '@/lib/feed-cursor';
import { getSourcePage, type FeedTab } from '@/lib/posts';
import { getViewer } from '@/lib/viewer';
import { publicMetadata } from '@/lib/seo';

export const metadata: Metadata = publicMetadata({
  path: '/feed',
  title: 'مجلس الشعر والإلقاء الصوتي',
  description: 'أبيات وقصائد وخواطر ينشرها أهل المجلس، بنسبتها الموثّقة.',
});

const glyph = {
  viewBox: '0 0 24 24',
  'aria-hidden': true,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const ICONS = {
  groups: (
    <svg {...glyph} className="size-4.5">
      <circle cx="9" cy="9" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <path d="M15.5 6.5a3 3 0 0 1 0 5.5M17.5 19a5.5 5.5 0 0 0-2.4-4.5" />
    </svg>
  ),
  saved: (
    <svg {...glyph} className="size-4.5">
      <path d="M7 4h10v16l-5-3.5L7 20z" />
    </svg>
  ),
  daily: (
    <svg {...glyph} className="size-4.5">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4" />
    </svg>
  ),
  people: (
    <svg {...glyph} className="size-7">
      <circle cx="9" cy="9" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <path d="M17 8v6M14 11h6" />
    </svg>
  ),
  mic: (
    <svg {...glyph} className="size-7">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </svg>
  ),
  quill: (
    <svg {...glyph} className="size-7">
      <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
      <path d="M13.5 6.5l4 4" />
    </svg>
  ),
} as const;

const chipClass =
  'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-line/80 bg-surface px-3.5 text-sm text-ink-soft transition-colors duration-150 hover:border-ink-soft hover:text-ink';

/** One empty state: an icon in a soft circle, a line, a hint and the next step. */
function EmptyFeed({
  icon,
  title,
  hint,
  children,
}: {
  icon: ReactNode;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-3 mt-3 rounded-3xl border border-dashed border-line bg-surface/70 px-6 py-10 text-center sm:mx-0">
      <span className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-selected text-ink">
        {icon}
      </span>
      <p className="text-lg font-semibold">{title}</p>
      <p className="mx-auto mt-2 max-w-[40ch] text-pretty text-ink-soft">{hint}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div>
    </div>
  );
}

export default async function FeedPage({ searchParams }: PageProps<'/feed'>) {
  const params = await searchParams;
  const viewer = await getViewer();
  const signedIn = Boolean(viewer?.profile);
  // «اكتشف» comes first: a new reader follows no one yet, so it is what they should land on.
  const tab: FeedTab =
    params.tab === 'recordings'
      ? 'recordings'
      : signedIn && (params.tab === 'following' || params.tab === 'mine')
        ? params.tab
        : 'discover';
  const cursor = decodeCursor(typeof params.cursor === 'string' ? params.cursor : null);

  const viewerId = viewer?.user.id ?? null;
  const [feed, readers, activeGroups, trendingVerses, trendingPoets] = await Promise.all([
    getSourcePage({ type: 'feed', tab }, viewerId, cursor),
    getSuggestedReaders(viewerId),
    getActiveGroups(),
    getTrendingVerses(viewerId),
    getTrendingPoets(viewerId),
  ]);
  const top = feed.posts[0];
  // New posts can only appear above the first page, and one's own are already known.
  const newestCursor = !cursor && tab !== 'mine' ? (feed.newestCursor ?? null) : null;
  const olderHref = `/feed?${tab !== 'discover' ? `tab=${tab}&` : ''}cursor={cursor}`;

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
    `inline-flex min-h-10 min-w-0 items-center justify-center rounded-full px-1 text-center text-[0.9375rem] wrap-anywhere transition-all duration-200 ${
      active
        ? 'bg-surface font-semibold text-ink shadow-[0_1px_3px_rgb(0_0_0/0.08),inset_0_0_0_1px_var(--color-line)]'
        : 'text-ink-soft hover:bg-surface/60 hover:text-ink'
    }`;

  const viewerAvatar =
    viewer?.profile != null ? avatarUrlFor(viewer.user.id, viewer.profile.avatarUpdatedAt) : null;

  return (
    <div className="majlis-theme">
      <div className="mx-auto w-full max-w-2xl lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,42rem)_20rem] lg:justify-center lg:gap-8 lg:px-4">
        <div className="w-full px-0 py-1.5 sm:px-4 sm:py-3 lg:px-0">
          <div className="px-3 sm:px-0">
            <MajlisBanner subtitle="أبيات وقصائد وخواطر ينشرها أهل المجلس، بنسبتها الموثّقة." />
            <nav
              aria-label="روابط المجلس"
              className="-mx-3 mt-2.5 flex gap-2 overflow-x-auto px-3 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:px-0"
            >
              <Link href="/groups" className={chipClass}>
                {ICONS.groups}
                المجموعات
              </Link>
              {signedIn ? (
                <Link href="/saved" className={chipClass}>
                  {ICONS.saved}
                  المحفوظات
                </Link>
              ) : null}
              <Link href="/daily" className={chipClass}>
                {ICONS.daily}
                بيت اليوم
              </Link>
            </nav>

            {signedIn && viewer?.profile ? (
              <div className="mt-3">
                <FeedComposerPrompt
                  displayName={viewer.profile.displayName}
                  avatarUrl={viewerAvatar}
                />
              </div>
            ) : null}
          </div>

          {/* Signed out there is only one view, and a tab bar with one tab is noise. */}
          {signedIn ? (
            <nav
              aria-label="أقسام المجلس"
              className="majlis-tabs sticky top-14 z-10 mt-1 bg-paper/85 px-3 py-2 backdrop-blur-xl sm:px-0"
            >
              <div className="grid grid-cols-4 gap-1 rounded-full border border-line/70 bg-paper p-1">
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
              </div>
            </nav>
          ) : null}

          {!signedIn && feed.posts.length > 0 ? (
            <div className="mx-3 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line/80 bg-surface p-4 sm:mx-0">
              <p className="min-w-0 flex-1 text-sm text-ink-soft">
                انضم إلى أهل المجلس لتنشر وتردّ وتتابع من تحب قراءته.
              </p>
              <ButtonLink href="/sign-in?next=%2Ffeed" className="min-h-10 px-4 text-sm">
                ادخل المجلس
              </ButtonLink>
            </div>
          ) : null}

          {feed.posts.length === 0 ? (
            tab === 'mine' ? (
              <EmptyFeed
                icon={ICONS.quill}
                title="لم تنشر شيئًا بعد."
                hint="بيت تحبه، أو خاطرة، أو شيء من نظمك: ابدأ من هنا."
              >
                <ButtonLink href="/compose">انشر بيتًا</ButtonLink>
                <Link href="/feed" className={buttonClass('secondary')}>
                  اكتشف
                </Link>
              </EmptyFeed>
            ) : tab === 'recordings' ? (
              <EmptyFeed
                icon={ICONS.mic}
                title="لا تسجيلات بعد."
                hint="افتح قصيدة من المكتبة واضغط «إضافة تسجيل» لتكون أول من يسجّل، وتكسب نقاطًا."
              >
                <ButtonLink href="/library">تصفّح المكتبة</ButtonLink>
              </EmptyFeed>
            ) : tab === 'following' ? (
              <EmptyFeed
                icon={ICONS.people}
                title="لا منشورات ممن تتابعهم بعد."
                hint="تابع قرّاء من «اكتشف»، أو كن أول من ينشر."
              >
                <Link href="/feed" className={buttonClass('secondary')}>
                  اكتشف
                </Link>
                <ButtonLink href="/compose">انشر بيتًا</ButtonLink>
              </EmptyFeed>
            ) : (
              <div className="mx-3 mt-3 rounded-3xl border border-dashed border-line bg-surface/70 px-6 py-10 text-center sm:mx-0">
                <Image
                  src="/brand/inkwell.webp"
                  alt=""
                  width={480}
                  height={321}
                  className="mx-auto mb-4 h-auto w-40"
                />
                <p className="text-lg font-semibold">لم ينشر أحد في المجلس بعد.</p>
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
              </div>
            )
          ) : (
            <FeedList
              key={`${tab}:${cursor?.id ?? ''}:${top?.id ?? ''}`}
              source={{ type: 'feed', tab }}
              initialPosts={feed.posts}
              initialCursor={feed.nextCursor}
              olderHref={olderHref}
              newestCursor={newestCursor}
              signedIn={signedIn}
              canModerate={viewer?.user.role === 'admin'}
            />
          )}

          {viewer && snapshot ? (
            <OfflineSnapshot userId={viewer.user.id} snapshotKey={`feed:${tab}`} data={snapshot} />
          ) : null}
          {signedIn ? <ComposeFab /> : null}
        </div>
        <aside aria-label="من المجلس" className="hidden lg:block lg:py-3">
          <div className="sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain pb-6 [scrollbar-width:thin]">
            <CommunitySidebar
              readers={readers}
              groups={activeGroups}
              signedIn={signedIn}
              trendingVerses={trendingVerses}
              trendingPoets={trendingPoets}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
