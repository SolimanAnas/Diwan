import { schema } from '@workspace/db';
import { and, eq, isNull, sql, type SQL } from 'drizzle-orm';
import type { getDb } from './db';

const { groupBans, groups, groupMembers, posts } = schema;

type Tx = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];

/**
 * SQL that is true while a post may be read by `viewerId` as far as groups go: it is not in a
 * private group (directly, or as a reply in a thread whose first post is), or the viewer
 * wrote it, or the viewer is a member. A post written before its private group opened stays
 * with the members who had joined by then. Pass the post's columns as they are named in the
 * calling query.
 */
export function readableInGroups(
  post: { groupId: SQL; threadRootId: SQL; authorId: SQL; membersOnlyUntil: SQL },
  viewerId: string | null,
): SQL {
  const viewer = viewerId ?? '';
  const root = (column: SQL) =>
    sql`(SELECT thread_root.${column} FROM ${posts} AS thread_root WHERE thread_root.id = ${post.threadRootId})`;
  const membersOnlyUntil = sql`COALESCE(${post.membersOnlyUntil}, ${root(sql.raw('members_only_until'))})`;
  return sql`NOT EXISTS (
    SELECT 1 FROM ${groups} AS private_group
    WHERE private_group.id = COALESCE(${post.groupId}, ${root(sql.raw('group_id'))})
      AND (private_group.visibility = 'private' OR ${membersOnlyUntil} IS NOT NULL)
      AND ${post.authorId} <> ${viewer}
      AND NOT EXISTS (
        SELECT 1 FROM ${groupMembers} AS private_member
        WHERE private_member.group_id = private_group.id AND private_member.user_id = ${viewer}
          AND private_member.joined_at < COALESCE(${membersOnlyUntil}, 'infinity')
      )
  )`;
}

/**
 * SQL that is true for a first post that must stay inside its group: the group is private, or
 * was when the post was written. For queries on the `posts` table alone.
 */
export const keptInGroup: SQL<boolean> = sql<boolean>`("posts"."members_only_until" IS NOT NULL OR EXISTS (
  SELECT 1 FROM ${groups} AS kept_group
  WHERE kept_group.id = "posts"."group_id" AND kept_group.visibility = 'private'))`;

/**
 * The same check for the `posts` table under its own name. The columns are written out with
 * their table, because Drizzle prints them bare in a single-table query and a bare name
 * inside the subqueries above would refer to the subquery's own table.
 */
export function postReadableInGroups(viewerId: string | null): SQL {
  return readableInGroups(
    {
      groupId: sql.raw('"posts"."group_id"'),
      threadRootId: sql.raw('"posts"."thread_root_id"'),
      authorId: sql.raw('"posts"."author_id"'),
      membersOnlyUntil: sql.raw('"posts"."members_only_until"'),
    },
    viewerId,
  );
}

/**
 * Hold a thread's first post and the post being answered until the reply is saved, and say
 * whether the answered post still exists. Deleting a private group deletes its threads: a
 * reply saved just after that would belong to no group, so everyone could read it. The first
 * post is locked before the answered one, in the order deleteGroup takes them.
 */
export async function lockReplyTarget(
  tx: Tx,
  parentId: string,
  threadRootId: string,
): Promise<boolean> {
  await tx.select({ id: posts.id }).from(posts).where(eq(posts.id, threadRootId)).for('share');
  const [parent] = await tx
    .select({ id: posts.id })
    .from(posts)
    .where(and(eq(posts.id, parentId), isNull(posts.deletedAt)))
    .for('share');
  return Boolean(parent);
}

/** The reader is banned from the group whose thread starts with this post. */
export async function bannedFromThread(
  db: ReturnType<typeof getDb>,
  userId: string,
  threadRootId: string,
): Promise<boolean> {
  const [ban] = await db
    .select({ userId: groupBans.userId })
    .from(posts)
    .innerJoin(groupBans, eq(groupBans.groupId, posts.groupId))
    .where(and(eq(posts.id, threadRootId), eq(groupBans.userId, userId)))
    .limit(1);
  return Boolean(ban);
}
