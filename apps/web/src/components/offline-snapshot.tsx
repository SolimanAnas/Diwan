'use client';

import { useEffect } from 'react';
import { saveSnapshot } from '@/lib/offline-snapshots';

/** Renders nothing; keeps a copy of what this page shows so it can be read offline. */
export function OfflineSnapshot({
  userId,
  snapshotKey,
  data,
}: {
  userId: string;
  snapshotKey: string;
  data: unknown;
}) {
  useEffect(() => {
    void saveSnapshot(userId, snapshotKey, data);
  }, [userId, snapshotKey, data]);
  return null;
}
