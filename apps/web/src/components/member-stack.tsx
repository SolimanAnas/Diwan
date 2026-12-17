import type { GroupMemberPreview } from '@/lib/group-rules';
import { Avatar } from './avatar';

/** A few members' pictures overlapping, as a glance at who is inside. */
export function MemberStack({
  members,
  sizeClass = 'size-7 text-sm',
}: {
  members: GroupMemberPreview[];
  sizeClass?: string;
}) {
  if (members.length === 0) return null;
  return (
    <span aria-hidden="true" className="flex shrink-0 items-center -space-x-2">
      {members.map((member) => (
        <Avatar
          key={member.userId}
          displayName={member.displayName}
          avatarUrl={member.avatarUrl}
          sizeClass={sizeClass}
          className="ring-2 ring-surface"
        />
      ))}
    </span>
  );
}
