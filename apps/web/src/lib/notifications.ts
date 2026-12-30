import 'server-only';
import { schema } from '@workspace/db';
import {
  and,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { avatarUrlFor } from './avatar';
import { getDb } from './db';
import { readableInGroups } from './group-access';
import type { NotificationReader, NotificationView } from './notification-text';

const { notifications, profiles, posts, blocks, mutes, postReactions, groups } = schema;

/** Kinds a mute silences. Duel and system notifications still arrive, so a match never stalls. */
export const MUTABLE_KINDS = [
  'reply',
  'like',
  'follow',
  'mention',
  'repost',
  'quote',
  'group_post',
] as const satisfies readonly NotificationKind[];

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type NotificationData = NonNullable<(typeof schema.notifications.$inferSelect)['data']>;
export type NotificationKind = (typeof schema.notificationKind.enumValues)[number];

export interface NewNotification {
  recipientId: string;
  actorId: string | null;
  kind: NotificationKind;
  postId?: string | null;
  duelId?: string | null;
  /** The group a group_* notification is about. */
  groupId?: string | null;
  data?: NotificationData | null;
  /**
   * While an unread notification with the same key exists, refresh it instead of adding
   * another (likes on one post, a reader who follows, unfollows and follows again).
   */
  groupKey?: string | null;
}

/** Notifications shown per page, and how long read ones are kept. */
export const NOTIFICATIONS_PAGE_SIZE = 40;
const READ_RETENTION_MS = 90 * 86_400_000;

/** `recipient:actor` pairs among `items` where the recipient muted the actor. */
async function mutedPairs(db: Db | Tx, items: readonly NewNotification[]): Promise<Set<string>> {
  const social = items.filter(
    (n): n is NewNotification & { actorId: string } =>
      n.actorId !== null && (MUTABLE_KINDS as readonly string[]).includes(n.kind),
  );
  if (social.length === 0) return new Set();
  const rows = await db
    .select({ muterId: mutes.muterId, mutedId: mutes.mutedId })
    .from(mutes)
    .where(
      or(...social.map((n) => and(eq(mutes.muterId, n.recipientId), eq(mutes.mutedId, n.actorId)))),
    );
  return new Set(rows.map((row) => `${row.muterId}:${row.mutedId}`));
}

async function insertNotifications(db: Db | Tx, items: readonly NewNotification[]): Promise<void> {
  const muted = await mutedPairs(db, items);
  // Nobody is told about their own actions, nor by a reader they muted.
  const rows = items.filter(
    (n) =>
      n.recipientId !== n.actorId &&
      !(
        (MUTABLE_KINDS as readonly string[]).includes(n.kind) &&
        muted.has(`${n.recipientId}:${n.actorId}`)
      ),
  );
  for (const n of rows) {
    const values = {
      recipientId: n.recipientId,
      actorId: n.actorId,
      kind: n.kind,
      postId: n.postId ?? null,
      duelId: n.duelId ?? null,
      groupId: n.groupId ?? null,
      data: n.data ?? null,
      groupKey: n.groupKey ?? null,
    };
    if (values.groupKey) {
      await db
        .insert(notifications)
        .values(values)
        .onConflictDoUpdate({
          target: [notifications.recipientId, notifications.groupKey],
          targetWhere: sql`${notifications.readAt} IS NULL AND ${notifications.groupKey} IS NOT NULL`,
          set: { actorId: values.actorId, data: values.data, createdAt: sql`now()` },
        });
    } else {
      await db.insert(notifications).values(values);
    }
  }
}

/**
 * Record notifications inside a caller's transaction: they commit or roll back with the
 * event they describe (a settled duel, an unlocked achievement).
 */
export async function notifyInTransaction(
  tx: Tx,
  items: readonly NewNotification[],
): Promise<void> {
  await insertNotifications(tx, items);
}

/**
 * Record notifications after an action has succeeded. Best effort: a failure here is logged
 * and never undoes or fails the like, reply or follow that caused it.
 */
export async function notify(...items: NewNotification[]): Promise<void> {
  try {
    await insertNotifications(getDb(), items);
  } catch (error) {
    console.error('notify failed', error);
  }
}

/**
 * A notification is visible while what it points at still is: its post not deleted or
 * hidden (nor in a private group the recipient has left), no block between the recipient and the actor in either direction, and for social
 * kinds, an actor the recipient has not muted.
 */
function visibleTo(userId: string) {
  return and(
    eq(notifications.recipientId, userId),
    or(
      isNull(notifications.postId),
      sql`EXISTS (SELECT 1 FROM ${posts} AS pointed WHERE pointed.id = ${notifications.postId}
        AND pointed.deleted_at IS NULL AND pointed.moderation_state = 'visible'
        AND ${readableInGroups(
          {
            groupId: sql.raw('pointed.group_id'),
            threadRootId: sql.raw('pointed.thread_root_id'),
            authorId: sql.raw('pointed.author_id'),
            membersOnlyUntil: sql.raw('pointed.members_only_until'),
          },
          userId,
        )})`,
    ),
    or(
      isNull(notifications.actorId),
      sql`NOT EXISTS (SELECT 1 FROM ${blocks} WHERE
        (${blocks.blockerId} = ${userId} AND ${blocks.blockedId} = ${notifications.actorId}) OR
        (${blocks.blockerId} = ${notifications.actorId} AND ${blocks.blockedId} = ${userId}))`,
    ),
    or(
      isNull(notifications.actorId),
      notInArray(notifications.kind, [...MUTABLE_KINDS]),
      sql`NOT EXISTS (SELECT 1 FROM ${mutes} WHERE
        ${mutes.muterId} = ${userId} AND ${mutes.mutedId} = ${notifications.actorId})`,
    ),
  );
}

/** How many unread notifications the reader has (for the bell). */
export async function unreadNotificationCount(userId: string): Promise<number> {
  const [row] = await getDb()
    .select({ value: count() })
    .from(notifications)
    .where(and(visibleTo(userId), isNull(notifications.readAt)));
  return row?.value ?? 0;
}

export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  unread: boolean;
  createdAt: Date;
  actor: {
    handle: string;
    displayName: string;
    avatarUrl: string | null;
    gender: 'male' | 'female' | null;
  } | null;
  postId: string | null;
  /** Thread the post belongs to, for links to a reply in context. */
  threadRootId: string | null;
  /** Opening of the post, to say which one («منشورك: …»). */
  postExcerpt: string | null;
  /** like: everyone who likes the post now, the actor included. */
  likeCount: number;
  duelId: string | null;
  /** The group a group_* notification is about. */
  group: { id: string; name: string } | null;
  data: NotificationData | null;
}

