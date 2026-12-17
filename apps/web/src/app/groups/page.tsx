import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Panel } from '@/components/community-sidebar';
import { GroupCard, GroupRoleBadge, groupMeta } from '@/components/group-card';
import { GroupMark } from '@/components/group-mark';
import { MajlisBanner } from '@/components/majlis-banner';
import { ButtonLink, buttonClass } from '@/components/ui/button';
import { formatCount, formatInteger, GROUP_FORMS } from '@/lib/format';
import {
  GROUP_CATEGORIES,
  GROUP_SEARCH_MAX,
  groupCategoryLabel,
  GROUPS_OWNED_MAX,
  isGroupCategory,
} from '@/lib/group-rules';
import { listGroups, myGroups } from '@/lib/groups';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: 'المجموعات' };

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
  search: (
    <svg {...glyph} className="size-5">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  ),
  searchLarge: (
    <svg {...glyph} className="size-7">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  ),
  groups: (
    <svg {...glyph} className="size-7">
      <circle cx="9" cy="9" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <path d="M15.5 6.5a3 3 0 0 1 0 5.5M17.5 19a5.5 5.5 0 0 0-2.4-4.5" />
    </svg>
  ),
  plus: (
    <svg {...glyph} className="size-7">
      <path d="M12 5v14M5 12h14" />
    </svg>
  ),
} as const;

/** One empty state, in the same shape as the مجلس feed's. */
function Empty({
  icon,
  title,
  hint,
  children,
}: {
  icon: ReactNode;
  title: string;
  hint: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-dashed border-line bg-surface/70 px-6 py-10 text-center">
      <span className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-selected text-ink">
        {icon}
      </span>
      <p className="text-lg font-semibold">{title}</p>
      <p className="mx-auto mt-2 max-w-[40ch] text-pretty text-ink-soft">{hint}</p>
      {children ? <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div> : null}
    </div>
  );
}

