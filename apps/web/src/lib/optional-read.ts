import 'server-only';
import { unstable_cache } from 'next/cache';
import { cache } from 'react';

/*
 * Small cached facts from the database, with bounded waits during an outage. Optional
 * counts can use a last-known value; publication checks must discard failed refreshes.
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
  /** How long the stored value is served before it is read again. */
  seconds: number;
  /** Expiring this tag reads the value again on the next visit. */
  tag?: string;
  /** The answer when the database has none and this server never had one. */
  otherwise: T;
  /** Publication checks must not reuse an in-process value after a failed refresh. */
  discardOnFailure?: boolean;
}

/** Read through the data cache, with a bounded wait and a configurable failure fallback. */
export function optionalRead<T>({
  name,
  load,
  seconds,
  tag,
  otherwise,
  discardOnFailure = false,
}: OptionalRead<T>) {
  const read = cacheEnabled
    ? unstable_cache(load, [name], { revalidate: seconds, tags: tag ? [tag] : [] })
    : load;
  let last = otherwise;
  let retryAt = 0;
  return cache(async (): Promise<T> => {
    if (Date.now() < retryAt) return last;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      last = await Promise.race([
        read(),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error('timed out')), READ_TIMEOUT_MS);
        }),
      ]);
    } catch (error) {
      retryAt = Date.now() + RETRY_AFTER_MS;
      if (discardOnFailure) last = otherwise;
      console.error(`${name} is unavailable`, error);
    } finally {
      clearTimeout(timer);
    }
    return last;
  });
}
