import { schema } from '@workspace/db';
import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { avatarUrlFor } from '@/lib/avatar';
import { getDb } from '@/lib/db';
import { isFrameKey } from '@/lib/frames';
import { unreadNotificationCount } from '@/lib/notifications';
import { getViewer } from '@/lib/viewer';

const headers = { 'Cache-Control': 'no-store' };

export const dynamic = 'force-dynamic';

/** Extras for the header. Best effort: if they cannot be read, the header still shows the account. */
async function headerExtras(userId: string) {
  const [unread, frame] = await Promise.all([
    unreadNotificationCount(userId).catch((error: unknown) => {
      console.error('unread count failed', error);
      return 0;
    }),
    getDb()
      .select({ frameKey: schema.profiles.frameKey })
      .from(schema.profiles)
      .where(eq(schema.profiles.userId, userId))
      .limit(1)
      .then(([row]) => (isFrameKey(row?.frameKey) ? row.frameKey : null))
      .catch((error: unknown) => {
        console.error('frame lookup failed', error);
        return null;
      }),
  ]);
  return { unread, frame };
}

/**
 * Minimal signed-in viewer for the client header. The public shell renders
 * without auth; this endpoint hydrates the account controls after navigation.
 */
export async function GET() {
  const viewer = await getViewer();
  const extras = viewer?.profile ? await headerExtras(viewer.user.id) : { unread: 0, frame: null };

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
                  frameKey: extras.frame,
                }
              : null,
            unreadNotifications: extras.unread,
          }
        : null,
    },
    { headers },
  );
}
