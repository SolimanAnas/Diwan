/** Empties the pages the service worker stored for offline reading (on sign-out). */
export async function clearOfflinePages(): Promise<void> {
  try {
    if (typeof caches === 'undefined') return;
    await caches.delete('pages-v1');
  } catch {
    // Storage may be unavailable; nothing to clear then.
  }
}
