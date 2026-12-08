/**
 * On-device snapshots of the signed-in person's own pages (the مجلس feed and
 * السجال), so the last thing they saw stays readable without a connection.
 *
 * Snapshots live in IndexedDB, never in the shared page cache, and belong to one
 * account: saving for a different account first empties the store, and sign-out
 * empties it (see offline-pages.ts). Recording URLs are never stored.
 */
export const SNAPSHOT_DB = 'diwan-offline';
export const SNAPSHOT_STORE = 'snapshots';
const META_KEY = 'meta';
/** Finished duels kept in full (their verses), newest first. */
export const MAX_DUEL_SNAPSHOTS = 20;

export interface SnapshotRecord<T = unknown> {
  key: string;
  userId: string;
  savedAt: string;
  data: T;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(SNAPSHOT_DB, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(SNAPSHOT_STORE, { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function read<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Stores one snapshot. Failures (private mode, quota) are silent: it is only a convenience. */
export async function saveSnapshot(userId: string, key: string, data: unknown): Promise<void> {
  try {
    if (typeof indexedDB === 'undefined') return;
    const db = await open();
    try {
      const probe = db.transaction(SNAPSHOT_STORE, 'readonly').objectStore(SNAPSHOT_STORE);
      const meta = (await read(probe.get(META_KEY))) as SnapshotRecord | undefined;
      const tx = db.transaction(SNAPSHOT_STORE, 'readwrite');
      const store = tx.objectStore(SNAPSHOT_STORE);
      if (meta && meta.userId !== userId) store.clear();
      const savedAt = new Date().toISOString();
      store.put({ key: META_KEY, userId, savedAt, data: null } satisfies SnapshotRecord);
      store.put({ key, userId, savedAt, data } satisfies SnapshotRecord);
      await done(tx);
      if (key.startsWith('duel:')) await pruneDuels(db);
    } finally {
      db.close();
    }
  } catch {
    // Nothing to do: the page works the same without a snapshot.
  }
}

async function pruneDuels(db: IDBDatabase): Promise<void> {
  const tx = db.transaction(SNAPSHOT_STORE, 'readwrite');
  const store = tx.objectStore(SNAPSHOT_STORE);
  const all = (await read(store.getAll())) as SnapshotRecord[];
  const duels = all
    .filter((record) => record.key.startsWith('duel:'))
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  for (const old of duels.slice(MAX_DUEL_SNAPSHOTS)) store.delete(old.key);
  await done(tx);
}

/** Deletes every snapshot (on sign-out). */
export async function clearSnapshots(): Promise<void> {
  try {
    if (typeof indexedDB === 'undefined') return;
    await new Promise<void>((resolve) => {
      const request = indexedDB.deleteDatabase(SNAPSHOT_DB);
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    });
  } catch {
    // Storage may be unavailable; nothing to clear then.
  }
}
