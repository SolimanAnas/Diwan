/** The latest of these events determines whether a public correction is shown. */
export const ATTRIBUTION_EVENTS = {
  correct: 'post.attribution_correction',
  withdraw: 'post.attribution_correction_withdrawn',
} as const;

/** Audit action for an admin removing a post's pictures or caption. */
export const REDACTED_EVENT = 'post.redacted';

/** Typed by an admin to confirm a permanent deletion. */
export const PURGE_CONFIRMATION = 'احذف';

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu;

export function parseAttributionSource(value: string) {
  if (!value || value.length > 300 || !/^(?:\/[^/]|https:\/\/diwanlibrary\.com\/)/iu.test(value))
    return null;
  try {
    const url = new URL(value, 'https://diwanlibrary.com');
    if (url.origin !== 'https://diwanlibrary.com' || url.username || url.password || url.search)
      return null;
    const verse = /^\/verses\/([^/]+)\/?$/u.exec(url.pathname);
    if (verse?.[1] && UUID.test(verse[1]) && !url.hash) return { verseId: verse[1].toLowerCase() };
    const poem = /^\/poems\/([a-z0-9-]{1,160})\/?$/u.exec(url.pathname);
    const position = Number(/^#v([1-9][0-9]{0,5})$/u.exec(url.hash)?.[1]);
    return poem?.[1] && Number.isSafeInteger(position) ? { poemSlug: poem[1], position } : null;
  } catch {
    return null;
  }
}
