import Link from 'next/link';
import { Avatar } from './avatar';
import { FrameBadge } from './avatar-frame';
import { UiIcon } from './ui-icon';
import { formatRelativeTime } from '@/lib/format';
import { isFrameKey } from '@/lib/frames';
import {
  describeNotification,
  groupNotifications,
  type NotificationLine,
  type NotificationReader,
  type NotificationView,
} from '@/lib/notification-text';

function Parts({ line }: { line: NotificationLine }) {
  return (
    <>
      {line.parts.map((part, index) =>
        part.tone === 'strong' ? (
          <strong key={index} className="font-bold">
            <bdi>{part.text}</bdi>
          </strong>
        ) : part.tone === 'soft' ? (
          <span key={index} className="text-ink-soft">
            {part.text}
          </span>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}

/** The notifications, one row each: who, what, when; unread ones highlighted. */
export function NotificationList({
  items,
  reader,
  now,
  compact = false,
  onNavigate,
}: {
  items: readonly NotificationView[];
  reader: NotificationReader;
  now: Date;
  compact?: boolean;
  onNavigate?: () => void;
}) {
  const rows = groupNotifications(items)
    .map((item) => ({ item, line: describeNotification(item, reader, now) }))
    .filter((row): row is { item: NotificationView; line: NotificationLine } => row.line !== null);
  if (rows.length === 0) return null;
  return (
    <ol className="divide-y divide-line/70">
      {rows.map(({ item, line }) => {
        const frameKey = item.kind === 'frame' ? item.data?.frameKey : undefined;
        return (
          <li key={item.id}>
            <Link
              href={line.href}
              onClick={onNavigate}
              className={`flex items-start gap-3 transition-colors hover:bg-surface/80 ${
                compact ? 'px-3 py-3' : 'px-3 py-4'
              } ${item.unread ? 'bg-accent/[0.07]' : ''}`}
            >
              {item.actor && item.others?.length ? (
                // Folded news: the newest faces, overlapping, the latest in front.
                <span
                  className={`relative shrink-0 ${compact ? 'h-10 w-14' : 'h-12 w-16'}`}
                  data-testid="grouped-avatars"
                >
                  {[item.actor, ...item.others].slice(0, 3).map((person, index) => (
                    <span
                      key={person.handle}
                      className="absolute top-0 rounded-full ring-2 ring-paper"
                      style={{
                        insetInlineStart: `${index * (compact ? 0.5 : 0.625)}rem`,
                        zIndex: 3 - index,
                      }}
                    >
                      <Avatar
                        displayName={person.displayName}
                        avatarUrl={person.avatarUrl}
                        sizeClass={compact ? 'size-10 text-lg' : 'size-12 text-xl'}
                      />
                    </span>
                  ))}
                </span>
              ) : item.actor ? (
                <Avatar
                  displayName={item.actor.displayName}
                  avatarUrl={item.actor.avatarUrl}
                  sizeClass={compact ? 'size-10 text-lg' : 'size-12 text-xl'}
                />
              ) : isFrameKey(frameKey) ? (
                <FrameBadge frame={frameKey} sizeClass={compact ? 'size-10' : 'size-12'} />
              ) : (
                <span
                  className={`grid shrink-0 place-items-center rounded-full border border-line bg-surface ${
                    compact ? 'size-10' : 'size-12'
                  }`}
                >
                  <UiIcon name="bell" />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className={`block leading-relaxed wrap-anywhere ${compact ? 'text-sm' : ''}`}>
                  <Parts line={line} />
                </span>
                <time
                  dateTime={item.createdAt}
                  className={`mt-0.5 block text-xs ${item.unread ? 'font-semibold text-rubric' : 'text-ink-soft'}`}
                >
                  {formatRelativeTime(new Date(item.createdAt), now)}
                </time>
              </span>
              {item.unread ? (
                <span className="mt-2 size-2.5 shrink-0 rounded-full bg-accent">
                  <span className="sr-only">جديد</span>
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
