import { schema } from '@workspace/db';
import { sql, type SQL } from 'drizzle-orm';

const { groups, groupMembers, posts } = schema;

/**
 * SQL that is true while a post may be read by `viewerId` as far as groups go: it is not in a
 * private group (directly, or as a reply in a thread whose first post is), or the viewer
 * wrote it, or the viewer is a member. Pass the post's columns as they are named in the
 * calling query.
 */
export function readableInGroups(
  post: { groupId: SQL; threadRootId: SQL; authorId: SQL },
  viewerId: string | null,
): SQL {
  const viewer = viewerId ?? '';
  return sql`NOT EXISTS (
    SELECT 1 FROM ${groups} AS private_group
    WHERE private_group.visibility = 'private'
      AND private_group.id = COALESCE(
        ${post.groupId},
        (SELECT thread_root.group_id FROM ${posts} AS thread_root WHERE thread_root.id = ${post.threadRootId})
      )
      AND ${post.authorId} <> ${viewer}
      AND NOT EXISTS (
        SELECT 1 FROM ${groupMembers} AS private_member
        WHERE private_member.group_id = private_group.id AND private_member.user_id = ${viewer}
      )
  )`;
}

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
    },
    viewerId,
  );
}
