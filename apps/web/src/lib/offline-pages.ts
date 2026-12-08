import { clearSnapshots } from './offline-snapshots';

/**
 * Empties what was stored for offline reading (on sign-out): the public pages the
 * service worker kept, and the on-device snapshots of the person's own pages.
 */
export async function clearOfflinePages(): Promise<void> {
  try {
    if (typeof caches !== 'undefined') await caches.delete('pages-v1');
  } catch {
    // Storage may be unavailable; nothing to clear then.
  }
  await clearSnapshots();
}
