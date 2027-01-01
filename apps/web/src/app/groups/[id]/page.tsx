import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { Avatar } from '@/components/avatar';
import { ComposeFab } from '@/components/compose-fab';
import { Panel } from '@/components/community-sidebar';
import { FeedComposerPrompt } from '@/components/feed-composer-prompt';
import { FeedList } from '@/components/feed-list';
import { FollowButton } from '@/components/follow-button';
import {
  InviteByHandleForm,
  InviteLinkPanel,
  JoinRequestButtons,
  PrivateGroupAccess,
} from '@/components/group-access-tools';
import { GroupRoleBadge } from '@/components/group-card';
import { GroupCover, GroupMark } from '@/components/group-mark';
import { GroupMemberMenu, UnbanButton } from '@/components/group-member-tools';
import { GroupFeedControls } from '@/components/group-feed-controls';
import { JoinGroupButton } from '@/components/join-group-button';
import { MemberStack } from '@/components/member-stack';
import { PostCard } from '@/components/post-card';
import { ShareButton } from '@/components/share-button';
import { ButtonLink, buttonClass } from '@/components/ui/button';
import { avatarUrlFor } from '@/lib/avatar';
import { getActiveGroups } from '@/lib/community';
import { decodeCursor } from '@/lib/feed-cursor';
import {
  formatCount,
  formatDate,
  formatInteger,
  formatMonthYear,
  formatRelativeTime,
  MEMBER_FORMS,
  POST_FORMS,
} from '@/lib/format';
import {
  assignableGroupRoles,
  canActOnMember,
  canManageGroupInvites,
  canModerateGroup,
  canPinGroupPosts,
  groupCategoryLabel,
  HOUSE_RULES,
  type GroupDetail,
  type GroupPostTools,
} from '@/lib/group-rules';
import {
  getGroup,
  getGroupDetail,
  groupInviteCode,
  groupPinnedIds,
  listGroupBans,
  listGroupMembers,
  listJoinRequests,
} from '@/lib/groups';
import { getGroupPosts, getPinnedGroupPosts } from '@/lib/posts';
import { getViewer } from '@/lib/viewer';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

type GroupTab = 'posts' | 'about' | 'members';

export async function generateMetadata({ params }: PageProps<'/groups/[id]'>): Promise<Metadata> {
  const { id } = await params;
  const group = UUID_RE.test(id) ? await getGroup(id, null) : null;
  return {
    title: group?.name ?? 'مجموعة',
    description: group?.description ?? undefined,
  };
}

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
  quill: (
    <svg {...glyph} className="size-7">
      <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
      <path d="M13.5 6.5l4 4" />
    </svg>
  ),
  lock: (
    <svg {...glyph} className="size-5 shrink-0">
      <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </svg>
  ),
  globe: (
    <svg {...glyph} className="size-5 shrink-0">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z" />
    </svg>
  ),
  calendar: (
    <svg {...glyph} className="size-5 shrink-0">
      <rect x="4" y="5.5" width="16" height="14" rx="2.5" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </svg>
  ),
  people: (
    <svg {...glyph} className="size-5 shrink-0">
      <circle cx="9" cy="9" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <path d="M15.5 6.5a3 3 0 0 1 0 5.5M17.5 19a5.5 5.5 0 0 0-2.4-4.5" />
    </svg>
  ),
  posts: (
    <svg {...glyph} className="size-5 shrink-0">
      <path d="M6 4.5h12a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V6A1.5 1.5 0 0 1 6 4.5z" />
      <path d="M8 9h8M8 12.5h8M8 16h5" />
    </svg>
  ),
  gear: (
    <svg {...glyph} className="size-4 shrink-0">
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.8v2.4M12 18.8v2.4M4.6 4.6l1.7 1.7M17.7 17.7l1.7 1.7M2.8 12h2.4M18.8 12h2.4M4.6 19.4l1.7-1.7M17.7 6.3l1.7-1.7" />
    </svg>
  ),
  tag: (
    <svg {...glyph} className="size-5 shrink-0">
      <path d="M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9z" />
      <circle cx="8.5" cy="8.5" r="1.5" />
    </svg>
  ),
  pin: (
    <svg {...glyph} className="size-4 shrink-0">
      <path d="M9 4h6l-1 5 3 3v2H7v-2l3-3z" />
      <path d="M12 14v6" />
    </svg>
  ),
  rules: (
    <svg {...glyph} className="size-5 shrink-0">
      <path d="M12 3.5 4.5 6.5v5c0 4.4 3.1 7.9 7.5 9 4.4-1.1 7.5-4.6 7.5-9v-5z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  ),
} as const;

