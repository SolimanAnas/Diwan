import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ActiveGroup, SuggestedReader, TrendingPoet, TrendingVerse } from '@/lib/community';
import { formatInteger } from '@/lib/format';
import { Avatar } from './avatar';
import { FollowButton } from './follow-button';

export function Panel({
  title,
  action,
  children,
  labelId,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  labelId: string;
}) {
  return (
    <section
      aria-labelledby={labelId}
      className="rounded-3xl border border-line/80 bg-surface p-4 shadow-[0_8px_24px_-18px_rgb(80_55_10/0.35)]"
    >
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 id={labelId} className="text-base font-bold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * The مجلس side column on wide screens: readers worth following and the groups
 * where people are talking. `extra` holds further panels (trending, for example).
 */
export function CommunitySidebar({
  readers,
  groups,
  signedIn,
  trendingVerses = [],
  trendingPoets = [],
  extra,
}: {
  readers: SuggestedReader[];
  groups: ActiveGroup[];
  signedIn: boolean;
  trendingVerses?: TrendingVerse[];
  trendingPoets?: TrendingPoet[];
  extra?: ReactNode;
}) {
  return (
    <div className="space-y-4" data-testid="community-sidebar">
      {trendingVerses.length ? (
        <Panel title="يتداوله المجلس" labelId="sidebar-trending">
          <ol className="-mx-2 space-y-0.5" data-testid="trending-verses">
            {trendingVerses.map((verse, index) => (
              <li key={verse.postId}>
                <Link
                  href={`/posts/${verse.postId}`}
                  className="flex gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-selected/60"
                >
                  <span
                    aria-hidden="true"
                    className="w-4 shrink-0 pt-0.5 text-center text-sm font-bold text-gilt tabular-nums"
                  >
                    {formatInteger(index + 1)}
                  </span>
                  <span className="min-w-0 flex-1 leading-snug">
                    <span className="line-clamp-2 font-verse text-base text-ink">{verse.sadr}</span>
                    <span className="mt-0.5 block truncate text-xs text-ink-soft">
                      {verse.poet ? <bdi>{verse.poet}</bdi> : null}
                      {verse.poet ? ' · ' : null}
                      <bdi dir="ltr">@{verse.authorHandle}</bdi>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </Panel>
      ) : null}

      {trendingPoets.length ? (
        <Panel title="شعراء الأسبوع" labelId="sidebar-poets">
          <ul className="flex flex-wrap gap-1.5" data-testid="trending-poets">
            {trendingPoets.map((poet) => (
              <li key={poet.slug}>
                <Link
                  href={`/poets/${poet.slug}`}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-line bg-paper px-3 text-sm transition-colors hover:border-ink-soft"
                >
                  <bdi>{poet.name}</bdi>
                  <span className="text-xs text-ink-soft tabular-nums">
                    {formatInteger(poet.posts)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {readers.length ? (
        <Panel title="قرّاء قد تتابعهم" labelId="sidebar-readers">
          <ul className="space-y-3">
            {readers.map((reader) => (
              <li key={reader.userId} className="flex items-center gap-2.5">
                <Link href={`/u/${reader.handle}`} aria-hidden="true" tabIndex={-1}>
                  <Avatar
                    displayName={reader.displayName}
                    avatarUrl={reader.avatarUrl}
                    sizeClass="size-10 text-lg"
                  />
                </Link>
                <div className="min-w-0 flex-1 leading-tight">
                  <Link
                    href={`/u/${reader.handle}`}
                    className="block truncate text-sm font-semibold hover:underline"
                  >
                    <bdi>{reader.displayName}</bdi>
                  </Link>
                  <bdi dir="ltr" className="block truncate text-xs text-ink-soft">
                    @{reader.handle}
                  </bdi>
                </div>
                {signedIn ? (
                  <FollowButton
                    userId={reader.userId}
                    initiallyFollowing={false}
                    feminine={reader.feminine}
                    compact
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {groups.length ? (
        <Panel
          title="مجموعات نشطة"
          labelId="sidebar-groups"
          action={
            <Link href="/groups" className="text-sm text-rubric hover:underline">
              الكل
            </Link>
          }
        >
          <ul className="-mx-2 space-y-0.5">
            {groups.map((group) => (
              <li key={group.id}>
                <Link
                  href={`/groups/${group.id}`}
                  className="flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-selected/60"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-9 shrink-0 place-items-center rounded-xl bg-selected font-verse text-lg font-bold text-ink"
                  >
                    {[...group.name.trim()][0] ?? '؟'}
                  </span>
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-sm font-semibold">
                      <bdi>{group.name}</bdi>
                    </span>
                    <span className="block truncate text-xs text-ink-soft">
                      {formatInteger(group.memberCount)} عضوًا
                      {group.recentPosts > 0
                        ? ` · ${formatInteger(group.recentPosts)} منشورًا هذا الشهر`
                        : ''}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {extra}
    </div>
  );
}
