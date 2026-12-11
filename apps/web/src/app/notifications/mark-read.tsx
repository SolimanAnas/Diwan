'use client';

import { useEffect } from 'react';
import { markNotificationsRead } from '@/app/actions/notifications';
import { refreshViewer } from '@/lib/use-viewer';

/** Once the page is shown, mark everything read and clear the bell. */
export function MarkRead({ unread }: { unread: boolean }) {
  useEffect(() => {
    if (!unread) return;
    void markNotificationsRead().then(refreshViewer);
  }, [unread]);
  return null;
}
