'use server';

import { markAllNotificationsRead } from '@/lib/notifications';
import { getViewer } from '@/lib/viewer';

/** The reader has opened the notifications page: everything shown counts as read. */
export async function markNotificationsRead(): Promise<void> {
  const viewer = await getViewer();
  if (!viewer?.profile) return;
  await markAllNotificationsRead(viewer.user.id);
}