function Empty({ title, hint, children }: { title: string; hint: string; children?: ReactNode }) {
  return (
    <div className="rounded-3xl border border-dashed border-line bg-surface/70 px-6 py-10 text-center">
      <span className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-selected text-ink">
        {ICONS.quill}
      </span>
      <p className="text-lg font-semibold">{title}</p>
      <p className="mx-auto mt-2 max-w-[40ch] text-pretty text-ink-soft">{hint}</p>
      {children ? <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div> : null}
    </div>
  );
}

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 text-ink-soft">{icon}</span>
      <span className="min-w-0 flex-1 text-sm leading-6">{children}</span>
    </li>
  );
}

function GroupFacts({ group }: { group: GroupDetail }) {
  const category = groupCategoryLabel(group.category);
  return (
    <ul className="space-y-3">
      {group.visibility === 'private' ? (
        <Fact icon={ICONS.lock}>
          <span className="font-semibold">مجموعة خاصة</span>
          <span className="block text-ink-soft">
            يجدها الجميع، ولا يقرأ منشوراتها ولا يرى أعضاءها إلا أعضاؤها.
          </span>
        </Fact>
      ) : (
        <Fact icon={ICONS.globe}>
          <span className="font-semibold">مجموعة مفتوحة</span>
          <span className="block text-ink-soft">يقرأ منشوراتها الجميع، وينشر فيها أعضاؤها.</span>
        </Fact>
      )}
      <Fact icon={ICONS.people}>
        {formatCount(group.memberCount, MEMBER_FORMS)}
        {group.founder ? (
          <span className="block text-ink-soft">
            أسّسها{' '}
            <Link
              href={`/u/${group.founder.handle}`}
              className="font-medium text-ink hover:underline"
            >
              <bdi>{group.founder.displayName}</bdi>
            </Link>
          </span>
        ) : null}
      </Fact>
      <Fact icon={ICONS.posts}>
        {group.postCount > 0 ? formatCount(group.postCount, POST_FORMS) : 'لا منشورات بعد'}
        {group.recentPosts > 0 && group.recentPosts < group.postCount ? (
          <span className="block text-ink-soft">
            منها {formatCount(group.recentPosts, POST_FORMS)} في الشهر الأخير
          </span>
        ) : null}
      </Fact>
      {category ? (
        <Fact icon={ICONS.tag}>
          <Link href={`/groups?category=${group.category}`} className="font-medium hover:underline">
            {category}
          </Link>
        </Fact>
      ) : null}
      <Fact icon={ICONS.calendar}>أُسّست في {formatDate(group.createdAt)}</Fact>
    </ul>
  );
}

