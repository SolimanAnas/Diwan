import 'server-only';
import { schema } from '@workspace/db';
import { normalizeForSearch } from '@workspace/arabic';
import type { PoetryLine } from '@workspace/db/rules';
import { avatarUrlFor } from './avatar';
import { isFrameKey, type FrameKey } from './frames';
import { and, asc, count, desc, eq, inArray, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { columns, sharesPublicly } from './audio-access';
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
  reposts,
} = schema;

const parent = alias(posts, 'parent_post');
const parentAuthor = alias(profiles, 'parent_author');

export const FEED_PAGE_SIZE = 20;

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
  /** Diwan's team removed part of it (its picture or caption). */
  editedByTeam: boolean;
  /** A picture the author attached. */
  image: { url: string; width: number; height: number; alt: string | null } | null;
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
  group: { id: string; name: string } | null;
  replyCount: number;
  repostCount: number;
  /**
   * A quote post's embedded post. `post` is null when the viewer can no longer see it
   * (deleted, hidden, or a block between them and its author).
   */
  quote: { postId: string; post: PostView | null } | null;
  /** In a feed of reposts: the reader whose repost put this post here. */
  repostedBy: { handle: string; displayName: string; gender: 'male' | 'female' | null } | null;
  viewer: { liked: boolean; saved: boolean; reposted: boolean; isAuthor: boolean };
}

/** Not deleted, not hidden by moderation, and no block between author and viewer. */
function visibleTo(viewerId: string | null): SQL {
  const base = and(isNull(posts.deletedAt), eq(posts.moderationState, 'visible'))!;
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
 * Activity of a post among `actors` (a subquery of user ids): when one of them wrote it or,
 * later, reposted it. Null when none of them did either.
 */
function activityAmong(actors: SQL): SQL<Date | null> {
  return sql<Date | null>`GREATEST(
    CASE WHEN ${posts.authorId} IN (${actors}) THEN ${posts.createdAt} END,
    (SELECT max(r.created_at) FROM ${reposts} AS r WHERE r.post_id = ${posts.id} AND r.user_id IN (${actors}))
  )`;
}

/** The latest repost of the row's post by one of `actors`, as a profile column. */
function latestReposter(
  actors: SQL,
  column: 'handle' | 'display_name' | 'gender',
): SQL<string | null> {
  return sql<string | null>`(SELECT p.${sql.raw(column)} FROM ${reposts} AS r
    JOIN ${profiles} AS p ON p.user_id = r.user_id
    WHERE r.post_id = ${posts.id} AND r.user_id IN (${actors})
    ORDER BY r.created_at DESC LIMIT 1)`;
}

/** Never matches: a feed without reposts. */
const NO_ACTORS = sql`SELECT NULL::text`;

function postSelect(viewerId: string | null, actors: SQL = NO_ACTORS) {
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
      editedAt: posts.editedAt,
      editedByTeam: sql<boolean>`EXISTS (SELECT 1 FROM audit_events AS ae
        WHERE ae.target_type = 'post' AND ae.target_id = "posts"."id"::text
          AND ae.action = ${REDACTED_EVENT})`,
      imageId: sql<
        string | null
      >`(SELECT pi.id FROM post_images AS pi WHERE pi.post_id = "posts"."id" LIMIT 1)`,
      imageWidth: sql<
        number | null
      >`(SELECT pi.width FROM post_images AS pi WHERE pi.post_id = "posts"."id" LIMIT 1)`,
      imageHeight: sql<
        number | null
      >`(SELECT pi.height FROM post_images AS pi WHERE pi.post_id = "posts"."id" LIMIT 1)`,
      imageAlt: sql<
        string | null
      >`(SELECT pi.alt_text FROM post_images AS pi WHERE pi.post_id = "posts"."id" LIMIT 1)`,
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
      activityAt: activityAmong(actors).mapWith(posts.createdAt),
      repostedByHandle: latestReposter(actors, 'handle'),
      repostedByName: latestReposter(actors, 'display_name'),
      repostedByGender: latestReposter(actors, 'gender'),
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
    image:
      row.imageId && row.imageWidth && row.imageHeight
        ? {
            url: `/api/post-images/${row.imageId}`,
            width: Number(row.imageWidth),
            height: Number(row.imageHeight),
            alt: row.imageAlt,
          }
        : null,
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
    repostedBy: repostedBy(row),
    viewer: {
      liked: Boolean(row.liked),
      saved: Boolean(row.saved),
      reposted: Boolean(row.reposted),
      isAuthor: viewerId === row.authorId,
    },
  };
}

/** Set when a repost, not the post itself, is what placed it in the feed. */
function repostedBy(row: PostRow): PostView['repostedBy'] {
  // A repost always follows its post, so when one of the feed's readers reposted it, that
  // repost is its latest activity there.
  if (!row.repostedByHandle || !row.repostedByName) return null;
  const gender = row.repostedByGender;
  return {
    handle: row.repostedByHandle,
    displayName: row.repostedByName,
    gender: gender === 'male' || gender === 'female' ? gender : null,
  };
}

/**
 * Fill in quote posts' embedded posts, as this viewer may see them. One level only: a
 * quote of a quote shows the inner post without its own embed.
 */
