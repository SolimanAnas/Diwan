import { clearAllDrafts } from './drafts';
import { clearSnapshots } from './offline-snapshots';

/**
 * Empties what was stored for offline reading (on sign-out): the public pages the
 * service worker kept, the on-device snapshots of the person's own pages, and their
 * unfinished drafts.
 */
export async function clearOfflinePages(): Promise<void> {
  try {
    if (typeof caches !== 'undefined') await caches.delete('pages-v1');
  } catch {
    // Storage may be unavailable; nothing to clear then.
  }
  clearAllDrafts();
  await clearSnapshots();
}