const EXCERPT_LENGTH = 60;

function excerpt(
  body: string | null,
  lines: { sadr: string; ajuz?: string | null }[] | null,
): string | null {
  const text = body?.trim() || lines?.[0]?.sadr?.trim() || null;
  if (!text) return null;
  return text.length > EXCERPT_LENGTH ? `${text.slice(0, EXCERPT_LENGTH).trimEnd()}…` : text;
}

/** The reader's notifications, newest first. */
export async function listNotifications(userId: string): Promise<NotificationItem[]> {
  const db = getDb();
  const actor = alias(profiles, 'actor');
  const rows = await db
    .select({
      id: notifications.id,
      kind: notifications.kind,
      readAt: notifications.readAt,
      createdAt: notifications.createdAt,
      actorId: notifications.actorId,
      actorHandle: actor.handle,
      actorName: actor.displayName,
      actorAvatarAt: actor.avatarUpdatedAt,
      actorGender: actor.gender,
      postId: notifications.postId,
      threadRootId: posts.threadRootId,
      postBody: posts.body,
      postLines: posts.poetryLines,
      duelId: notifications.duelId,
      groupId: groups.id,
      groupName: groups.name,
      data: notifications.data,
    })
    .from(notifications)
    .leftJoin(actor, eq(actor.userId, notifications.actorId))
    .leftJoin(posts, eq(posts.id, notifications.postId))
    .leftJoin(groups, eq(groups.id, notifications.groupId))
    .where(visibleTo(userId))
    .orderBy(desc(notifications.createdAt))
    .limit(NOTIFICATIONS_PAGE_SIZE);

  const likedPostIds = rows.filter((r) => r.kind === 'like' && r.postId).map((r) => r.postId!);
  const likeCounts = new Map<string, number>();
  if (likedPostIds.length > 0) {
    const counts = await db
      .select({ postId: postReactions.postId, value: count() })
      .from(postReactions)
      .where(inArray(postReactions.postId, likedPostIds))
      .groupBy(postReactions.postId);
    for (const c of counts) likeCounts.set(c.postId, c.value);
  }

  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    unread: r.readAt === null,
    createdAt: r.createdAt,
    actor:
      r.actorId && r.actorHandle && r.actorName
        ? {
            handle: r.actorHandle,
            displayName: r.actorName,
            avatarUrl: avatarUrlFor(r.actorId, r.actorAvatarAt),
            gender: r.actorGender,
          }
        : null,
    postId: r.postId,
    threadRootId: r.threadRootId,
    postExcerpt: excerpt(r.postBody, r.postLines),
    likeCount: r.postId ? (likeCounts.get(r.postId) ?? 0) : 0,
    duelId: r.duelId,
    group: r.groupId && r.groupName ? { id: r.groupId, name: r.groupName } : null,
    data: r.data,
  }));
}

/** The reader as the notification sentences address them. */
export async function notificationReader(
  userId: string,
  handle: string,
): Promise<NotificationReader> {
  const [row] = await getDb()
    .select({ gender: profiles.gender })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  return { handle, gender: row?.gender ?? null };
}

/** The notifications as sent to the browser (dates as ISO strings). */
export async function listNotificationViews(userId: string): Promise<NotificationView[]> {
  return (await listNotifications(userId)).map((item) => ({
    ...item,
    createdAt: item.createdAt.toISOString(),
    data: item.data ?? null,
  }));
}

/** Mark everything read, and prune read notifications past the retention period. */
export async function markAllNotificationsRead(userId: string): Promise<void> {
  const db = getDb();
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.recipientId, userId), isNull(notifications.readAt)));
  await db
    .delete(notifications)
    .where(
      and(
        eq(notifications.recipientId, userId),
        isNotNull(notifications.readAt),
        lt(notifications.readAt, new Date(Date.now() - READ_RETENTION_MS)),
      ),
    );
}
