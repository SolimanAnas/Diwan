import { NextResponse } from 'next/server';
import { avatarUrlFor } from '@/lib/avatar';
import { unreadNotificationCount } from '@/lib/notifications';
import { getViewer } from '@/lib/viewer';

const headers = { 'Cache-Control': 'no-store' };

export const dynamic = 'force-dynamic';

/**
 * Minimal signed-in viewer for the client header. The public shell renders
 * without auth; this endpoint hydrates the account controls after navigation.
 */
export async function GET() {
  const viewer = await getViewer();

  return NextResponse.json(
    {
      viewer: viewer
        ? {
            user: { id: viewer.user.id, role: viewer.user.role },
            profile: viewer.profile
              ? {
                  handle: viewer.profile.handle,
                  displayName: viewer.profile.displayName,
                  avatarUrl: avatarUrlFor(viewer.user.id, viewer.profile.avatarUpdatedAt),
                }
              : null,
            unreadNotifications: viewer.profile ? await unreadNotificationCount(viewer.user.id) : 0,
          }
        : null,
    },
    { headers },
  );
}
