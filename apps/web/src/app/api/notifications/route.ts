import { NextResponse } from 'next/server';
import { listNotificationViews, notificationReader } from '@/lib/notifications';
import { getViewer } from '@/lib/viewer';

export const dynamic = 'force-dynamic';

/** The reader's latest notifications, for the notification center panel. */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer?.profile) {
    return NextResponse.json(
      { items: [] },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  return NextResponse.json(
    {
      items: await listNotificationViews(viewer.user.id),
      reader: await notificationReader(viewer.user.id, viewer.profile.handle),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