export default async function GroupPage({ params, searchParams }: PageProps<'/groups/[id]'>) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const query = await searchParams;
  const viewer = await getViewer();
  const viewerId = viewer?.user.id ?? null;
  const signedIn = Boolean(viewer?.profile);
  const tab: GroupTab = query.tab === 'about' || query.tab === 'members' ? query.tab : 'posts';
  const cursor =
    tab === 'posts' ? decodeCursor(typeof query.cursor === 'string' ? query.cursor : null) : null;

  const group = await getGroupDetail(id, viewerId);
  if (!group) notFound();
  const manages = canModerateGroup(group.role);
  const canPin = canPinGroupPosts(group.role);
  const member = group.role !== null;
  const isPrivate = group.visibility === 'private';
  // A private group's posts and members are for its members.
  const locked = isPrivate && !member;
  const [feed, pinned, pinnedIds, members, bans, requests, inviteCode, otherGroups] =
    await Promise.all([
      tab === 'posts' && !locked ? getGroupPosts(id, viewerId, cursor) : Promise.resolve(null),
      tab === 'posts' && !locked && !cursor
        ? getPinnedGroupPosts(id, viewerId)
        : Promise.resolve([]),
      tab === 'posts' && canPin ? groupPinnedIds(id) : Promise.resolve([]),
      tab === 'members' && !locked ? listGroupMembers(id, viewerId) : Promise.resolve([]),
      tab === 'members' && manages ? listGroupBans(id) : Promise.resolve([]),
      tab === 'members' && manages ? listJoinRequests(id) : Promise.resolve([]),
      tab === 'members' && isPrivate && canManageGroupInvites(group.role) && viewerId
        ? groupInviteCode(id, viewerId)
        : Promise.resolve(null),
      getActiveGroups(6),
    ]);
  const groupTools: GroupPostTools | undefined = manages
    ? { groupId: group.id, canPin, canTakeOut: true, pinnedIds }
    : undefined;
  // Pinned posts sit above the list, so the first page leaves them out.
  const pinnedSet = new Set(pinned.map((post) => post.id));
  const feedPosts = feed ? feed.posts.filter((post) => !pinnedSet.has(post.id)) : [];
  const base = `/groups/${group.id}`;
  const signInHref = `/sign-in?next=${encodeURIComponent(base)}`;
  const categoryLabel = groupCategoryLabel(group.category);
  const rules = group.rules ?? HOUSE_RULES;
  const nearby = otherGroups.filter((other) => other.id !== group.id).slice(0, 4);
  const viewerAvatar =
    viewer?.profile != null ? avatarUrlFor(viewer.user.id, viewer.profile.avatarUpdatedAt) : null;

  const tabClass = (active: boolean) =>
    `inline-flex min-h-10 min-w-0 items-center justify-center rounded-full px-1 text-center text-[0.9375rem] transition-all duration-200 ${
      active
        ? 'bg-surface font-semibold text-ink shadow-[0_1px_3px_rgb(0_0_0/0.08),inset_0_0_0_1px_var(--color-line)]'
        : 'text-ink-soft hover:bg-surface/60 hover:text-ink'
    }`;

  const membersLine =
    group.previewMembers.length > 0 ? (
      <span className="flex min-w-0 items-center gap-2">
        <MemberStack members={group.previewMembers} />
        <span className="truncate">
          <bdi>{group.previewMembers[0]!.displayName}</bdi>
          {group.memberCount > 1
            ? ` و${formatCount(group.memberCount - 1, MEMBER_FORMS).replace(/^عضو واحد$/u, 'عضو آخر')}`
            : ''}
        </span>
      </span>
    ) : null;

  return (
    <div className="majlis-theme">
      <div className="mx-auto w-full max-w-2xl lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,42rem)_20rem] lg:justify-center lg:gap-8 lg:px-4">
        <div className="w-full px-0 py-1.5 sm:px-4 sm:py-3 lg:px-0">
          <nav aria-label="مسار الصفحة" className="mb-2 px-3 text-sm text-ink-soft sm:px-0">
            <Link href="/feed" className="hover:text-ink hover:underline">
              المجلس
            </Link>
            <span aria-hidden="true" className="mx-1.5">
              ‹
            </span>
            <Link href="/groups" className="hover:text-ink hover:underline">
              المجموعات
            </Link>
          </nav>

          <header className="mx-3 overflow-hidden rounded-(--radius-sheet) border border-line/80 bg-surface shadow-[0_10px_30px_-22px_rgb(80_55_10/0.45)] sm:mx-0">
            <GroupCover
              name={group.name}
              imageUrl={group.coverUrl}
              className={group.coverUrl ? 'aspect-[3/1] h-auto max-h-56' : 'h-24 sm:h-32'}
            />
            <div className="px-4 pb-4 sm:px-6 sm:pb-5">
              <div className="-mt-10 flex items-end justify-between gap-3 sm:-mt-12">
                <GroupMark
                  name={group.name}
                  imageUrl={group.iconUrl}
                  size="lg"
                  className="shadow-lg ring-4 ring-surface"
                />
                <ShareButton
                  title={group.name}
                  text={`مجموعة «${group.name}» في المجلس`}
                  path={base}
                  appearance="pill"
                />
              </div>
              <h1 className="mt-3 font-verse text-2xl leading-snug font-bold wrap-anywhere sm:text-3xl">
                <bdi>{group.name}</bdi>
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
                <span className="inline-flex items-center gap-1" data-testid="group-visibility">
                  <span className="[&_svg]:size-4">{isPrivate ? ICONS.lock : ICONS.globe}</span>
                  {isPrivate ? 'مجموعة خاصة' : 'مجموعة مفتوحة'}
                </span>
                {categoryLabel ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <Link
                      href={`/groups?category=${group.category}`}
                      className="hover:text-ink hover:underline"
                      data-testid="group-category"
                    >
                      {categoryLabel}
                    </Link>
                  </>
                ) : null}
                <span aria-hidden="true">·</span>
                <span data-testid="group-members">
                  {formatCount(group.memberCount, MEMBER_FORMS)}
                </span>
                {group.recentPosts > 0 ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{formatCount(group.recentPosts, POST_FORMS)} هذا الشهر</span>
                  </>
                ) : null}
              </p>
              {group.description ? (
                <p className="mt-3 line-clamp-3 text-pretty whitespace-pre-line wrap-anywhere text-ink">
                  {group.description}
                </p>
              ) : null}
              {group.opensFrom ? (
                <p
                  className="mt-3 rounded-2xl border border-gilt/50 bg-gilt/10 p-3 text-sm leading-6 text-ink"
                  role="note"
                  data-testid="group-opening-notice"
                >
                  أعلن المؤسّس أن هذه المجموعة ستُفتح للجميع بعد {formatDate(group.opensFrom)}. ما نُشر
                  فيها قبل ذلك يبقى لأعضائها الحاليين وحدهم، أمّا قائمة الأعضاء والمنشورات الجديدة
                  فيراها الجميع.
                </p>
              ) : null}
              {membersLine ? (
                <div className="mt-3 text-sm text-ink-soft">
                  <Link
                    href={`${base}?tab=members`}
                    className="inline-flex max-w-full hover:text-ink"
                  >
                    {membersLine}
                  </Link>
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {signedIn ? (
                  group.role === 'owner' ? (
                    <Link
                      href={`${base}/settings`}
                      className={buttonClass('primary', 'min-h-10 px-4 text-sm')}
                    >
                      {ICONS.gear}
                      إعدادات المجموعة
                    </Link>
                  ) : locked ? (
                    <PrivateGroupAccess
                      groupId={group.id}
                      groupName={group.name}
                      requested={group.viewerRequested}
                      invited={group.viewerInvited}
                    />
                  ) : (
                    <JoinGroupButton
                      groupId={group.id}
                      groupName={group.name}
                      initiallyMember={member}
                      privateGroup={isPrivate}
                    />
                  )
                ) : (
                  <ButtonLink href={signInHref} className="min-h-10 px-5 text-sm">
                    {isPrivate ? 'سجّل الدخول لتطلب الانضمام' : 'سجّل الدخول لتنضم'}
                  </ButtonLink>
                )}
                {member ? (
                  <Link
                    href={`/compose?group=${group.id}`}
                    className={buttonClass('secondary', 'min-h-10 px-4 text-sm')}
                  >
                    انشر في المجموعة
                  </Link>
                ) : null}
                {signedIn && !locked ? (
                  <GroupFeedControls
                    groupId={group.id}
                    groupName={group.name}
                    member={member}
                    initialAlerts={group.viewerNotifyPosts}
                    initialMuted={group.viewerMuted}
                  />
                ) : null}
              </div>
            </div>
          </header>

          <nav
            aria-label="أقسام المجموعة"
            className="sticky top-14 z-10 mt-1 bg-paper/85 px-3 py-2 backdrop-blur-xl sm:px-0"
          >
            <div className="grid grid-cols-3 gap-1 rounded-full border border-line/70 bg-paper p-1">
              <Link
                href={base}
                aria-current={tab === 'posts' ? 'page' : undefined}
                className={tabClass(tab === 'posts')}
              >
                المنشورات
              </Link>
              <Link
                href={`${base}?tab=about`}
                aria-current={tab === 'about' ? 'page' : undefined}
                className={tabClass(tab === 'about')}
              >
                عن المجموعة
              </Link>
              <Link
                href={`${base}?tab=members`}
                aria-current={tab === 'members' ? 'page' : undefined}
                className={tabClass(tab === 'members')}
              >
                الأعضاء
              </Link>
            </div>
          </nav>

          {locked && tab !== 'about' ? (
            <div className="mx-3 mt-1 sm:mx-0" data-testid="group-locked">
              <div className="rounded-3xl border border-dashed border-line bg-surface/70 px-6 py-10 text-center">
                <span className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-selected text-ink [&_svg]:size-7">
                  {ICONS.lock}
                </span>
                <p className="text-lg font-semibold">هذه مجموعة خاصة.</p>
                <p className="mx-auto mt-2 max-w-[40ch] text-pretty text-ink-soft">
                  {tab === 'members'
                    ? 'لا يرى أعضاءها إلا من انضم إليها.'
                    : group.viewerRequested
                      ? 'طلبك عند مشرفيها. ستصلك رسالة حين يقبلونه.'
                      : 'منشوراتها لأعضائها وحدهم. اطلب الانضمام، أو ادخل بدعوة من مشرفيها.'}
                </p>
                {signedIn ? null : (
                  <div className="mt-6 flex justify-center">
                    <ButtonLink href={signInHref}>سجّل الدخول لتطلب الانضمام</ButtonLink>
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {tab === 'posts' && feed ? (
            <section aria-label="منشورات المجموعة" className="mt-1">
              {member && viewer?.profile ? (
                <div className="mx-3 mb-3 sm:mx-0">
                  <FeedComposerPrompt
                    displayName={viewer.profile.displayName}
                    avatarUrl={viewerAvatar}
                    group={{ id: group.id, name: group.name }}
                  />
                </div>
              ) : null}
              {pinned.length > 0 ? (
                <section
                  aria-labelledby="group-pinned-title"
                  className="mx-3 mb-3 overflow-hidden rounded-3xl border border-line/80 bg-surface sm:mx-0"
                  data-testid="group-pinned"
                >
                  <h2
                    id="group-pinned-title"
                    className="flex items-center gap-1.5 px-4 pt-3 text-sm font-bold text-ink-soft"
                  >
                    {ICONS.pin}
                    منشورات مثبّتة
                  </h2>
                  <div className="divide-y divide-line/60">
                    {pinned.map((post) => (
                      <PostCard
                        key={post.id}
                        post={post}
                        signedIn={signedIn}
                        canModerate={viewer?.user.role === 'admin'}
                        withinGroupId={group.id}
                        groupTools={groupTools}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
              {feed.posts.length === 0 ? (
                <div className="mx-3 sm:mx-0">
                  {member ? (
                    <Empty
                      title="لا منشورات بعد."
                      hint="ابدأ أنت: بيت تحبه، أو خاطرة تفتح الحديث لأهل المجموعة."
                    >
                      <ButtonLink href={`/compose?group=${group.id}`}>انشر أول منشور</ButtonLink>
                    </Empty>
                  ) : (
                    <Empty title="لا منشورات بعد." hint="انضم إلى المجموعة لتكون أول من ينشر فيها.">
                      {signedIn ? null : (
                        <ButtonLink href={signInHref}>سجّل الدخول لتنضم</ButtonLink>
                      )}
                    </Empty>
                  )}
                </div>
              ) : (
                <FeedList
                  key={`${cursor?.id ?? ''}:${feedPosts[0]?.id ?? ''}`}
                  source={{ type: 'group', groupId: group.id }}
                  initialPosts={feedPosts}
                  initialCursor={feed.nextCursor}
                  olderHref={`${base}?cursor={cursor}`}
                  signedIn={signedIn}
                  canModerate={viewer?.user.role === 'admin'}
                  groupTools={groupTools}
                />
              )}
            </section>
          ) : null}

          {tab === 'about' ? (
            <div className="mx-3 mt-1 space-y-3 sm:mx-0" data-testid="group-about">
              <section
                aria-labelledby="group-about-title"
                className="rounded-3xl border border-line/80 bg-surface p-4 sm:p-5"
              >
                <h2 id="group-about-title" className="text-base font-bold">
                  عن المجموعة
                </h2>
                {group.description ? (
                  <p className="mt-2 text-pretty whitespace-pre-line wrap-anywhere text-ink">
                    {group.description}
                  </p>
                ) : (
                  <p className="mt-2 text-ink-soft">لم يكتب مؤسّسها وصفًا بعد.</p>
                )}
                <div className="mt-4 border-t border-line/60 pt-4">
                  <GroupFacts group={group} />
                </div>
              </section>
              <section
                aria-labelledby="group-rules-title"
                className="rounded-3xl border border-line/80 bg-surface p-4 sm:p-5"
              >
                <h2 id="group-rules-title" className="flex items-center gap-2 text-base font-bold">
                  {ICONS.rules}
                  آداب المجموعة
                </h2>
                {group.rules ? null : (
                  <p className="mt-1 text-xs text-ink-soft">الآداب العامة لكل المجموعات.</p>
                )}
                <ol className="mt-3 space-y-3" data-testid="group-rules">
                  {rules.map((rule, index) => (
                    <li key={`${index}:${rule.title}`} className="flex gap-3">
                      <span
                        aria-hidden="true"
                        className="grid size-6 shrink-0 place-items-center rounded-full bg-selected text-xs font-bold tabular-nums"
                      >
                        {formatInteger(index + 1)}
                      </span>
                      <span className="min-w-0 text-sm leading-6">
                        <span className="block font-semibold wrap-anywhere">{rule.title}</span>
                        {rule.body ? (
                          <span className="whitespace-pre-line wrap-anywhere text-ink-soft">
                            {rule.body}
                          </span>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ol>
                <p className="mt-4 text-xs text-ink-soft">
                  وتسري على المجموعات{' '}
                  <Link href="/terms" className="text-rubric hover:underline">
                    شروط الاستخدام
                  </Link>
                  . يمكنك الإبلاغ عن أي منشور من قائمته.
                </p>
              </section>
            </div>
          ) : null}

          {tab === 'members' && manages && (isPrivate || requests.length > 0) ? (
            <section
              aria-labelledby="group-requests-title"
              className="mx-3 mt-1 mb-3 rounded-3xl border border-line/80 bg-surface p-4 sm:mx-0 sm:p-5"
            >
              <h2 id="group-requests-title" className="text-base font-bold">
                طلبات الانضمام
              </h2>
              {requests.length === 0 ? (
                <p className="mt-2 text-sm text-ink-soft">لا طلبات تنتظر.</p>
              ) : (
                <ul className="mt-2 divide-y divide-line/60" data-testid="group-request-list">
                  {requests.map((person) => (
                    <li key={person.userId} className="flex items-center gap-3 py-3">
                      <Link href={`/u/${person.handle}`} aria-hidden="true" tabIndex={-1}>
                        <Avatar
                          displayName={person.displayName}
                          avatarUrl={person.avatarUrl}
                          sizeClass="size-10 text-base"
                        />
                      </Link>
                      <div className="min-w-0 flex-1 leading-tight">
                        <Link
                          href={`/u/${person.handle}`}
                          className="block truncate font-semibold hover:underline"
                        >
                          <bdi>{person.displayName}</bdi>
                        </Link>
                        <span className="mt-0.5 block truncate text-xs text-ink-soft">
                          طلب {formatRelativeTime(person.requestedAt)}
                        </span>
                      </div>
                      <JoinRequestButtons
                        groupId={group.id}
                        userId={person.userId}
                        displayName={person.displayName}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}

          {tab === 'members' && manages ? (
            <section
              aria-labelledby="group-invite-title"
              className="mx-3 mt-1 mb-3 rounded-3xl border border-line/80 bg-surface p-4 sm:mx-0 sm:p-5"
            >
              <h2 id="group-invite-title" className="text-base font-bold">
                ادعُ قرّاء إلى المجموعة
              </h2>
              <p className="mt-1 text-xs text-ink-soft">
                {isPrivate
                  ? 'تصل المدعوَّ رسالة، فيقبل الدعوة ويدخل دون انتظار.'
                  : 'تصل المدعوَّ رسالة بدعوتك.'}
              </p>
              <InviteByHandleForm groupId={group.id} />
              {isPrivate && canManageGroupInvites(group.role) ? (
                <div className="mt-4 border-t border-line/60 pt-4">
                  <h3 className="text-sm font-semibold">رابط الدعوة</h3>
                  <p className="mt-1 text-xs text-ink-soft">
                    من فتح الرابط وهو مسجّل يدخل المجموعة مباشرة. أوقفه أو جدّده متى شئت.
                  </p>
                  <InviteLinkPanel groupId={group.id} initialCode={inviteCode} />
                </div>
              ) : null}
            </section>
          ) : null}

          {tab === 'members' && !locked ? (
            <section
              aria-labelledby="group-members-title"
              className="mx-3 mt-1 rounded-3xl border border-line/80 bg-surface p-4 sm:mx-0 sm:p-5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 id="group-members-title" className="text-base font-bold">
                  الأعضاء
                </h2>
                <span className="text-sm text-ink-soft">
                  {formatCount(group.memberCount, MEMBER_FORMS)}
                </span>
              </div>
              <ul className="mt-3 divide-y divide-line/60" data-testid="group-member-list">
                {members.map((person) => (
                  <li key={person.userId} className="flex items-center gap-3 py-3">
                    <Link href={`/u/${person.handle}`} aria-hidden="true" tabIndex={-1}>
                      <Avatar
                        displayName={person.displayName}
                        avatarUrl={person.avatarUrl}
                        sizeClass="size-11 text-lg"
                      />
                    </Link>
                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={`/u/${person.handle}`}
                          className="truncate font-semibold hover:underline"
                        >
                          <bdi>{person.displayName}</bdi>
                        </Link>
                        {person.role !== 'member' ? (
                          <GroupRoleBadge role={person.role} feminine={person.feminine} />
                        ) : null}
                      </div>
                      <span className="mt-0.5 block truncate text-xs text-ink-soft">
                        <bdi dir="ltr">@{person.handle}</bdi>
                        {' · '}
                        {person.role === 'owner'
                          ? `منذ ${formatMonthYear(group.createdAt)}`
                          : `انضم ${formatRelativeTime(person.joinedAt)}`}
                      </span>
                    </div>
                    {signedIn && person.userId !== viewerId ? (
                      <FollowButton
                        userId={person.userId}
                        initiallyFollowing={person.viewerFollows}
                        feminine={person.feminine}
                        compact
                      />
                    ) : null}
                    {person.userId !== viewerId && canActOnMember(group.role, person.role) ? (
                      <GroupMemberMenu
                        groupId={group.id}
                        member={{
                          userId: person.userId,
                          displayName: person.displayName,
                          feminine: person.feminine,
                        }}
                        roles={assignableGroupRoles(group.role, person.role)}
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
              {group.memberCount > members.length ? (
                <p className="mt-2 text-center text-sm text-ink-soft">
                  و{formatCount(group.memberCount - members.length, MEMBER_FORMS)} غيرهم.
                </p>
              ) : null}
            </section>
          ) : null}

          {tab === 'members' && manages ? (
            <section
              aria-labelledby="group-bans-title"
              className="mx-3 mt-3 rounded-3xl border border-line/80 bg-surface p-4 sm:mx-0 sm:p-5"
            >
              <h2 id="group-bans-title" className="text-base font-bold">
                المحظورون
              </h2>
              <p className="mt-1 text-xs text-ink-soft">
                لا يراهم إلا من يدير المجموعة. لا يستطيعون الانضمام حتى يُرفع الحظر.
              </p>
              {bans.length === 0 ? (
                <p className="mt-3 text-sm text-ink-soft">لا أحد محظور.</p>
              ) : (
                <ul className="mt-2 divide-y divide-line/60" data-testid="group-ban-list">
                  {bans.map((person) => (
                    <li key={person.userId} className="flex items-center gap-3 py-3">
                      <Avatar
                        displayName={person.displayName}
                        avatarUrl={person.avatarUrl}
                        sizeClass="size-10 text-base"
                      />
                      <div className="min-w-0 flex-1 leading-tight">
                        <Link
                          href={`/u/${person.handle}`}
                          className="block truncate font-semibold hover:underline"
                        >
                          <bdi>{person.displayName}</bdi>
                        </Link>
                        <span className="mt-0.5 block truncate text-xs text-ink-soft">
                          حُظر {formatRelativeTime(person.bannedAt)}
                        </span>
                      </div>
                      <UnbanButton groupId={group.id} userId={person.userId} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}

          {member ? <ComposeFab href={`/compose?group=${group.id}`} /> : null}
        </div>

        <aside aria-label="حول المجموعة" className="hidden lg:block lg:py-3">
          <div className="sticky top-20 space-y-4">
            {tab !== 'about' ? (
              <Panel
                title="عن المجموعة"
                labelId="group-sidebar-about"
                action={
                  <Link href={`${base}?tab=about`} className="text-sm text-rubric hover:underline">
                    المزيد
                  </Link>
                }
              >
                <GroupFacts group={group} />
              </Panel>
            ) : null}
            {nearby.length > 0 ? (
              <Panel title="مجموعات أخرى" labelId="group-sidebar-more">
                <ul className="-mx-2 space-y-0.5">
                  {nearby.map((other) => (
                    <li key={other.id}>
                      <Link
                        href={`/groups/${other.id}`}
                        className="flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-selected/60"
                      >
                        <GroupMark name={other.name} imageUrl={other.iconUrl} size="sm" />
                        <span className="min-w-0 flex-1 leading-tight">
                          <span className="block truncate text-sm font-semibold">
                            <bdi>{other.name}</bdi>
                          </span>
                          <span className="block truncate text-xs text-ink-soft">
                            {formatCount(other.memberCount, MEMBER_FORMS)}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