export default async function GroupsPage({ searchParams }: PageProps<'/groups'>) {
  const params = await searchParams;
  const viewer = await getViewer();
  const viewerId = viewer?.user.id ?? null;
  const signedIn = Boolean(viewer?.profile);
  const tab = signedIn && params.tab === 'mine' ? 'mine' : 'discover';
  const query =
    tab === 'discover' && typeof params.q === 'string'
      ? params.q.trim().slice(0, GROUP_SEARCH_MAX)
      : '';
  const category = tab === 'discover' && isGroupCategory(params.category) ? params.category : null;
  const deleted = params.deleted === '1';

  const [groups, mine] = await Promise.all([
    tab === 'discover' ? listGroups(viewerId, { query, category }) : Promise.resolve([]),
    signedIn && viewerId ? myGroups(viewerId) : Promise.resolve([]),
  ]);
  const shown = tab === 'mine' ? mine : groups;
  const ownedCount = mine.filter((group) => group.role === 'owner').length;
  const canFound = signedIn && ownedCount < GROUPS_OWNED_MAX;

  /** The directory's address with the search kept and the category changed. */
  const categoryHref = (key: string | null) => {
    const search = new URLSearchParams();
    if (query) search.set('q', query);
    if (key) search.set('category', key);
    const qs = search.toString();
    return qs ? `/groups?${qs}` : '/groups';
  };
  const chipClass = (active: boolean) =>
    `inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 text-sm whitespace-nowrap transition-colors ${
      active
        ? 'border-transparent bg-action font-semibold text-on-action'
        : 'border-line/80 bg-surface text-ink-soft hover:border-ink-soft hover:text-ink'
    }`;

  const tabClass = (active: boolean) =>
    `inline-flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-full px-1 text-center text-[0.9375rem] transition-all duration-200 ${
      active
        ? 'bg-surface font-semibold text-ink shadow-[0_1px_3px_rgb(0_0_0/0.08),inset_0_0_0_1px_var(--color-line)]'
        : 'text-ink-soft hover:bg-surface/60 hover:text-ink'
    }`;

  return (
    <div className="majlis-theme">
      <div className="mx-auto w-full max-w-2xl lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,42rem)_20rem] lg:justify-center lg:gap-8 lg:px-4">
        <div className="w-full px-3 py-1.5 sm:px-4 sm:py-3 lg:px-0">
          <nav aria-label="مسار الصفحة" className="mb-2 text-sm text-ink-soft">
            <Link href="/feed" className="hover:text-ink hover:underline">
              المجلس
            </Link>
            <span aria-hidden="true" className="mx-1.5">
              ‹
            </span>
            <span aria-current="page" className="text-ink">
              المجموعات
            </span>
          </nav>
          <MajlisBanner
            title="المجموعات"
            subtitle="حلقات يجمعها ذوق واحد: اقرأ ما ينشره أهلها، وانضم لتشاركهم."
            composeHref={canFound ? '/groups/new' : undefined}
            composeLabel="أسّس مجموعة"
          />

          {tab === 'discover' ? (
            <form role="search" action="/groups" className="relative mt-3">
              <label htmlFor="group-search" className="sr-only">
                ابحث في المجموعات
              </label>
              <span className="pointer-events-none absolute inset-y-0 start-4 grid place-items-center text-ink-soft">
                {ICONS.search}
              </span>
              {category ? <input type="hidden" name="category" value={category} /> : null}
              <input
                id="group-search"
                type="search"
                name="q"
                defaultValue={query}
                maxLength={GROUP_SEARCH_MAX}
                placeholder="ابحث باسم مجموعة أو موضوعها"
                enterKeyHint="search"
                className="block min-h-12 w-full rounded-full border border-line bg-surface ps-12 pe-4 text-base text-ink placeholder:text-ink-soft/90 hover:border-ink-soft focus-visible:border-focus"
              />
            </form>
          ) : null}

          {tab === 'discover' ? (
            <nav
              aria-label="تصنيفات المجموعات"
              className="-mx-3 mt-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
              data-testid="group-categories"
            >
              <Link
                href={categoryHref(null)}
                aria-current={category === null ? 'page' : undefined}
                className={chipClass(category === null)}
              >
                الكل
              </Link>
              {GROUP_CATEGORIES.map((item) => (
                <Link
                  key={item.key}
                  href={categoryHref(item.key)}
                  aria-current={category === item.key ? 'page' : undefined}
                  className={chipClass(category === item.key)}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          ) : null}

          {deleted ? (
            <p
              role="status"
              className="mt-3 rounded-2xl border border-success/40 bg-surface px-4 py-3 text-sm text-success"
            >
              حُذفت المجموعة. بقيت منشوراتها في المجلس.
            </p>
          ) : null}

          {signedIn ? (
            <nav
              aria-label="أقسام المجموعات"
              className="sticky top-14 z-10 -mx-3 mt-1 bg-paper/85 px-3 py-2 backdrop-blur-xl sm:mx-0 sm:px-0"
            >
              <div className="grid grid-cols-2 gap-1 rounded-full border border-line/70 bg-paper p-1">
                <Link
                  href="/groups"
                  aria-current={tab === 'discover' ? 'page' : undefined}
                  className={tabClass(tab === 'discover')}
                >
                  اكتشف
                </Link>
                <Link
                  href="/groups?tab=mine"
                  aria-current={tab === 'mine' ? 'page' : undefined}
                  className={tabClass(tab === 'mine')}
                >
                  مجموعاتي
                  {mine.length > 0 ? (
                    <span className="rounded-full bg-selected px-1.5 text-xs tabular-nums">
                      {formatInteger(mine.length)}
                    </span>
                  ) : null}
                </Link>
              </div>
            </nav>
          ) : (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line/80 bg-surface p-4">
              <p className="min-w-0 flex-1 text-sm text-ink-soft">
                ادخل المجلس لتنضم إلى المجموعات وتنشر فيها، أو لتؤسّس مجموعتك.
              </p>
              <ButtonLink href="/sign-in?next=%2Fgroups" className="min-h-10 px-4 text-sm">
                ادخل المجلس
              </ButtonLink>
            </div>
          )}

          {query && shown.length > 0 ? (
            <p className="mt-3 text-sm text-ink-soft" role="status">
              {formatCount(shown.length, GROUP_FORMS)} لـ«<bdi>{query}</bdi>».{' '}
              <Link
                href={category ? `/groups?category=${category}` : '/groups'}
                className="text-rubric hover:underline"
              >
                امسح البحث
              </Link>
            </p>
          ) : null}

          <div className="mt-3">
            {shown.length === 0 ? (
              category && !query ? (
                <Empty
                  icon={ICONS.groups}
                  title={`لا مجموعات في «${groupCategoryLabel(category)}» بعد.`}
                  hint="أسّس أول مجموعة في هذا التصنيف، أو تصفّح المجموعات كلها."
                >
                  <Link href="/groups" className={buttonClass('secondary')}>
                    كل المجموعات
                  </Link>
                  {canFound ? <ButtonLink href="/groups/new">أسّس مجموعة</ButtonLink> : null}
                </Empty>
              ) : query ? (
                <Empty
                  icon={ICONS.searchLarge}
                  title="لم نجد مجموعة بهذا الاسم."
                  hint="جرّب كلمة أخرى، أو أسّس أنت مجموعة لما تبحث عنه."
                >
                  <Link href="/groups" className={buttonClass('secondary')}>
                    كل المجموعات
                  </Link>
                  {canFound ? <ButtonLink href="/groups/new">أسّس مجموعة</ButtonLink> : null}
                </Empty>
              ) : tab === 'mine' ? (
                <Empty
                  icon={ICONS.groups}
                  title="لم تنضم إلى مجموعة بعد."
                  hint="اكتشف حلقات تشاركك ذوقك، أو أسّس واحدة يجتمع فيها من يحب ما تحب."
                >
                  <Link href="/groups" className={buttonClass('secondary')}>
                    اكتشف المجموعات
                  </Link>
                  {canFound ? <ButtonLink href="/groups/new">أسّس مجموعة</ButtonLink> : null}
                </Empty>
              ) : (
                <Empty
                  icon={ICONS.groups}
                  title="لا مجموعات بعد."
                  hint="كن أول من يؤسّس حلقة: لشاعر تحبه، أو عصر، أو بحر من بحور الشعر."
                >
                  {signedIn ? (
                    canFound ? (
                      <ButtonLink href="/groups/new">أسّس أول مجموعة</ButtonLink>
                    ) : null
                  ) : (
                    <ButtonLink href="/sign-in?next=%2Fgroups%2Fnew">ادخل لتؤسّس مجموعة</ButtonLink>
                  )}
                </Empty>
              )
            ) : (
              <ul className="space-y-3" data-testid="group-list">
                {shown.map((group) => (
                  <li key={group.id}>
                    <GroupCard group={group} signedIn={signedIn} />
                  </li>
                ))}
              </ul>
            )}
          </div>

          {shown.length > 0 && canFound ? (
            <Link
              href="/groups/new"
              className="mt-3 flex items-center gap-3 rounded-3xl border border-dashed border-line bg-surface/60 p-4 text-ink-soft transition-colors hover:border-ink-soft hover:text-ink"
            >
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-selected text-ink">
                {ICONS.plus}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-ink">لم تجد حلقتك؟</span>
                <span className="block text-sm">أسّس مجموعة لما تحب، وادعُ إليها أهل الذوق.</span>
              </span>
            </Link>
          ) : null}
        </div>

        <aside aria-label="عن المجموعات" className="hidden lg:block lg:py-3">
          <div className="sticky top-20 space-y-4">
            {mine.length > 0 && tab !== 'mine' ? (
              <Panel
                title="مجموعاتك"
                labelId="groups-sidebar-mine"
                action={
                  <Link href="/groups?tab=mine" className="text-sm text-rubric hover:underline">
                    الكل
                  </Link>
                }
              >
                <ul className="-mx-2 space-y-0.5">
                  {mine.slice(0, 6).map((group) => (
                    <li key={group.id}>
                      <Link
                        href={`/groups/${group.id}`}
                        className="flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-selected/60"
                      >
                        <GroupMark name={group.name} imageUrl={group.iconUrl} size="sm" />
                        <span className="min-w-0 flex-1 leading-tight">
                          <span className="block truncate text-sm font-semibold">
                            <bdi>{group.name}</bdi>
                          </span>
                          <span className="block truncate text-xs text-ink-soft">
                            {groupMeta(group)}
                          </span>
                        </span>
                        {group.role && group.role !== 'member' ? (
                          <GroupRoleBadge role={group.role} />
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : null}
            <Panel title="كيف تعمل المجموعات" labelId="groups-sidebar-how">
              <ul className="space-y-2.5 text-sm leading-6 text-ink-soft">
                <li>
                  <span className="font-semibold text-ink">مفتوحة للقراءة: </span>
                  يقرأ منشوراتها كل زائر، فاختر لها اسمًا يدل عليها.
                </li>
                <li>
                  <span className="font-semibold text-ink">ينشر فيها أعضاؤها: </span>
                  انضم بنقرة، ثم انشر بيتًا أو خاطرة فيها.
                </li>
                <li>
                  <span className="font-semibold text-ink">حدّ للتأسيس: </span>
                  يؤسّس القارئ حتى {formatInteger(GROUPS_OWNED_MAX)} مجموعات، لتبقى القائمة نافعة.
                </li>
              </ul>
            </Panel>
          </div>
        </aside>
      </div>
    </div>
  );
}
