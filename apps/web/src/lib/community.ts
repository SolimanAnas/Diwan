import 'server-only';
import { schema } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { avatarUrlFor } from './avatar';
import { getDb } from './db';
import { isFrameKey, type FrameKey } from './frames';

const { posts, profiles, follows, blocks, mutes, groups, groupMembers } = schema;

/** How far back «active» looks for the sidebar suggestions. */
const ACTIVE_WINDOW_DAYS = 30;

export interface SuggestedReader {
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  frameKey: FrameKey | null;
  feminine: boolean;
  followers: number;
  recentPosts: number;
}

/**
 * Readers worth following: those who published most in the last month, then
 * the most followed. Leaves out the viewer, those they already follow, and
 * anyone blocked or muted either way.
 */
export async function getSuggestedReaders(
  viewerId: string | null,
  limit = 5,
): Promise<SuggestedReader[]> {
  const viewer = viewerId ?? '';
  const rows = await getDb().execute<{
    user_id: string;
    handle: string;
    display_name: string;
    avatar_updated_at: Date | string | null;
    frame_key: string | null;
    gender: string | null;
    followers: number | string;
    recent_posts: number | string;
  }>(sql`
    SELECT p.user_id, p.handle, p.display_name, p.avatar_updated_at, p.frame_key, p.gender,
      (SELECT count(*) FROM ${follows} AS f WHERE f.followee_id = p.user_id) AS followers,
      recent.n AS recent_posts
    FROM ${profiles} AS p
    JOIN (
      SELECT author_id, count(*) AS n FROM ${posts}
      WHERE reply_to_id IS NULL AND deleted_at IS NULL AND moderation_state = 'visible'
        AND created_at > now() - make_interval(days => ${ACTIVE_WINDOW_DAYS})
      GROUP BY author_id
    ) AS recent ON recent.author_id = p.user_id
    WHERE p.user_id <> ${viewer}
      AND NOT EXISTS (SELECT 1 FROM ${follows} AS f WHERE f.follower_id = ${viewer} AND f.followee_id = p.user_id)
      AND NOT EXISTS (SELECT 1 FROM ${blocks} AS b WHERE (b.blocker_id = ${viewer} AND b.blocked_id = p.user_id) OR (b.blocker_id = p.user_id AND b.blocked_id = ${viewer}))
      AND NOT EXISTS (SELECT 1 FROM ${mutes} AS m WHERE m.muter_id = ${viewer} AND m.muted_id = p.user_id)
    ORDER BY recent.n DESC, followers DESC, p.handle
    LIMIT ${limit}
  `);
  return rows.map((row) => {
    const avatarAt = row.avatar_updated_at ? new Date(row.avatar_updated_at) : null;
    return {
      userId: row.user_id,
      handle: row.handle,
      displayName: row.display_name,
      avatarUrl: avatarUrlFor(row.user_id, avatarAt),
      frameKey: isFrameKey(row.frame_key) ? row.frame_key : null,
      feminine: row.gender === 'female',
      followers: Number(row.followers),
      recentPosts: Number(row.recent_posts),
    };
  });
}

export interface ActiveGroup {
  id: string;
  name: string;
  memberCount: number;
  recentPosts: number;
}

/** Groups with the most new posts lately, then the most members. */
export async function getActiveGroups(limit = 5): Promise<ActiveGroup[]> {
  const rows = await getDb().execute<{
    id: string;
    name: string;
    member_count: number | string;
    recent_posts: number | string;
  }>(sql`
    SELECT g.id, g.name,
      (SELECT count(*) FROM ${groupMembers} AS gm WHERE gm.group_id = g.id) AS member_count,
      (SELECT count(*) FROM ${posts} AS p
        WHERE p.group_id = g.id AND p.reply_to_id IS NULL AND p.deleted_at IS NULL
          AND p.moderation_state = 'visible'
          AND p.created_at > now() - make_interval(days => ${ACTIVE_WINDOW_DAYS})) AS recent_posts
    FROM ${groups} AS g
    ORDER BY recent_posts DESC, member_count DESC, g.created_at DESC
    LIMIT ${limit}
  `);
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    memberCount: Number(row.member_count),
    recentPosts: Number(row.recent_posts),
  }));
}
