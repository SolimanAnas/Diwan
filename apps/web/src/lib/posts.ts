import 'server-only';
import { schema } from '@workspace/db';
import { normalizeForSearch } from '@workspace/arabic';
import type { PoetryLine } from '@workspace/db/rules';
import { avatarUrlFor } from './avatar';
import { isFrameKey, type FrameKey } from './frames';
import { and, asc, count, desc, eq, inArray, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { columns, sharesPublicly } from './audio-access';
import { postReadableInGroups } from './group-access';
import { GROUP_PINS_MAX } from './group-rules';
import { attachGroups } from './groups';
import { attachPolls } from './polls';
import type { PollView } from './poll-rules';
import { getDb } from './db';
import { ATTRIBUTION_EVENTS, REDACTED_EVENT } from './moderation-attribution';
import { summarizeLibraryMatches } from './post-library-matches';
import { encodeCursor, type FeedCursor } from './feed-cursor';

const {
  posts,
  profiles,
  verses,
  poems,
  poets,
  postReactions,
  savedItems,
  follows,
  blocks,
  mutes,
  groupMutes,
  reposts,
  groupPins,
} = schema;

const parent = alias(posts, 'parent_post');
const parentAuthor = alias(profiles, 'parent_author');

export const FEED_PAGE_SIZE = 20;

export interface PostImageView {
  id: string;
  url: string;
  width: number;
  height: number;
  /** What the picture shows, written by the author for readers who cannot see it. */
  alt: string | null;
}

/** The reader whose repost put a post in this list. */
export interface RepostedBy {
  handle: string;
  displayName: string;
  feminine: boolean;
  /** The viewer reposted it themselves. */
  isViewer: boolean;
}

export interface PostView {
  id: string;
  kind: 'verse' | 'poem' | 'original' | 'thought' | 'recitation';
  body: string | null;
  poetryLines: PoetryLine[] | null;
  attribution: 'verified' | 'likely' | 'unverified' | 'original';
  claimedPoet: string | null;
  /** Public editorial note, separate from the post and private audit notes. */
  attributionCorrection?: string | null;
  editorialVerseId?: string | null;
  createdAt: string;
  /** Set when the author changed the post after publishing. */
  editedAt: string | null;
  /** Diwan's team took part of it out (a picture or the caption). */
  editedByTeam: boolean;
  /** Pictures the author attached (up to four), in display order. */
  images: PostImageView[];
  threadRootId: string | null;
  author: {
    userId: string;
    handle: string;
    displayName: string;
    avatarUrl: string | null;
    /** The frame (وسام) the author wears around their picture. */
    frameKey: FrameKey | null;
  };
  /** The library poem a recording is of (a poem recitation has no single verse). */
  poem: {
    slug: string;
    title: string | null;
    poetSlug: string | null;
    poetName: string | null;
  } | null;
  verse: {
    id: string;
    sadr: string;
    ajuz: string | null;
    poetSlug: string | null;
    poetName: string | null;
    poemSlug: string;
    poemTitle: string | null;
  } | null;
  /** Read-only Library source; never updates the post’s stored attribution. */
  libraryMatch?: {
    poemSlug: string;
    position: number;
    poetSlug: string | null;
    poetName: string | null;
    poemTitle: string | null;
    disputed: boolean;
  };
  replyTo: { postId: string; handle: string | null } | null;
  /**
   * The author's recitation, for recitation posts. `url` is set only when this
   * viewer may hear it (the same rule as /api/audio): the author always, others
   * while the author allows public sharing.
   */
  audio: {
    url: string | null;
    state: 'playable' | 'deleted' | 'private';
    /** Only the author can hear it: public sharing is withdrawn. */
    onlyAuthor: boolean;
  } | null;
  likeCount: number;
  /** A poll the author attached; its counts are withheld until the viewer may see them. */
  poll: PollView | null;
  /** The group it was published into, if any. */
  group: { id: string; name: string; private: boolean } | null;
  replyCount: number;
  repostCount: number;
  /**
   * A quote post's embedded post. `post` is null when the viewer can no longer see
   * it (deleted, hidden, or a block between them and its author). One level only.
   */
  quote: { postId: string; post: PostView | null } | null;
  /** Set in a list of reposts when a repost, not the post itself, placed it there. */
  repostedBy: RepostedBy | null;
  viewer: { liked: boolean; saved: boolean; reposted: boolean; isAuthor: boolean };
}

/** Not deleted, not hidden by moderation, and no block between author and viewer. */
function visibleTo(viewerId: string | null): SQL {
  const base = and(
    isNull(posts.deletedAt),
    eq(posts.moderationState, 'visible'),
    postReadableInGroups(viewerId),
  )!;
  if (!viewerId) return base;
  return and(
    base,
    sql`NOT EXISTS (SELECT 1 FROM ${blocks} WHERE (${blocks.blockerId} = ${viewerId} AND ${blocks.blockedId} = ${posts.authorId}) OR (${blocks.blockerId} = ${posts.authorId} AND ${blocks.blockedId} = ${viewerId}))`,
  )!;
}

/** Leaves out authors the viewer muted. Feeds only: a muted reader's profile and threads stay readable. */
function notMutedBy(viewerId: string | null): SQL | undefined {
  if (!viewerId) return undefined;
  return sql`NOT EXISTS (SELECT 1 FROM ${mutes} WHERE ${mutes.muterId} = ${viewerId} AND ${mutes.mutedId} = ${posts.authorId})`;
}

/**
 * Leaves out posts in groups the viewer muted. مجلس tabs only: the group's own page still
 * shows them. The column is qualified because it is read inside a subquery.
 */
function notInMutedGroup(viewerId: string | null): SQL | undefined {
  if (!viewerId) return undefined;
  return sql`NOT EXISTS (SELECT 1 FROM ${groupMutes} AS muted_group
    WHERE muted_group.user_id = ${viewerId} AND muted_group.group_id = ${sql.raw('"posts"."group_id"')})`;
}

/**
 * When a post was last active among `actors` (a subquery of user ids): written by
 * one of them, or later reposted by one. Null when neither.
 */
function activityAmong(actors: SQL): SQL<string> {
  return sql<string>`GREATEST(
    CASE WHEN ${posts.authorId} IN (${actors}) THEN ${posts.createdAt} END,
    (SELECT max(r.created_at) FROM ${reposts} AS r
      WHERE r.post_id = ${posts.id} AND r.user_id IN (${actors}))
  )`;
}

/** The newest repost of the row's post by one of `actors`, as a JSON object, or null. */
function latestRepost(actors: SQL) {
  return sql<{
    user_id: string;
    handle: string;
    display_name: string;
    gender: string | null;
  } | null>`(
    SELECT json_build_object('user_id', p.user_id, 'handle', p.handle,
      'display_name', p.display_name, 'gender', p.gender)
    FROM ${reposts} AS r JOIN ${profiles} AS p ON p.user_id = r.user_id
    WHERE r.post_id = ${posts.id} AND r.user_id IN (${actors})
    ORDER BY r.created_at DESC LIMIT 1
  )`;
}

/** The time a list orders its posts by: when written, or for a list with reposts, last active. */
function orderTime(actors: SQL | null): SQL {
  return actors ? activityAmong(actors) : sql`${posts.createdAt}`;
}

function postSelect(viewerId: string | null, actors: SQL | null = null) {
  const viewer = viewerId ?? '';
  return getDb()
    .select({
      id: posts.id,
      kind: posts.kind,
      body: posts.body,
      poetryLines: posts.poetryLines,
      attribution: posts.attribution,
      claimedPoet: posts.claimedPoet,
      attributionCorrection: sql<string | null>`(
        SELECT CASE WHEN ae.action = ${ATTRIBUTION_EVENTS.correct}
          THEN ae.metadata ->> 'publicCorrection' END FROM audit_events AS ae
        WHERE ae.target_type = 'post' AND ae.target_id = "posts"."id"::text
          AND ae.action IN (${ATTRIBUTION_EVENTS.correct}, ${ATTRIBUTION_EVENTS.withdraw})
        ORDER BY ae.id DESC LIMIT 1
      )`,
      editorialVerseId: sql<string | null>`(
        SELECT CASE WHEN ae.action = ${ATTRIBUTION_EVENTS.correct}
          THEN ae.metadata ->> 'sourceVerseId' END FROM audit_events AS ae
        WHERE ae.target_type = 'post' AND ae.target_id = "posts"."id"::text
          AND ae.action IN (${ATTRIBUTION_EVENTS.correct}, ${ATTRIBUTION_EVENTS.withdraw})
        ORDER BY ae.id DESC LIMIT 1
      )`,
      createdAt: posts.createdAt,
      cursorTime: sql<string>`to_char(${orderTime(actors)} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
      editedAt: posts.editedAt,
      editedByTeam: sql<boolean>`EXISTS (SELECT 1 FROM audit_events AS ae
        WHERE ae.target_type = 'post' AND ae.target_id = "posts"."id"::text
          AND ae.action = ${REDACTED_EVENT})`,
      // One lookup for all of a post's pictures (never their bytes).
      images: sql<{ id: string; w: number; h: number; alt: string | null }[] | null>`(
        SELECT json_agg(json_build_object('id', pi.id, 'w', pi.width, 'h', pi.height,
          'alt', pi.alt_text) ORDER BY pi.position, pi.created_at)
        FROM post_images AS pi WHERE pi.post_id = "posts"."id"
      )`,
      threadRootId: posts.threadRootId,
      authorId: posts.authorId,
      authorHandle: profiles.handle,
      authorName: profiles.displayName,
      authorAvatarAt: profiles.avatarUpdatedAt,
      authorFrame: profiles.frameKey,
      poemRefId: posts.poemId,
      verseId: verses.id,
      versePosition: verses.position,
      matcherVersion: posts.matcherVersion,
      sourceIsPublished: poems.isPublished,
      sourceVerification: poems.verificationStatus,
      sourceRights: poems.rightsStatus,
      verseSadr: verses.sadr,
      verseAjuz: verses.ajuz,
      poetSlug: poets.slug,
      poetName: poets.nameAr,
      poemSlug: poems.slug,
      poemTitle: poems.titleAr,
      replyToId: posts.replyToId,
      replyToHandle: parentAuthor.handle,
      audioAssetId: posts.audioAssetId,
      audioDeleted: sql<boolean>`EXISTS (SELECT 1 FROM audio_assets AS clip WHERE clip.id = "posts"."audio_asset_id" AND clip.deleted_at IS NOT NULL)`,
      audioShared: sharesPublicly(columns.postAuthor),
      likeCount:
        sql<number>`(SELECT count(*) FROM ${postReactions} WHERE ${postReactions.postId} = ${posts.id})`.mapWith(
          Number,
        ),
      replyCount:
        sql<number>`(SELECT count(*) FROM ${posts} AS r WHERE r.thread_root_id = ${posts.id} AND r.deleted_at IS NULL AND r.moderation_state = 'visible')`.mapWith(
          Number,
        ),
      liked: sql<boolean>`EXISTS (SELECT 1 FROM ${postReactions} WHERE ${postReactions.postId} = ${posts.id} AND ${postReactions.userId} = ${viewer})`,
      saved: sql<boolean>`EXISTS (SELECT 1 FROM ${savedItems} WHERE ${savedItems.postId} = ${posts.id} AND ${savedItems.userId} = ${viewer})`,
      repostCount:
        sql<number>`(SELECT count(*) FROM ${reposts} WHERE ${reposts.postId} = ${posts.id})`.mapWith(
          Number,
        ),
      reposted: sql<boolean>`EXISTS (SELECT 1 FROM ${reposts} WHERE ${reposts.postId} = ${posts.id} AND ${reposts.userId} = ${viewer})`,
      quotedPostId: posts.quotedPostId,
      repost: actors ? latestRepost(actors) : sql<null>`NULL`,
    })
    .from(posts)
    .innerJoin(profiles, eq(profiles.userId, posts.authorId))
    .leftJoin(verses, eq(verses.id, posts.verseId))
    .leftJoin(poems, sql`${poems.id} = COALESCE(${posts.poemId}, ${verses.poemId})`)
    .leftJoin(poets, eq(poets.id, poems.poetId))
    .leftJoin(parent, eq(parent.id, posts.replyToId))
    .leftJoin(parentAuthor, eq(parentAuthor.userId, parent.authorId))
    .$dynamic();
}

type PostRow = Awaited<ReturnType<ReturnType<typeof postSelect>['execute']>>[number];

function audioView(row: PostRow, viewerId: string | null): PostView['audio'] {
  if (!row.audioAssetId) return null;
  if (row.audioDeleted) return { url: null, state: 'deleted', onlyAuthor: false };
  const isAuthor = viewerId === row.authorId;
  if (row.audioShared || isAuthor) {
    return {
      url: `/api/audio/${row.audioAssetId}`,
      state: 'playable',
      onlyAuthor: !row.audioShared,
    };
  }
  return { url: null, state: 'private', onlyAuthor: false };
}

function toView(row: PostRow, viewerId: string | null): PostView {
  return {
    id: row.id,
    kind: row.kind,
    body: row.body,
    poetryLines: row.poetryLines ?? null,
    attribution: row.attribution,
    claimedPoet: row.claimedPoet,
    attributionCorrection: row.attributionCorrection,
    editorialVerseId: row.editorialVerseId,
    createdAt: row.createdAt.toISOString(),
    editedAt: row.editedAt ? row.editedAt.toISOString() : null,
    editedByTeam: Boolean(row.editedByTeam),
    images: (row.images ?? []).map((image) => ({
      id: image.id,
      url: `/api/post-images/${image.id}`,
      width: Number(image.w),
      height: Number(image.h),
      alt: image.alt ?? null,
    })),
    threadRootId: row.threadRootId,
    author: {
      userId: row.authorId,
      handle: row.authorHandle,
      displayName: row.authorName,
      avatarUrl: avatarUrlFor(row.authorId, row.authorAvatarAt),
      frameKey: isFrameKey(row.authorFrame) ? row.authorFrame : null,
    },
    poem:
      row.poemRefId && row.poemSlug
        ? {
            slug: row.poemSlug,
            title: row.poemTitle,
            poetSlug: row.poetSlug,
            poetName: row.poetName,
          }
        : null,
    verse:
      row.verseId && row.verseSadr && row.poemSlug
        ? {
            id: row.verseId,
            sadr: row.verseSadr,
            ajuz: row.verseAjuz,
            poetSlug: row.poetSlug,
            poetName: row.poetName,
            poemSlug: row.poemSlug,
            poemTitle: row.poemTitle,
          }
        : null,
    libraryMatch:
      row.matcherVersion === 'library-link' &&
      row.verseId &&
      row.versePosition !== null &&
      row.poemSlug &&
      row.sourceIsPublished &&
      row.sourceVerification !== 'rejected' &&
      row.sourceRights !== 'takedown'
        ? {
            poemSlug: row.poemSlug,
            position: row.versePosition,
            poetSlug: row.poetSlug,
            poetName: row.poetName,
            poemTitle: row.poemTitle,
            disputed: false,
          }
        : undefined,
    replyTo: row.replyToId ? { postId: row.replyToId, handle: row.replyToHandle } : null,
    audio: audioView(row, viewerId),
    likeCount: row.likeCount,
    poll: null,
    group: null,
    replyCount: row.replyCount,
    repostCount: row.repostCount,
    quote: row.quotedPostId ? { postId: row.quotedPostId, post: null } : null,
    repostedBy: row.repost
      ? {
          handle: row.repost.handle,
          displayName: row.repost.display_name,
          feminine: row.repost.gender === 'female',
          isViewer: row.repost.user_id === viewerId,
        }
      : null,
    viewer: {
      liked: Boolean(row.liked),
      saved: Boolean(row.saved),
      reposted: Boolean(row.reposted),
      isAuthor: viewerId === row.authorId,
    },
  };
}

/** Fill in quote posts' embedded posts, as this viewer may see them. */
async function attachQuotes(views: PostView[], viewerId: string | null): Promise<PostView[]> {
  const ids = [...new Set(views.flatMap((view) => (view.quote ? [view.quote.postId] : [])))];
  if (ids.length === 0) return views;
  const rows = await postSelect(viewerId).where(and(inArray(posts.id, ids), visibleTo(viewerId)));
  const quoted = new Map(
    (await attachLibraryMatches(rows.map((row) => toView(row, viewerId)))).map((view) => {
      // One level: a quote inside a quote shows as a link, not a further embed.
      view.quote = null;
      return [view.id, view];
    }),
  );
  for (const view of views) {
    if (view.quote) view.quote.post = quoted.get(view.quote.postId) ?? null;
  }
  return views;
}

/** The extras every list of posts gets: library matches, polls, groups and quotes. */
async function decorate(views: PostView[], viewerId: string | null): Promise<PostView[]> {
  return attachQuotes(
    await attachGroups(await attachPolls(await attachLibraryMatches(views), viewerId)),
    viewerId,
  );
}

async function attachLibraryMatches(views: PostView[]): Promise<PostView[]> {
  const editorialIds = [...new Set(views.flatMap((post) => post.editorialVerseId ?? []))];
  if (editorialIds.length) {
    try {
      const sources = await getDb()
        .select({
          id: verses.id,
          position: verses.position,
          poemSlug: poems.slug,
          poemTitle: poems.titleAr,
          poetSlug: poets.slug,
          poetName: poets.nameAr,
        })
        .from(verses)
        .innerJoin(poems, eq(poems.id, verses.poemId))
        .leftJoin(poets, eq(poets.id, poems.poetId))
        .where(
          and(
            inArray(verses.id, editorialIds),
            eq(poems.isPublished, true),
            ne(poems.verificationStatus, 'rejected'),
            ne(poems.rightsStatus, 'takedown'),
          ),
        );
      const byId = new Map(sources.map((source) => [source.id, source]));
      for (const post of views) {
        const source = post.editorialVerseId ? byId.get(post.editorialVerseId) : undefined;
        if (source) {
          const { position, poemSlug, poemTitle, poetSlug, poetName } = source;
          post.libraryMatch = {
            position,
            poemSlug,
            poemTitle,
            poetSlug,
            poetName,
            disputed: false,
          };
        }
      }
    } catch {
      // If the source is unavailable, leave the post readable.
    }
  }
  const pending = new Map<string, PostView[]>();
  for (const post of views) {
    if (
      post.libraryMatch ||
      (post.attribution !== 'unverified' && post.attribution !== 'likely') ||
      (post.kind !== 'verse' && post.kind !== 'recitation') ||
      post.poetryLines?.length !== 1
    )
      continue;
    const line = post.poetryLines[0]!;
    const textNorm = normalizeForSearch([line.sadr, line.ajuz].filter(Boolean).join(' '));
    if (textNorm.length < 4) continue;
    const postsForText = pending.get(textNorm) ?? [];
    postsForText.push(post);
    pending.set(textNorm, postsForText);
  }
  if (!pending.size) return views;

  try {
    const found = await getDb()
      .selectDistinctOn([verses.textNorm, poets.id], {
        textNorm: verses.textNorm,
        poemSlug: poems.slug,
        position: verses.position,
        poetId: poets.id,
        poetSlug: poets.slug,
        poetName: poets.nameAr,
        poemTitle: poems.titleAr,
      })
      .from(verses)
      .innerJoin(poems, eq(poems.id, verses.poemId))
      .leftJoin(poets, eq(poets.id, poems.poetId))
      .where(
        and(
          eq(poems.isPublished, true),
          ne(poems.verificationStatus, 'rejected'),
          ne(poems.rightsStatus, 'takedown'),
          inArray(verses.textNorm, [...pending.keys()]),
        ),
      )
      .orderBy(
        asc(verses.textNorm),
        asc(poets.id),
        desc(sql`(${poems.verificationStatus} = 'verified')`),
        asc(poems.slug),
        asc(verses.position),
      );
    const matches = summarizeLibraryMatches(found);
    for (const [text, matchingPosts] of pending) {
      const match = matches.get(text);
      if (match) for (const post of matchingPosts) post.libraryMatch = match;
    }
  } catch {
    // A secondary attribution lookup should not prevent a feed from loading.
  }
  return views;
}

export interface PostPage {
  posts: PostView[];
  /** Where the next (older) page starts, or null at the end. */
  nextCursor: string | null;
  /** The first post's cursor, to ask later whether newer posts arrived. */
  newestCursor?: string | null;
}

/** Posts that come after the cursor in newest-first order (older). */
function afterCursor(cursor: FeedCursor | null, time: SQL): SQL | undefined {
  if (!cursor) return undefined;
  return sql`(${time}, ${posts.id}) < (${cursor.createdAt}::timestamptz, ${cursor.id}::uuid)`;
}

/** Posts that come before the cursor (newer). */
function beforeCursor(cursor: FeedCursor, time: SQL): SQL {
  return sql`(${time}, ${posts.id}) > (${cursor.createdAt}::timestamptz, ${cursor.id}::uuid)`;
}

/** A post's cursor, read from the database at full (microsecond) precision. */
function cursorOf(row: { id: string; cursorTime: string }): string {
  return encodeCursor({ createdAt: row.cursorTime, id: row.id });
}

/**
 * One page of posts, newest first. With `actors`, the list also holds what they
 * reposted, each post once at its latest activity (a post reposted today sits with
 * today's posts), and the cursor follows that activity.
 */
async function page(
  viewerId: string | null,
  conditions: (SQL | undefined)[],
  cursor: FeedCursor | null,
  actors: SQL | null = null,
): Promise<PostPage> {
  const time = orderTime(actors);
  const rows = await postSelect(viewerId, actors)
    .where(and(visibleTo(viewerId), afterCursor(cursor, time), ...conditions))
    .orderBy(desc(time), desc(posts.id))
    .limit(FEED_PAGE_SIZE + 1);
  const shown = rows.slice(0, FEED_PAGE_SIZE);
  const last = shown.at(-1);
  return {
    posts: await decorate(
      shown.map((row) => toView(row, viewerId)),
      viewerId,
    ),
    nextCursor: rows.length > FEED_PAGE_SIZE && last ? cursorOf(last) : null,
    newestCursor: shown[0] ? cursorOf(shown[0]) : null,
  };
}

export type FeedTab = 'discover' | 'following' | 'recordings' | 'mine';
export type ProfileTab = 'all' | 'original' | 'recitations';

/** A list of top-level posts that pages newest first: the مجلس tabs, a group, a profile. */
export type FeedSource =
  | { type: 'feed'; tab: FeedTab }
  | { type: 'group'; groupId: string }
  | { type: 'profile'; authorId: string; tab: ProfileTab };

/**
 * The readers whose reposts a source shows, or null for a source without reposts.
 * `forCount` leaves the viewer out, for counting what others added.
 */
function sourceActors(source: FeedSource, viewerId: string | null, forCount = false): SQL | null {
  if (source.type === 'profile' && source.tab === 'all') {
    return sql`SELECT ${source.authorId}::text`;
  }
  if (source.type === 'feed' && source.tab === 'following' && viewerId) {
    const followees = sql`SELECT ${follows.followeeId} FROM ${follows}
      WHERE ${follows.followerId} = ${viewerId}
        AND ${follows.followeeId} NOT IN (SELECT ${mutes.mutedId} FROM ${mutes} WHERE ${mutes.muterId} = ${viewerId})`;
    return forCount ? followees : sql`${followees} UNION ALL SELECT ${viewerId}::text`;
  }
  return null;
}

/** Written by one of `actors`, or reposted by one. */
function byOrRepostedBy(actors: SQL): SQL {
  return sql`(${posts.authorId} IN (${actors}) OR EXISTS (SELECT 1 FROM ${reposts} AS r
    WHERE r.post_id = ${posts.id} AND r.user_id IN (${actors})))`;
}

function sourceConditions(source: FeedSource, viewerId: string | null): (SQL | undefined)[] {
  const topLevel = isNull(posts.replyToId);
  const actors = sourceActors(source, viewerId);
  if (actors) {
    // A list with reposts: what its readers wrote or reposted. Muted authors stay out
    // of the following feed even when someone reposts them.
    return [
      topLevel,
      byOrRepostedBy(actors),
      source.type === 'feed' ? notMutedBy(viewerId) : undefined,
      source.type === 'feed' ? notInMutedGroup(viewerId) : undefined,
    ];
  }
  switch (source.type) {
    case 'group':
      return [topLevel, eq(posts.groupId, source.groupId), notMutedBy(viewerId)];
    case 'profile':
      return [
        topLevel,
        eq(posts.authorId, source.authorId),
        source.tab === 'original'
          ? and(eq(posts.attribution, 'original'), sql`${posts.kind} <> 'thought'`)
          : undefined,
        source.tab === 'recitations' ? eq(posts.kind, 'recitation') : undefined,
      ];
    case 'feed':
      if (source.tab === 'recordings') {
        return [
          topLevel,
          eq(posts.kind, 'recitation'),
          notMutedBy(viewerId),
          notInMutedGroup(viewerId),
        ];
      }
      if (source.tab === 'mine' && viewerId) {
        return [topLevel, eq(posts.authorId, viewerId)];
      }
      return [topLevel, notMutedBy(viewerId), notInMutedGroup(viewerId)];
  }
}

/** One page of a feed source, newest first. */
export function getSourcePage(
  source: FeedSource,
  viewerId: string | null,
  cursor: FeedCursor | null,
): Promise<PostPage> {
  return page(viewerId, sourceConditions(source, viewerId), cursor, sourceActors(source, viewerId));
}

/** The most this app counts when telling a reader that newer posts arrived. */
export const NEW_POSTS_COUNT_MAX = 20;

/**
 * How many posts in a source are newer than `since` (the top post the reader
 * sees), capped at {@link NEW_POSTS_COUNT_MAX}. The viewer's own new posts are
 * left out: they already know about those.
 */
export async function countNewerPosts(
  source: FeedSource,
  viewerId: string | null,
  since: FeedCursor,
): Promise<number> {
  const countActors = sourceActors(source, viewerId, true);
  const time = orderTime(sourceActors(source, viewerId));
  const rows = await getDb()
    .select({ id: posts.id })
    .from(posts)
    .where(
      and(
        visibleTo(viewerId),
        // With reposts, count only what others did since: the viewer knows their own.
        countActors
          ? sql`${orderTime(countActors)} > ${since.createdAt}::timestamptz`
          : beforeCursor(since, time),
        viewerId ? ne(posts.authorId, viewerId) : undefined,
        ...sourceConditions(source, viewerId),
      ),
    )
    .limit(NEW_POSTS_COUNT_MAX);
  return rows.length;
}

/** Everyone's recent top-level posts. */
export function getDiscoverFeed(viewerId: string | null, cursor: FeedCursor | null) {
  return getSourcePage({ type: 'feed', tab: 'discover' }, viewerId, cursor);
}

/** Top-level posts by people the viewer follows, and the viewer's own. */
export function getFollowingFeed(viewerId: string, cursor: FeedCursor | null) {
  return getSourcePage({ type: 'feed', tab: 'following' }, viewerId, cursor);
}

/** Everyone's recent recordings (إلقاءات), most recent first. */
export function getRecordingsFeed(viewerId: string | null, cursor: FeedCursor | null) {
  return getSourcePage({ type: 'feed', tab: 'recordings' }, viewerId, cursor);
}

/** Readers' published recordings of one library poem, most recent first. */
export function getPoemRecordings(poemId: string, viewerId: string | null) {
  return page(
    viewerId,
    [
      isNull(posts.replyToId),
      eq(posts.kind, 'recitation'),
      eq(posts.poemId, poemId),
      notMutedBy(viewerId),
    ],
    null,
  );
}

/** A group's top-level posts, most recent first. */
export function getGroupPosts(groupId: string, viewerId: string | null, cursor: FeedCursor | null) {
  return getSourcePage({ type: 'group', groupId }, viewerId, cursor);
}

/** The posts pinned at the top of a group that the viewer may see, the latest pin first. */
export async function getPinnedGroupPosts(
  groupId: string,
  viewerId: string | null,
): Promise<PostView[]> {
  const pinnedAt = sql`(SELECT ${groupPins.pinnedAt} FROM ${groupPins}
    WHERE ${groupPins.groupId} = ${groupId} AND ${groupPins.postId} = ${posts.id})`;
  const rows = await postSelect(viewerId)
    .where(
      and(
        visibleTo(viewerId),
        isNull(posts.replyToId),
        eq(posts.groupId, groupId),
        sql`${pinnedAt} IS NOT NULL`,
        notMutedBy(viewerId),
      ),
    )
    .orderBy(desc(pinnedAt))
    .limit(GROUP_PINS_MAX);
  return decorate(
    rows.map((row) => toView(row, viewerId)),
    viewerId,
  );
}

/**
 * A reader's top-level posts: all, their own poetry (written or recited), or
 * their recitations (إلقاءات).
 */
export function getProfilePosts(
  authorId: string,
  viewerId: string | null,
  cursor: FeedCursor | null,
  tab: ProfileTab = 'all',
) {
  return getSourcePage({ type: 'profile', authorId, tab }, viewerId, cursor);
}

export async function getPost(id: string, viewerId: string | null): Promise<PostView | null> {
  const [row] = await postSelect(viewerId)
    .where(and(eq(posts.id, id), visibleTo(viewerId)))
    .limit(1);
  if (!row) return null;
  const [view] = await decorate([toView(row, viewerId)], viewerId);
  return view ?? null;
}

/** All visible replies in a thread, oldest first. */
export async function getReplies(rootId: string, viewerId: string | null): Promise<PostView[]> {
  const rows = await postSelect(viewerId)
    .where(and(eq(posts.threadRootId, rootId), visibleTo(viewerId)))
    .orderBy(asc(posts.createdAt), asc(posts.id))
    .limit(200);
  return attachQuotes(
    await attachPolls(
      await attachLibraryMatches(rows.map((row) => toView(row, viewerId))),
      viewerId,
    ),
    viewerId,
  );
}

/* -------------------------------------------------------------------------- */
/* Social graph                                                               */
/* -------------------------------------------------------------------------- */

/** The reader with this exact handle, or null. */
export async function getAuthorByHandle(handle: string): Promise<{ userId: string } | null> {
  const [row] = await getDb()
    .select({ userId: profiles.userId })
    .from(profiles)
    .where(eq(profiles.handle, handle))
    .limit(1);
  return row ?? null;
}

export interface Relationship {
  followers: number;
  following: number;
  posts: number;
  viewerFollows: boolean;
  viewerBlocked: boolean;
  blockedViewer: boolean;
  viewerMuted: boolean;
}

export async function getRelationship(
  userId: string,
  viewerId: string | null,
): Promise<Relationship> {
  const db = getDb();
  const viewer = viewerId ?? '';
  const [[followers], [following], [postCount], [flags]] = await Promise.all([
    db.select({ value: count() }).from(follows).where(eq(follows.followeeId, userId)),
    db.select({ value: count() }).from(follows).where(eq(follows.followerId, userId)),
    db
      .select({ value: count() })
      .from(posts)
      .where(and(eq(posts.authorId, userId), isNull(posts.replyToId), visibleTo(null))),
    db.execute<{ follows: boolean; blocked: boolean; blocked_by: boolean; muted: boolean }>(sql`
      SELECT
        EXISTS (SELECT 1 FROM ${follows} WHERE ${follows.followerId} = ${viewer} AND ${follows.followeeId} = ${userId}) AS follows,
        EXISTS (SELECT 1 FROM ${blocks} WHERE ${blocks.blockerId} = ${viewer} AND ${blocks.blockedId} = ${userId}) AS blocked,
        EXISTS (SELECT 1 FROM ${blocks} WHERE ${blocks.blockerId} = ${userId} AND ${blocks.blockedId} = ${viewer}) AS blocked_by,
        EXISTS (SELECT 1 FROM ${mutes} WHERE ${mutes.muterId} = ${viewer} AND ${mutes.mutedId} = ${userId}) AS muted
    `),
  ]);
  return {
    followers: followers?.value ?? 0,
    following: following?.value ?? 0,
    posts: postCount?.value ?? 0,
    viewerFollows: Boolean(flags?.follows),
    viewerBlocked: Boolean(flags?.blocked),
    blockedViewer: Boolean(flags?.blocked_by),
    viewerMuted: Boolean(flags?.muted),
  };
}

export interface MutedAccount {
  userId: string;
  handle: string;
  displayName: string;
}

/** The readers the viewer muted, most recent first, for unmuting from settings. */
export async function getMutedAccounts(viewerId: string): Promise<MutedAccount[]> {
  return getDb()
    .select({ userId: mutes.mutedId, handle: profiles.handle, displayName: profiles.displayName })
    .from(mutes)
    .innerJoin(profiles, eq(profiles.userId, mutes.mutedId))
    .where(eq(mutes.muterId, viewerId))
    .orderBy(desc(mutes.createdAt))
    .limit(200);
}

/** True when either reader has blocked the other. */
export async function isBlockedEitherWay(a: string, b: string): Promise<boolean> {
  const rows = await getDb()
    .select({ id: blocks.blockerId })
    .from(blocks)
    .where(
      or(
        and(eq(blocks.blockerId, a), eq(blocks.blockedId, b)),
        and(eq(blocks.blockerId, b), eq(blocks.blockedId, a)),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/* -------------------------------------------------------------------------- */
/* Saved items                                                                */
/* -------------------------------------------------------------------------- */

export type SavedEntry =
  | { type: 'post'; savedAt: string; post: PostView }
  | {
      type: 'verse';
      savedAt: string;
      verse: {
        id: string;
        sadr: string;
        ajuz: string | null;
        poetName: string | null;
        poemTitle: string | null;
        poemSlug: string;
      };
    };

export async function getSaved(viewerId: string): Promise<SavedEntry[]> {
  const db = getDb();
  const saved = await db
    .select({
      postId: savedItems.postId,
      verseId: savedItems.verseId,
      createdAt: savedItems.createdAt,
    })
    .from(savedItems)
    .where(eq(savedItems.userId, viewerId))
    .orderBy(desc(savedItems.createdAt))
    .limit(200);

  const postIds = saved.flatMap((s) => (s.postId ? [s.postId] : []));
  const verseIds = saved.flatMap((s) => (s.verseId ? [s.verseId] : []));
  const [postRows, verseRows] = await Promise.all([
    postIds.length
      ? postSelect(viewerId).where(and(inArray(posts.id, postIds), visibleTo(viewerId)))
      : Promise.resolve([]),
    verseIds.length
      ? db
          .select({
            id: verses.id,
            sadr: verses.sadr,
            ajuz: verses.ajuz,
            poetName: poets.nameAr,
            poemTitle: poems.titleAr,
            poemSlug: poems.slug,
          })
          .from(verses)
          .innerJoin(poems, eq(poems.id, verses.poemId))
          .leftJoin(poets, eq(poets.id, poems.poetId))
          .where(and(inArray(verses.id, verseIds), eq(poems.isPublished, true)))
      : Promise.resolve([]),
  ]);
  const savedPosts = await attachQuotes(
    await attachLibraryMatches(postRows.map((row) => toView(row, viewerId))),
    viewerId,
  );
  const postsById = new Map(savedPosts.map((post) => [post.id, post]));
  const versesById = new Map(verseRows.map((row) => [row.id, row]));

  return saved.flatMap((item): SavedEntry[] => {
    const savedAt = item.createdAt.toISOString();
    if (item.postId) {
      const post = postsById.get(item.postId);
      return post ? [{ type: 'post', savedAt, post }] : [];
    }
    const verse = item.verseId ? versesById.get(item.verseId) : undefined;
    return verse ? [{ type: 'verse', savedAt, verse }] : [];
  });
}

export async function isVerseSaved(viewerId: string, verseId: string): Promise<boolean> {
  const rows = await getDb()
    .select({ id: savedItems.id })
    .from(savedItems)
    .where(and(eq(savedItems.userId, viewerId), eq(savedItems.verseId, verseId)))
    .limit(1);
  return rows.length > 0;
}
