import 'server-only';
import { unstable_cache } from 'next/cache';
import { cache } from 'react';

/*
 * Small facts from the database that library pages use, with bounded waits: a database that is
 * paused, or slow to wake, never holds up a page. Optional counts may keep their last value.
 * Publication permissions must instead fail closed when a read cannot be confirmed.
 */

/** After a failed read, visits go without for this long instead of each waiting for the database. */
const RETRY_AFTER_MS = 60_000;
/** A sleeping database answers well within this; a paused one may not answer at all. */
const READ_TIMEOUT_MS = 5_000;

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
  /** False for authorization snapshots: do not reuse a process-local value after a failed read. */
  retainOnError?: boolean;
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

/** Read through the data cache, with a bounded failure cooldown. */
export function optionalRead<T>({
  name,
  load,
  seconds,
  tag,
  otherwise,
  retainOnError = true,
}: OptionalRead<T>) {
  const read =
    cacheEnabled && seconds !== undefined
      ? unstable_cache(load, [name], { revalidate: seconds, tags: tag ? [tag] : [] })
      : load;
  let last = otherwise;
  let retryAt = 0;
  return cache(async (): Promise<T> => {
    if (Date.now() < retryAt) return last;
    try {
      last = await readInTime(read);
      retryAt = 0;
    } catch (error) {
      if (!retainOnError) last = otherwise;
      retryAt = Date.now() + RETRY_AFTER_MS;
      console.error(`${name} is unavailable`, error);
    }
    return last;
  });
}
