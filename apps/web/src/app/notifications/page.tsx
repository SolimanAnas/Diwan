import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Avatar } from '@/components/avatar';
import { UiIcon } from '@/components/ui-icon';
import { ACHIEVEMENT_MAP } from '@/lib/duels/achievements';
import { FRAME_MAP } from '@/lib/frames';
import { formatInteger, formatRelativeTime } from '@/lib/format';
import { listNotifications, type NotificationItem } from '@/lib/notifications';
import { getViewer } from '@/lib/viewer';
import { MarkRead } from './mark-read';

export const metadata: Metadata = { title: 'الإشعارات', robots: { index: false } };
export const dynamic = 'force-dynamic';

interface Line {
  href: string;
  text: React.ReactNode;
}

function describe(item: NotificationItem, ownHandle: string): Line | null {
  const who = item.actor ? <strong className="font-bold">{item.actor.displayName}</strong> : null;
  const quote = item.postExcerpt ? (
    <span className="text-ink-soft"> «{item.postExcerpt}»</span>
  ) : null;
  const postHref = item.postId ? `/posts/${item.threadRootId ?? item.postId}` : null;

  switch (item.kind) {
    case 'reply':
      if (!who || !postHref) return null;
      return {
        href: postHref,
        text: (
          <>
            ردّ {who} عليك:{quote}
          </>
        ),
      };
    case 'like': {
      if (!who || !postHref) return null;
      const others = Math.max(0, item.likeCount - 1);
      return {
        href: postHref,
        text: (
          <>
            أُعجب {who}
            {others > 0 ? ` و${formatInteger(others)} ${others === 1 ? 'آخر' : 'آخرون'}` : ''}{' '}
            بمنشورك{quote}
          </>
        ),
      };
    }
    case 'follow':
      if (!who || !item.actor) return null;
      return { href: `/u/${item.actor.handle}`, text: <>بدأ {who} متابعتك</> };
    case 'duel_joined':
      if (!who || !item.duelId) return null;
      return { href: `/duels/${item.duelId}`, text: <>قبِل {who} دعوتك إلى السجال، والدور عليه</> };
    case 'duel_result': {
      if (!who || !item.duelId) return null;
      const result = item.data?.result;
      const text =
        result === 'won' ? (
          <>فزت في سجالك مع {who}</>
        ) : result === 'lost' ? (
          <>انتهى سجالك مع {who} بخسارتك</>
        ) : (
          <>انتهى سجالك مع {who} بالتعادل</>
        );
      return { href: `/duels/${item.duelId}`, text };
    }
    case 'achievement': {
      const def = item.data?.achievementKey ? ACHIEVEMENT_MAP.get(item.data.achievementKey) : null;
      if (!def) return null;
      return {
        href: `/u/${ownHandle}`,
        text: (
          <>
            نلت إنجازًا جديدًا: <strong className="font-bold">{def.titleAr}</strong>
            <span className="text-ink-soft"> — {def.descriptionAr}</span>
          </>
        ),
      };
    }
    case 'frame': {
      const frame = item.data?.frameKey ? FRAME_MAP.get(item.data.frameKey) : null;
      if (!frame) return null;
      return {
        href: '/badges',
        text: (
          <>
            نلت وسامًا جديدًا: <strong className="font-bold">{frame.titleAr}</strong>
            <span className="text-ink-soft"> — ارتدِه ليزيّن صورتك</span>
          </>
        ),
      };
    }
    default:
      return null;
  }
}

export default async function NotificationsPage() {
  const viewer = await getViewer();
  if (!viewer) redirect('/sign-in?next=/notifications');
  if (!viewer.profile) redirect('/onboarding');

  const items = await listNotifications(viewer.user.id);
  const now = new Date();
  const lines = items
    .map((item) => ({ item, line: describe(item, viewer.profile!.handle) }))
    .filter((entry): entry is { item: NotificationItem; line: Line } => entry.line !== null);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="font-verse text-3xl font-bold">الإشعارات</h1>
      <MarkRead unread={items.some((item) => item.unread)} />

      {lines.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-line bg-surface/60 px-6 py-10 text-center">
          <UiIcon name="bell" size="lg" className="mx-auto opacity-70" />
          <p className="mt-4 text-lg">لا إشعارات بعد.</p>
          <p className="mt-1 text-ink-soft">
            حين يردّ عليك أحد، أو يتابعك، أو ينتهي سجال لك، تجده هنا.
          </p>
        </div>
      ) : (
        <ol data-testid="notifications" className="mt-6 divide-y divide-line border-y border-line">
          {lines.map(({ item, line }) => (
            <li key={item.id}>
              <Link
                href={line.href}
                className={`flex items-start gap-3 px-2 py-4 transition-colors hover:bg-surface/70 ${
                  item.unread ? 'bg-accent/5' : ''
                }`}
              >
                {item.actor ? (
                  <Avatar
                    displayName={item.actor.displayName}
                    avatarUrl={item.actor.avatarUrl}
                    sizeClass="size-10 text-lg"
                  />
                ) : (
                  <span className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface">
                    <UiIcon name="bell" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block leading-relaxed">{line.text}</span>
                  <time
                    dateTime={item.createdAt.toISOString()}
                    className="mt-1 block text-sm text-ink-soft"
                  >
                    {formatRelativeTime(item.createdAt, now)}
                  </time>
                </span>
                {item.unread ? (
                  <span className="mt-2 size-2.5 shrink-0 rounded-full bg-accent">
                    <span className="sr-only">جديد</span>
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
