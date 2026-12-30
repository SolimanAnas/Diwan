import 'server-only';
import { schema } from '@workspace/db';
import { and, eq, isNotNull, isNull, sql, type SQL } from 'drizzle-orm';
import { getDb } from './db';
import { readableInGroups } from './group-access';
import type { Viewer } from './viewer';
import { PUBLIC_SHARING_TERMS_VERSION } from './voice';

const { audioAssets, duelParticipants, duelTurns, posts } = schema;

/*
 * These helpers are used inside other queries, so every column is written with
 * an explicit alias or table name: Drizzle prints columns without their table
 * when a query has a single table, and inside a subquery an unqualified name
 * would silently refer to the subquery's own table.
 */

/** SQL: the user (a qualified column or a value) allows others to hear their published recordings. */
export function sharesPublicly(user: SQL) {
  return sql<boolean>`EXISTS (
    SELECT 1 FROM consents AS sharing
    WHERE sharing.user_id = ${user}
      AND sharing.kind = 'audio_public_sharing'
      AND sharing.policy_version = ${PUBLIC_SHARING_TERMS_VERSION}
      AND sharing.revoked_at IS NULL
  )`;
}

/** SQL: a duel's recap is public — finished, and every human player agreed. */
export function recapIsPublic(duel: SQL) {
  return sql<boolean>`(
    EXISTS (SELECT 1 FROM duels AS finished WHERE finished.id = ${duel} AND finished.status = 'finished')
    AND NOT EXISTS (
      SELECT 1 FROM duel_participants AS holdout
      WHERE holdout.duel_id = ${duel}
        AND holdout.kind = 'human'
        AND holdout.recap_consent_at IS NULL
    )
  )`;
}

/** Qualified column references for use inside the subqueries above. */
export const columns = {
  postAuthor: sql.raw('"posts"."author_id"'),
  postGroup: sql.raw('"posts"."group_id"'),
  postThreadRoot: sql.raw('"posts"."thread_root_id"'),
  postMembersOnlyUntil: sql.raw('"posts"."members_only_until"'),
  duelId: sql.raw('"duels"."id"'),
  turnDuelId: sql.raw('"duel_turns"."duel_id"'),
};

/**
 * Who may hear a recording. Checked on every request, so withdrawing consent,
 * deleting a post, a moderator hiding it, a block, or a recap being made
 * private takes effect at once.
 *
 * - The owner, always.
 * - Players of the duel it was recited in.
 * - Anyone who can see the published post (or reply) it belongs to, while the
 *   owner allows public sharing; in a private group, only its members.
 *   Moderators can hear reported posts.
 * - Anyone, on a public duel recap, when its owner chose to include their
 *   recordings and allows public sharing.
 */
export async function mayListen(
  asset: { id: string; ownerId: string },
  viewer: Viewer | null,
): Promise<boolean> {
  const viewerId = viewer?.user.id ?? null;
  if (viewerId === asset.ownerId) return true;
  const db = getDb();

  const [post] = await db
    .select({
      moderationState: posts.moderationState,
      shared: sharesPublicly(columns.postAuthor),
      blocked: viewerId
        ? sql<boolean>`EXISTS (SELECT 1 FROM blocks AS b WHERE (b.blocker_id = ${viewerId} AND b.blocked_id = ${columns.postAuthor}) OR (b.blocker_id = ${columns.postAuthor} AND b.blocked_id = ${viewerId}))`
        : sql<boolean>`false`,
      readable: sql<boolean>`${readableInGroups(
        {
          groupId: columns.postGroup,
          threadRootId: columns.postThreadRoot,
          authorId: columns.postAuthor,
          membersOnlyUntil: columns.postMembersOnlyUntil,
        },
        viewerId,
      )}`,
    })
    .from(posts)
    .where(and(eq(posts.audioAssetId, asset.id), isNull(posts.deletedAt)))
    .limit(1);
  if (post) {
    if (viewer && (viewer.user.role === 'moderator' || viewer.user.role === 'admin')) return true;
    return (
      post.moderationState === 'visible' &&
      Boolean(post.shared) &&
      !post.blocked &&
      Boolean(post.readable)
    );
  }

  const turns = await db
    .select({
      duelId: duelTurns.duelId,
      participantUserId: duelParticipants.userId,
      includeAudio: duelParticipants.recapIncludeAudio,
      viewerPlays: viewerId
        ? sql<boolean>`EXISTS (SELECT 1 FROM duel_participants AS player WHERE player.duel_id = ${columns.turnDuelId} AND player.user_id = ${viewerId})`
        : sql<boolean>`false`,
      recapPublic: recapIsPublic(columns.turnDuelId),
      shared: sharesPublicly(sql`${asset.ownerId}`),
    })
    .from(duelTurns)
    .innerJoin(duelParticipants, eq(duelParticipants.id, duelTurns.participantId))
    .where(eq(duelTurns.audioAssetId, asset.id))
    .limit(1);
  const turn = turns[0];
  if (!turn) return false;
  if (turn.viewerPlays) return true;
  return (
    Boolean(turn.recapPublic) &&
    turn.includeAudio &&
    turn.participantUserId === asset.ownerId &&
    Boolean(turn.shared)
  );
}

/** A live (not deleted) recording owned by `ownerId`, not yet attached to anything. */
export async function unattachedRecording(assetId: string, ownerId: string) {
  const [row] = await getDb()
    .select({ id: audioAssets.id, purpose: audioAssets.purpose })
    .from(audioAssets)
    .where(
      and(
        eq(audioAssets.id, assetId),
        eq(audioAssets.ownerId, ownerId),
        isNull(audioAssets.deletedAt),
        isNotNull(audioAssets.deleteAfter),
        sql`${audioAssets.purpose} IN ('post', 'reply')`,
        sql`NOT EXISTS (SELECT 1 FROM posts AS attached WHERE attached.audio_asset_id = "audio_assets"."id")`,
      ),
    )
    .limit(1);
  return row ?? null;
}
