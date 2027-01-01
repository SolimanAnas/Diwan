import 'server-only';
import { unstable_cache } from 'next/cache';
import { cache } from 'react';

/*
 * Small facts from the database that library pages use, with bounded waits: a database that is
 * paused, or slow to wake, never holds up a page. A failed read answers with the last value known.
 */

/** After a failed read, visits go without for this long instead of each waiting for the database. */
const RETRY_AFTER_MS = 60_000;
/** A sleeping database answers well within this; a paused one may not answer at all. */
const READ_TIMEOUT_MS = 5_000;
const WAITING = 'waiting to retry';

/** Development and tests always read the database, so an edit shows at once. */
const cacheEnabled = process.env.NODE_ENV === 'production';

export interface OptionalRead<T> {
  /** Names the stored value. Change it when the value's shape changes: entries outlive releases. */
  name: string;
  load: () => Promise<T>;
  /** How long the stored value is served before it is read again. Left out: never stored. */
  seconds?: number;
  /** Expiring this tag reads the value again on the next visit. */
  tag?: string;
  /** The answer when the database has none and this server never had one. */
  otherwise: T;
}

/** Run a read, but give up when the database takes too long to answer. */
export async function readInTime<T>(read: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      read(),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('timed out')), READ_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Read a value through the data cache. On failure, answer with the last value this server knew. */
export function optionalRead<T>({ name, load, seconds, tag, otherwise }: OptionalRead<T>) {
  let last = otherwise;
  let retryAt = 0;
  // Only the database is left alone after a failed read. The data cache is asked on every visit, so
  // a page saved meanwhile still carries the tag, and a value another server stored is used at once.
  const loadUnlessWaiting = async () => {
    if (Date.now() < retryAt) throw new Error(WAITING);
    return load();
  };
  const read =
    cacheEnabled && seconds !== undefined
      ? unstable_cache(loadUnlessWaiting, [name], { revalidate: seconds, tags: tag ? [tag] : [] })
      : loadUnlessWaiting;
  return cache(async (): Promise<T> => {
    try {
      last = await readInTime(read);
      retryAt = 0;
    } catch (error) {
      if (!(error instanceof Error && error.message === WAITING)) {
        retryAt = Date.now() + RETRY_AFTER_MS;
        console.error(`${name} is unavailable`, error);
      }
    }
    return last;
  });
}
