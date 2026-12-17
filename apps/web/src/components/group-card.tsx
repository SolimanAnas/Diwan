import Link from 'next/link';
import { formatCount, MEMBER_FORMS, POST_FORMS } from '@/lib/format';
import {
  groupCategoryLabel,
  groupRoleLabel,
  type GroupCard as GroupCardData,
  type GroupRole,
} from '@/lib/group-rules';
import { GroupMark } from './group-mark';
import { JoinGroupButton } from './join-group-button';
import { MemberStack } from './member-stack';

/** Who the reader is in a group, as a small badge. */
export function GroupRoleBadge({
  role,
  feminine = false,
}: {
  role: GroupRole;
  feminine?: boolean;
}) {
  return (
    <span
      className="inline-flex min-h-6 items-center rounded-full bg-selected px-2.5 text-xs font-medium text-ink"
      data-testid="group-role-badge"
    >
      {groupRoleLabel(role, feminine)}
    </span>
  );
}

/** The line under a group's name: its size and, when it has any, its recent activity. */
export function groupMeta(group: { memberCount: number; recentPosts: number }): string {
  const members = formatCount(group.memberCount, MEMBER_FORMS);
  return group.recentPosts > 0
    ? `${members} · ${formatCount(group.recentPosts, POST_FORMS)} هذا الشهر`
    : members;
}

/**
 * One group in the directory: its mark, name and activity, the start of its
 * description, a glance at its members, and a one-tap join (a private group is
 * joined from its page, by request or invite). The whole card opens the group; the
 * join pill sits above that link.
 */
export function GroupCard({ group, signedIn }: { group: GroupCardData; signedIn: boolean }) {
  return (
    <article
      className="group/card relative flex gap-3 rounded-3xl border border-line/80 bg-surface p-3.5 shadow-[0_8px_24px_-20px_rgb(80_55_10/0.4)] transition-[border-color,box-shadow] duration-200 hover:border-ink-soft/60 hover:shadow-[0_12px_28px_-18px_rgb(80_55_10/0.45)] sm:p-4"
      data-testid="group-card"
    >
      <GroupMark name={group.name} imageUrl={group.iconUrl} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-verse text-lg leading-snug font-bold wrap-anywhere">
              <Link
                href={`/groups/${group.id}`}
                className="after:absolute after:inset-0 after:rounded-3xl after:content-[''] focus-visible:outline-none"
              >
                <bdi>{group.name}</bdi>
              </Link>
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-ink-soft">
              {group.visibility === 'private' ? (
                <>
                  <span
                    className="inline-flex items-center gap-1"
                    data-testid="group-private-badge"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="size-3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" />
                      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
                    </svg>
                    خاصة
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              ) : null}
              <span>{groupMeta(group)}</span>
              {group.category ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{groupCategoryLabel(group.category)}</span>
                </>
              ) : null}
              {group.recentPosts > 0 ? (
                <span className="inline-flex items-center gap-1 text-success">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                  نشطة
                </span>
              ) : null}
            </p>
          </div>
          {group.role ? (
            <GroupRoleBadge role={group.role} />
          ) : signedIn && group.visibility === 'open' ? (
            <JoinGroupButton
              groupId={group.id}
              groupName={group.name}
              initiallyMember={false}
              compact
            />
          ) : null}
        </div>
        {group.description ? (
          <p className="mt-2 line-clamp-2 text-pretty text-sm leading-6 wrap-anywhere text-ink">
            {group.description}
          </p>
        ) : null}
        {group.previewMembers.length > 0 ? (
          <div className="mt-2.5 flex items-center gap-2 text-xs text-ink-soft">
            <MemberStack members={group.previewMembers} sizeClass="size-6 text-xs" />
            <span className="truncate">
              <bdi>{group.previewMembers[0]!.displayName}</bdi>
              {group.memberCount > 1 ? ' وآخرون' : ''}
            </span>
          </div>
        ) : null}
      </div>
    </article>
  );
}
