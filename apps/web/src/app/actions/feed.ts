'use server';

import { z } from 'zod';
import { decodeCursor } from '@/lib/feed-cursor';
import { getGroup } from '@/lib/groups';
import {
  countNewerPosts,
  getAuthorByHandle,
  getPoemRecordings,
  getPost,
  getRelationship,
  getSourcePage,
  type FeedSource,
  type PostPage,
  type PostView,
} from '@/lib/posts';
import { getViewer } from '@/lib/viewer';

/** What a page asks for: the same names its URL uses, checked again here. */
const sourceInput = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('feed'),
    tab: z.enum(['discover', 'following', 'recordings', 'mine']),
  }),
  z.object({ type: z.literal('group'), groupId: z.uuid() }),
  z.object({
    type: z.literal('profile'),
    handle: z.string().min(1).max(64),
    tab: z.enum(['all', 'original', 'recitations']),
  }),
]);

export type FeedSourceInput = z.input<typeof sourceInput>;

/**
 * Turns what the browser asked for into a source this viewer may read, or null:
 * a private tab while signed out, a group that is gone, or a profile hidden by a block.
 */
async function resolveSource(input: unknown, viewerId: string | null): Promise<FeedSource | null> {
  const parsed = sourceInput.safeParse(input);
  if (!parsed.success) return null;
  const source = parsed.data;
  if (source.type === 'feed') {
    if ((source.tab === 'following' || source.tab === 'mine') && !viewerId) return null;
    return source;
  }
  if (source.type === 'group') {
    return (await getGroup(source.groupId, viewerId)) ? source : null;
  }
  const profile = await getAuthorByHandle(source.handle);
  if (!profile) return null;
  const relationship = await getRelationship(profile.userId, viewerId);
  if (relationship.viewerBlocked || relationship.blockedViewer) return null;
  return { type: 'profile', authorId: profile.userId, tab: source.tab };
}

/** The next page of a list, for endless scrolling. */
export async function loadMorePosts(input: FeedSourceInput, cursor: string): Promise<PostPage> {
  const viewer = await getViewer();
  const viewerId = viewer?.user.id ?? null;
  const decoded = decodeCursor(cursor);
  const source = decoded ? await resolveSource(input, viewerId) : null;
  if (!source || !decoded) return { posts: [], nextCursor: null };
  return getSourcePage(source, viewerId, decoded);
}

/** How many posts arrived above `newest` (the top post on screen), for the «new posts» pill. */
export async function newPostsSince(input: FeedSourceInput, newest: string): Promise<number> {
  const viewer = await getViewer();
  const viewerId = viewer?.user.id ?? null;
  const since = decodeCursor(newest);
  const source = since ? await resolveSource(input, viewerId) : null;
  if (!source || !since) return 0;
  return countNewerPosts(source, viewerId, since);
}

/**
 * One post as this viewer may see it now, to redraw it in a list after an edit; null when
 * it is gone, hidden or no longer the viewer's to see, so the list can drop it.
 */
export async function reloadPost(postId: string): Promise<PostView | null> {
  if (!z.uuid().safeParse(postId).success) return null;
  const viewer = await getViewer();
  return getPost(postId, viewer?.user.id ?? null);
}

export interface PoemRecordingsView {
  posts: PostView[];
  signedIn: boolean;
  canModerate: boolean;
}

/** Readers' recordings of one poem, as this viewer may see them. */
export async function loadPoemRecordings(poemId: string): Promise<PoemRecordingsView> {
  if (!z.uuid().safeParse(poemId).success) {
    return { posts: [], signedIn: false, canModerate: false };
  }
  const viewer = await getViewer();
  const { posts } = await getPoemRecordings(poemId, viewer?.user.id ?? null);
  return {
    posts,
    signedIn: Boolean(viewer?.profile),
    canModerate: viewer?.user.role === 'admin',
  };
}
