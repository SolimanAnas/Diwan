/**
 * Tells every endless list on the page that a post changed in place (edited, deleted,
 * hidden or removed by the team), or that an author's posts should leave the lists
 * (muted), or a group's posts should leave the مجلس (group muted). A server refresh only redraws a list's first page; the pages a reader has
 * already scrolled into live in the browser and listen for these.
 */
export type PostChange =
  | { type: 'updated'; postId: string }
  | { type: 'removed'; postId: string }
  | { type: 'author-hidden'; authorId: string }
  | { type: 'group-hidden'; groupId: string };

const EVENT = 'diwan:post-change';

export function announcePostChange(change: PostChange): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<PostChange>(EVENT, { detail: change }));
}

export function onPostChange(handler: (change: PostChange) => void): () => void {
  const listener = (event: Event) => handler((event as CustomEvent<PostChange>).detail);
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
