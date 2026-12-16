/**
 * Opaque pagination cursor for newest-first lists: the (created_at, id) of the
 * last item shown. Encoded so it can travel in a URL.
 *
 * The time is kept as ISO text at the database's own precision (microseconds):
 * a JavaScript date would round it to milliseconds, and two posts in the same
 * millisecond could then be skipped or counted twice.
 */
export interface FeedCursor {
  /** UTC ISO time, e.g. 2026-12-01T10:00:00.123456Z. */
  createdAt: string;
  id: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/u;

export function encodeCursor(cursor: FeedCursor): string {
  return Buffer.from(`${cursor.createdAt}|${cursor.id}`, 'utf8').toString('base64url');
}

/** Returns null for anything that is not a cursor this app produced. */
export function decodeCursor(value: string | null | undefined): FeedCursor | null {
  if (!value || value.length > 200) return null;
  let decoded: string;
  try {
    decoded = Buffer.from(value, 'base64url').toString('utf8');
  } catch {
    return null;
  }
  const [createdAt, id] = decoded.split('|');
  if (!createdAt || !id || !UUID_RE.test(id) || !TIME_RE.test(createdAt)) return null;
  if (Number.isNaN(new Date(createdAt).getTime())) return null;
  return { createdAt, id };
}
