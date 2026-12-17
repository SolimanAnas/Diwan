'use server';

import { schema } from '@workspace/db';
import { and, count, eq, gt, isNull, or, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { ACTION_LIMIT_MESSAGE, withinActionLimit } from '@/lib/action-limits';
import { getDb } from '@/lib/db';
import { syncFramesQuietly } from '@/lib/frames-server';
import { notify } from '@/lib/notifications';
import { FOLLOWS_PER_DAY } from '@/lib/post-rules';
import { postReadableInGroups } from '@/lib/group-access';
import { isBlockedEitherWay } from '@/lib/posts';
import { getViewer } from '@/lib/viewer';

const { posts, postReactions, reposts, savedItems, follows, blocks, mutes, users, groups } = schema;
const uuid = z.uuid();
const userId = z.string().min(1).max(64);

/** A live post the viewer may read, with whether it sits in a private group. */
async function visiblePost(postId: string, viewerId: string) {
  const [row] = await getDb()
    .select({
      id: posts.id,
      authorId: posts.authorId,
      replyToId: posts.replyToId,
      inPrivateGroup: sql<boolean>`EXISTS (SELECT 1 FROM ${groups} AS g
        WHERE g.id = ${posts.groupId} AND g.visibility = 'private')`,
    })
    .from(posts)
    .where(
      and(
        eq(posts.id, postId),
        isNull(posts.deletedAt),
        eq(posts.moderationState, 'visible'),
        postReadableInGroups(viewerId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function toggleLike(
  postId: string,
): Promise<{ liked: boolean; count: number } | null> {
  const viewer = await getViewer();
  if (!viewer?.profile || !uuid.safeParse(postId).success) return null;
  const post = await visiblePost(postId, viewer.user.id);
  if (!post || (await isBlockedEitherWay(viewer.user.id, post.authorId))) return null;

  const db = getDb();
  const removed = await db
    .delete(postReactions)
    .where(and(eq(postReactions.postId, postId), eq(postReactions.userId, viewer.user.id)))
    .returning({ postId: postReactions.postId });
  if (removed.length === 0) {
    if (!(await withinActionLimit(viewer.user.id, 'like'))) return null;
    await db.insert(postReactions).values({ postId, userId: viewer.user.id }).onConflictDoNothing();
    // Likes on one post gather into a single unread notification.
    await notify({
      recipientId: post.authorId,
      actorId: viewer.user.id,
      kind: 'like',
      postId,
      groupKey: `like:${postId}`,
    });
    await syncFramesQuietly(post.authorId);
  }
  const [total] = await db
    .select({ value: count() })
    .from(postReactions)
    .where(eq(postReactions.postId, postId));
  return { liked: removed.length === 0, count: total?.value ?? 0 };
}

/**
 * Share someone else's post with one's followers, unchanged, or take that back. Top-level
 * posts only (a reply reads wrong out of its thread), and never one's own post.
 */
export async function toggleRepost(
  postId: string,
): Promise<{ reposted: boolean; count: number } | null> {
  const viewer = await getViewer();
  if (!viewer?.profile || !uuid.safeParse(postId).success) return null;
  const db = getDb();
  const removed = await db
    .delete(reposts)
    .where(and(eq(reposts.postId, postId), eq(reposts.userId, viewer.user.id)))
    .returning({ postId: reposts.postId });
  if (removed.length === 0) {
    const post = await visiblePost(postId, viewer.user.id);
    // A private group's posts stay inside it: they are not reposted to followers.
    if (!post || post.replyToId || post.inPrivateGroup || post.authorId === viewer.user.id) {
      return null;
    }
    if (await isBlockedEitherWay(viewer.user.id, post.authorId)) return null;
    if (!(await withinActionLimit(viewer.user.id, 'repost'))) return null;
    await db.insert(reposts).values({ postId, userId: viewer.user.id }).onConflictDoNothing();
    // Reposts of one post gather into a single unread notification, as likes do.
    await notify({
      recipientId: post.authorId,
      actorId: viewer.user.id,
      kind: 'repost',
      postId,
      groupKey: `repost:${postId}`,
    });
  }
  const [total] = await db
    .select({ value: count() })
    .from(reposts)
    .where(eq(reposts.postId, postId));
  return { reposted: removed.length === 0, count: total?.value ?? 0 };
}

export async function toggleSavePost(postId: string): Promise<{ saved: boolean } | null> {
  const viewer = await getViewer();
  if (!viewer?.profile || !uuid.safeParse(postId).success) return null;
  if (!(await visiblePost(postId, viewer.user.id))) return null;
  const db = getDb();
  const removed = await db
    .delete(savedItems)
    .where(and(eq(savedItems.userId, viewer.user.id), eq(savedItems.postId, postId)))
    .returning({ id: savedItems.id });
  if (removed.length === 0) {
    if (!(await withinActionLimit(viewer.user.id, 'save'))) return null;
    await db.insert(savedItems).values({ userId: viewer.user.id, postId }).onConflictDoNothing();
  }
  if (removed.length === 0) await syncFramesQuietly(viewer.user.id);
  revalidatePath('/saved');
  return { saved: removed.length === 0 };
}

export async function toggleSaveVerse(verseId: string): Promise<{ saved: boolean } | null> {
  const viewer = await getViewer();
  if (!viewer?.profile || !uuid.safeParse(verseId).success) return null;
  const db = getDb();
  const [verse] = await db
    .select({ id: schema.verses.id })
    .from(schema.verses)
    .innerJoin(schema.poems, eq(schema.poems.id, schema.verses.poemId))
    .where(and(eq(schema.verses.id, verseId), eq(schema.poems.isPublished, true)))
    .limit(1);
  if (!verse) return null;
  const removed = await db
    .delete(savedItems)
    .where(and(eq(savedItems.userId, viewer.user.id), eq(savedItems.verseId, verseId)))
    .returning({ id: savedItems.id });
  if (removed.length === 0) {
    if (!(await withinActionLimit(viewer.user.id, 'save'))) return null;
    await db.insert(savedItems).values({ userId: viewer.user.id, verseId }).onConflictDoNothing();
  }
  if (removed.length === 0) await syncFramesQuietly(viewer.user.id);
  revalidatePath('/saved');
  return { saved: removed.length === 0 };
}

export async function toggleSavePoet(poetId: string): Promise<{ saved: boolean } | null> {
  const viewer = await getViewer();
  if (!viewer?.profile || !uuid.safeParse(poetId).success) return null;
  const db = getDb();
  const [poet] = await db
    .select({ id: schema.poets.id })
    .from(schema.poets)
    .where(eq(schema.poets.id, poetId))
    .limit(1);
  if (!poet) return null;
  const removed = await db
    .delete(savedItems)
    .where(and(eq(savedItems.userId, viewer.user.id), eq(savedItems.poetId, poetId)))
    .returning({ id: savedItems.id });
  if (removed.length === 0) {
    if (!(await withinActionLimit(viewer.user.id, 'save'))) return null;
    await db.insert(savedItems).values({ userId: viewer.user.id, poetId }).onConflictDoNothing();
  }
  if (removed.length === 0) await syncFramesQuietly(viewer.user.id);
  revalidatePath('/saved');
  return { saved: removed.length === 0 };
}

export async function toggleSavePoem(poemId: string): Promise<{ saved: boolean } | null> {
  const viewer = await getViewer();
  if (!viewer?.profile || !uuid.safeParse(poemId).success) return null;
  const db = getDb();
  const [poem] = await db
    .select({ id: schema.poems.id })
    .from(schema.poems)
    .where(and(eq(schema.poems.id, poemId), eq(schema.poems.isPublished, true)))
    .limit(1);
  if (!poem) return null;
  const removed = await db
    .delete(savedItems)
    .where(and(eq(savedItems.userId, viewer.user.id), eq(savedItems.poemId, poemId)))
    .returning({ id: savedItems.id });
  if (removed.length === 0) {
    if (!(await withinActionLimit(viewer.user.id, 'save'))) return null;
    await db.insert(savedItems).values({ userId: viewer.user.id, poemId }).onConflictDoNothing();
  }
  if (removed.length === 0) await syncFramesQuietly(viewer.user.id);
  revalidatePath('/saved');
  return { saved: removed.length === 0 };
}

export interface FollowResult {
  following: boolean;
  message?: string;
}

export async function toggleFollow(targetUserId: string): Promise<FollowResult | null> {
  const viewer = await getViewer();
  if (!viewer?.profile || !userId.safeParse(targetUserId).success) return null;
  if (targetUserId === viewer.user.id) return null;
  const db = getDb();

  const removed = await db
    .delete(follows)
    .where(and(eq(follows.followerId, viewer.user.id), eq(follows.followeeId, targetUserId)))
    .returning({ id: follows.followeeId });
  if (removed.length > 0) {
    revalidatePath('/feed');
    return { following: false };
  }

  if (await isBlockedEitherWay(viewer.user.id, targetUserId)) {
    return { following: false, message: 'لا يمكنك متابعة هذا الحساب.' };
  }
  // Unfollowing deletes the row, so the daily count below cannot see a follow/unfollow loop.
  if (!(await withinActionLimit(viewer.user.id, 'follow'))) {
    return { following: false, message: ACTION_LIMIT_MESSAGE };
  }
  const [recent] = await db
    .select({ value: count() })
    .from(follows)
    .where(
      and(
        eq(follows.followerId, viewer.user.id),
        gt(follows.createdAt, new Date(Date.now() - 86_400_000)),
      ),
    );
  if ((recent?.value ?? 0) >= FOLLOWS_PER_DAY) {
    return { following: false, message: 'بلغت حد المتابعات اليوم. حاول غدًا.' };
  }
  const [target] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, targetUserId))
    .limit(1);
  if (!target) return null;
  await db
    .insert(follows)
    .values({ followerId: viewer.user.id, followeeId: targetUserId })
    .onConflictDoNothing();
  // Keyed by follower: unfollowing and following again does not notify twice.
  await notify({
    recipientId: targetUserId,
    actorId: viewer.user.id,
    kind: 'follow',
    groupKey: `follow:${viewer.user.id}`,
  });
  revalidatePath('/feed');
  return { following: true };
}

/**
 * Block or unblock a reader. Blocking also ends follows in both directions;
 * afterwards neither sees the other's posts, and neither can reply or follow.
 */
export async function toggleBlock(targetUserId: string): Promise<{ blocked: boolean } | null> {
  const viewer = await getViewer();
  if (!viewer?.profile || !userId.safeParse(targetUserId).success) return null;
  if (targetUserId === viewer.user.id) return null;
  const db = getDb();
  const removed = await db
    .delete(blocks)
    .where(and(eq(blocks.blockerId, viewer.user.id), eq(blocks.blockedId, targetUserId)))
    .returning({ id: blocks.blockedId });
  if (removed.length > 0) {
    revalidatePath('/feed');
    return { blocked: false };
  }
  await db.transaction(async (tx) => {
    await tx
      .insert(blocks)
      .values({ blockerId: viewer.user.id, blockedId: targetUserId })
      .onConflictDoNothing();
    await tx
      .delete(follows)
      .where(
        or(
          and(eq(follows.followerId, viewer.user.id), eq(follows.followeeId, targetUserId)),
          and(eq(follows.followerId, targetUserId), eq(follows.followeeId, viewer.user.id)),
        ),
      );
  });
  revalidatePath('/feed');
  return { blocked: true };
}

/**
 * Mute or unmute a reader: their posts leave the viewer's feeds and their replies, likes and
 * follows stop notifying the viewer. One-way and silent. Setting the same state twice is
 * harmless, and it is never rate limited.
 */
export async function setMute(
  targetUserId: string,
  muted: boolean,
): Promise<{ muted: boolean } | null> {
  const viewer = await getViewer();
  if (!viewer?.profile || !userId.safeParse(targetUserId).success) return null;
  if (targetUserId === viewer.user.id || typeof muted !== 'boolean') return null;
  const db = getDb();
  if (muted) {
    const [target] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);
    if (!target) return null;
    await db
      .insert(mutes)
      .values({ muterId: viewer.user.id, mutedId: targetUserId })
      .onConflictDoNothing();
  } else {
    await db
      .delete(mutes)
      .where(and(eq(mutes.muterId, viewer.user.id), eq(mutes.mutedId, targetUserId)));
  }
  revalidatePath('/feed');
  revalidatePath('/settings');
  return { muted };
}
