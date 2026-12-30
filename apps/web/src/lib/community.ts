import 'server-only';
import { schema } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { avatarUrlFor } from './avatar';
import { getDb } from './db';
import { isFrameKey, type FrameKey } from './frames';
import { readableInGroups } from './group-access';
import { groupImageUrl } from './group-rules';

const {
  posts,
  profiles,
  follows,
  blocks,
  mutes,
  groups,
  groupMembers,
  postReactions,
  reposts,
  verses,
  poems,
  poets,
} = schema;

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
  /** The group's uploaded icon, or null for its lettered mark. */
  iconUrl: string | null;
  memberCount: number;
  recentPosts: number;
}

/** Groups with the most new posts lately, then the most members. */
export async function getActiveGroups(limit = 5): Promise<ActiveGroup[]> {
  const rows = await getDb().execute<{
    id: string;
    name: string;
    icon_updated_at: Date | string | null;
    member_count: number | string;
    recent_posts: number | string;
  }>(sql`
    SELECT g.id, g.name, g.icon_updated_at,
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
    iconUrl: groupImageUrl(row.id, 'icon', row.icon_updated_at),
    memberCount: Number(row.member_count),
    recentPosts: Number(row.recent_posts),
  }));
}

/** How far back «trending» looks. */
const TRENDING_WINDOW_DAYS = 7;

/** Posts the viewer may see: public, visible, and nobody blocked or muted either way. */
function openToViewer(viewer: string) {
  return sql`p.deleted_at IS NULL AND p.moderation_state = 'visible' AND p.visibility = 'public'
    AND NOT EXISTS (SELECT 1 FROM ${blocks} AS b WHERE (b.blocker_id = ${viewer} AND b.blocked_id = p.author_id) OR (b.blocker_id = p.author_id AND b.blocked_id = ${viewer}))
    AND NOT EXISTS (SELECT 1 FROM ${mutes} AS m WHERE m.muter_id = ${viewer} AND m.muted_id = p.author_id)
    AND ${readableInGroups({ groupId: sql`p.group_id`, threadRootId: sql`p.thread_root_id`, authorId: sql`p.author_id`, membersOnlyUntil: sql`p.members_only_until` }, viewer || null)}`;
}

export interface TrendingVerse {
  postId: string;
  /** The first half-line, as posted. */
  sadr: string;
  /** The library poet, only when the post's attribution is verified; never the poster's guess. */
  poet: string | null;
  authorHandle: string;
  /** Likes, reposts (counted twice) and replies in the window. */
  score: number;
}

/**
 * Verses the مجلس is passing around this week: top-level poetry posts ranked by the
 * likes, reposts and replies they gathered in the last seven days.
 */
export async function getTrendingVerses(
  viewerId: string | null,
  limit = 5,
): Promise<TrendingVerse[]> {
  const viewer = viewerId ?? '';
  const rows = await getDb().execute<{
    id: string;
    sadr: string | null;
    poet: string | null;
    handle: string;
    score: number | string;
  }>(sql`
    WITH activity AS (
      SELECT post_id, count(*) AS n FROM ${postReactions}
        WHERE created_at > now() - make_interval(days => ${TRENDING_WINDOW_DAYS}) GROUP BY post_id
      UNION ALL
      SELECT post_id, 2 * count(*) FROM ${reposts}
        WHERE created_at > now() - make_interval(days => ${TRENDING_WINDOW_DAYS}) GROUP BY post_id
      UNION ALL
      SELECT thread_root_id, count(*) FROM ${posts}
        WHERE thread_root_id IS NOT NULL AND deleted_at IS NULL AND moderation_state = 'visible'
          AND created_at > now() - make_interval(days => ${TRENDING_WINDOW_DAYS})
        GROUP BY thread_root_id
    ), scored AS (
      SELECT post_id, sum(n) AS score FROM activity GROUP BY post_id
    )
    SELECT p.id,
      coalesce(p.poetry_lines->0->>'sadr', v.sadr) AS sadr,
      CASE WHEN p.attribution = 'verified' THEN poet.name_ar END AS poet,
      author.handle,
      scored.score
    FROM scored
    JOIN ${posts} AS p ON p.id = scored.post_id
    JOIN ${profiles} AS author ON author.user_id = p.author_id
    LEFT JOIN ${verses} AS v ON v.id = p.verse_id
    LEFT JOIN ${poems} AS poem ON poem.id = coalesce(p.poem_id, v.poem_id)
    LEFT JOIN ${poets} AS poet ON poet.id = poem.poet_id
    WHERE p.reply_to_id IS NULL AND p.kind IN ('verse', 'poem', 'original', 'recitation')
      AND coalesce(p.poetry_lines->0->>'sadr', v.sadr) IS NOT NULL
      AND ${openToViewer(viewer)}
    ORDER BY scored.score DESC, p.created_at DESC
    LIMIT ${limit}
  `);
  return rows.map((row) => ({
    postId: row.id,
    sadr: row.sadr ?? '',
    poet: row.poet,
    authorHandle: row.handle,
    score: Number(row.score),
  }));
}

export interface TrendingPoet {
  slug: string;
  name: string;
  posts: number;
}

/** The library poets most quoted in the مجلس this week. */
export async function getTrendingPoets(
  viewerId: string | null,
  limit = 5,
): Promise<TrendingPoet[]> {
  const viewer = viewerId ?? '';
  const rows = await getDb().execute<{ slug: string; name_ar: string; n: number | string }>(sql`
    SELECT poet.slug, poet.name_ar, count(DISTINCT p.id) AS n
    FROM ${posts} AS p
    LEFT JOIN ${verses} AS v ON v.id = p.verse_id
    JOIN ${poems} AS poem ON poem.id = coalesce(p.poem_id, v.poem_id)
    JOIN ${poets} AS poet ON poet.id = poem.poet_id
    WHERE p.created_at > now() - make_interval(days => ${TRENDING_WINDOW_DAYS})
      AND ${openToViewer(viewer)}
    GROUP BY poet.id, poet.slug, poet.name_ar
    ORDER BY n DESC, poet.name_ar
    LIMIT ${limit}
  `);
  return rows.map((row) => ({ slug: row.slug, name: row.name_ar, posts: Number(row.n) }));
}