async function attachQuotes(views: PostView[], viewerId: string | null): Promise<PostView[]> {
  const ids = [...new Set(views.flatMap((view) => (view.quote ? [view.quote.postId] : [])))];
  if (ids.length === 0) return views;
  const rows = await postSelect(viewerId).where(and(inArray(posts.id, ids), visibleTo(viewerId)));
  const quoted = new Map(
    (await attachLibraryMatches(rows.map((row) => toView(row, viewerId)))).map((view) => [
      view.id,
      view,
    ]),
  );
  for (const view of views) {
    if (view.quote) view.quote.post = quoted.get(view.quote.postId) ?? null;
  }
  return views;
}

/** The enrichments every list of posts gets. */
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
  nextCursor: string | null;
}

function afterCursor(cursor: FeedCursor | null): SQL | undefined {
  if (!cursor) return undefined;
  // As text: the driver does not encode a Date bound outside a typed column.
  return sql`(${posts.createdAt}, ${posts.id}) < (${cursor.createdAt.toISOString()}::timestamptz, ${cursor.id})`;
}

async function page(
  viewerId: string | null,
  conditions: (SQL | undefined)[],
  cursor: FeedCursor | null,
): Promise<PostPage> {
  const rows = await postSelect(viewerId)
    .where(and(visibleTo(viewerId), afterCursor(cursor), ...conditions))
    .orderBy(desc(posts.createdAt), desc(posts.id))
    .limit(FEED_PAGE_SIZE + 1);
  const shown = rows.slice(0, FEED_PAGE_SIZE);
  const last = shown.at(-1);
  return {
    posts: await decorate(
      shown.map((row) => toView(row, viewerId)),
      viewerId,
    ),
    nextCursor:
      rows.length > FEED_PAGE_SIZE && last
        ? encodeCursor({ createdAt: last.createdAt, id: last.id })
        : null,
  };
}

/**
 * A feed of what `actors` wrote or reposted, ordered by that activity (a post reposted
 * today sits with today's posts). Each post appears once, at its latest activity, and the
 * cursor is (activity, id) so paging stays stable.
 */
async function activityPage(
  viewerId: string | null,
  actors: SQL,
  conditions: (SQL | undefined)[],
  cursor: FeedCursor | null,
): Promise<PostPage> {
  const activity = activityAmong(actors);
  const rows = await postSelect(viewerId, actors)
    .where(
      and(
        visibleTo(viewerId),
        isNull(posts.replyToId),
        or(
          sql`${posts.authorId} IN (${actors})`,
          sql`EXISTS (SELECT 1 FROM ${reposts} AS r WHERE r.post_id = ${posts.id} AND r.user_id IN (${actors}))`,
        ),
        cursor
          ? sql`(${activity}, ${posts.id}) < (${cursor.createdAt.toISOString()}::timestamptz, ${cursor.id})`
          : undefined,
        ...conditions,
      ),
    )
    .orderBy(desc(activity), desc(posts.id))
    .limit(FEED_PAGE_SIZE + 1);
  const shown = rows.slice(0, FEED_PAGE_SIZE);
  const last = shown.at(-1);
  return {
    posts: await decorate(
      shown.map((row) => toView(row, viewerId)),
      viewerId,
    ),
    nextCursor:
      rows.length > FEED_PAGE_SIZE && last?.activityAt
        ? encodeCursor({ createdAt: last.activityAt, id: last.id })
        : null,
  };
}

/** Everyone's recent top-level posts. */
export function getDiscoverFeed(viewerId: string | null, cursor: FeedCursor | null) {
  return page(viewerId, [isNull(posts.replyToId), notMutedBy(viewerId)], cursor);
}

/**
 * Top-level posts by people the viewer follows and the viewer's own, plus what those people
 * reposted. A muted followee's posts and reposts both stay out.
 */
export function getFollowingFeed(viewerId: string, cursor: FeedCursor | null) {
  const actors = sql`SELECT ${follows.followeeId} FROM ${follows}
    WHERE ${follows.followerId} = ${viewerId}
      AND ${follows.followeeId} NOT IN (SELECT ${mutes.mutedId} FROM ${mutes} WHERE ${mutes.muterId} = ${viewerId})
    UNION ALL SELECT ${viewerId}::text`;
  return activityPage(viewerId, actors, [notMutedBy(viewerId)], cursor);
}

/** Everyone's recent recordings (إلقاءات), most recent first. */
export function getRecordingsFeed(viewerId: string | null, cursor: FeedCursor | null) {
  return page(
    viewerId,
    [isNull(posts.replyToId), eq(posts.kind, 'recitation'), notMutedBy(viewerId)],
    cursor,
  );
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
  return page(
    viewerId,
    [isNull(posts.replyToId), eq(posts.groupId, groupId), notMutedBy(viewerId)],
    cursor,
  );
}

export type ProfileTab = 'all' | 'original' | 'recitations';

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
  // «All» also carries the reader's reposts, at the time they reposted.
  if (tab === 'all') return activityPage(viewerId, sql`SELECT ${authorId}::text`, [], cursor);
  return page(
    viewerId,
    [
      isNull(posts.replyToId),
      eq(posts.authorId, authorId),
      tab === 'original'
        ? and(eq(posts.attribution, 'original'), sql`${posts.kind} <> 'thought'`)
        : undefined,
      tab === 'recitations' ? eq(posts.kind, 'recitation') : undefined,
    ],
    cursor,
  );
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
  const savedPosts = await attachLibraryMatches(postRows.map((row) => toView(row, viewerId)));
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
