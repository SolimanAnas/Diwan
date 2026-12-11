import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { NotificationList } from '@/components/notification-list';
import { UiIcon } from '@/components/ui-icon';
import { listNotificationViews, notificationReader } from '@/lib/notifications';
import { describeNotification } from '@/lib/notification-text';
import { getViewer } from '@/lib/viewer';
import { MarkRead } from './mark-read';

export const metadata: Metadata = { title: 'الإشعارات', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function NotificationsPage() {
  const viewer = await getViewer();
  if (!viewer) redirect('/sign-in?next=/notifications');
  if (!viewer.profile) redirect('/onboarding');

  const reader = await notificationReader(viewer.user.id, viewer.profile.handle);
  const items = (await listNotificationViews(viewer.user.id)).filter(
    (item) => describeNotification(item, reader) !== null,
  );
  const fresh = items.filter((item) => item.unread);
  const earlier = items.filter((item) => !item.unread);
  const now = new Date();

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="font-verse text-3xl font-bold">الإشعارات</h1>
      <MarkRead unread={fresh.length > 0} />

      {items.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-line bg-surface/60 px-6 py-10 text-center">
          <UiIcon name="bell" size="lg" className="mx-auto opacity-70" />
          <p className="mt-4 text-lg">لا إشعارات بعد.</p>
          <p className="mt-1 text-ink-soft">
            حين يردّ عليك أحد، أو يتابعك، أو ينتهي سجال لك، أو تنال وسامًا، تجده هنا.
          </p>
        </div>
      ) : (
        <div data-testid="notifications" className="mt-6 space-y-6">
          {fresh.length > 0 ? (
            <section aria-labelledby="notifications-new">
              <h2 id="notifications-new" className="mb-2 text-lg font-bold">
                الجديدة
              </h2>
              <div className="overflow-hidden rounded-2xl border border-line bg-paper">
                <NotificationList items={fresh} reader={reader} now={now} />
              </div>
            </section>
          ) : null}
          {earlier.length > 0 ? (
            <section aria-labelledby="notifications-earlier">
              <h2 id="notifications-earlier" className="mb-2 text-lg font-bold">
                السابقة
              </h2>
              <div className="overflow-hidden rounded-2xl border border-line bg-paper">
                <NotificationList items={earlier} reader={reader} now={now} />
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
