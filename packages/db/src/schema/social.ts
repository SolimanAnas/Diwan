import { sql } from 'drizzle-orm';
import {
  check,
  customType,
  integer,
  index,
  jsonb,
  pgTable,
  real,
  smallint,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import {
  CLAIMED_POET_MAX,
  IMAGE_ALT_MAX,
  POETRY_LINES_MAX,
  POST_BODY_MAX,
  type PoetryLine,
} from '../rules';
import { audioAssets } from './audio';
import { users } from './auth';
import { groups } from './groups';
import { poems, poets, verses } from './corpus';
import {
  contentVisibility,
  moderationState,
  postAttribution,
  postKind,
  reactionKind,
} from './enums';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
});

/**
 * A picture attached to a post. Stored in the database (resized small by the
 * browser before upload) so it needs no separate file storage. A post holds up
 * to four, shown in `position` order. `postId` stays
 * empty until a post is published with it; unattached pictures are only
 * visible to their owner.
 */
export const postImages = pgTable(
  'post_images',
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    postId: uuid().references((): AnyPgColumn => posts.id, { onDelete: 'cascade' }),
    mimeType: text().notNull(),
    width: integer().notNull(),
    height: integer().notNull(),
    /** Order of the picture within its post (a post holds up to four). */
    position: smallint().notNull().default(0),
    data: bytea().notNull(),
    /** Alt text: what the picture shows, for screen readers. */
    altText: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('post_images_post_idx').on(t.postId, t.position),
    index('post_images_owner_created_idx').on(t.ownerId, t.createdAt),
    check(
      'post_images_alt_length',
      sql`${t.altText} IS NULL OR char_length(${t.altText}) <= ${sql.raw(String(IMAGE_ALT_MAX))}`,
    ),
  ],
);

/**
 * A post in the literary feed. Replies are posts with `replyToId` set, so a
 * reply can itself be a verse, text, or recitation.
 *
 * Trust rules encoded here:
 * - the user's own writing (`original`, `thought`) is always labelled `original`;
 * - the `original` label is only possible on own writing or a recitation of it;
 * - a `verified` label requires a link to a corpus verse or poem.
 */
export const posts = pgTable(
  'posts',
  {
    id: uuid().primaryKey().defaultRandom(),
    authorId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: postKind().notNull(),
    /** Prose: a thought, or a caption on poetry. */
    body: text(),
    /**
     * Poetry as the author entered it, line by line (صدر and عجز kept apart, so
     * verses never have to be parsed back out of free text). For a verse post
     * linked to the corpus, pages show the corpus wording; this is the author's.
     */
    poetryLines: jsonb().$type<PoetryLine[]>(),
    // RESTRICT: removing a verse or poem that posts quote is an editorial decision,
    // never a silent relabel (a «موثّق» label must always point at its source).
    verseId: uuid().references(() => verses.id, { onDelete: 'restrict' }),
    poemId: uuid().references(() => poems.id, { onDelete: 'restrict' }),
    audioAssetId: uuid().references(() => audioAssets.id, { onDelete: 'set null' }),
    /** Poet name as typed by the user when it is not linked to the corpus. */
    claimedPoet: text(),
    attribution: postAttribution().notNull(),
    /** Matcher confidence when the label was decided, and which matcher decided it. */
    matchScore: real(),
    matcherVersion: text(),
    replyToId: uuid().references((): AnyPgColumn => posts.id, { onDelete: 'set null' }),
    threadRootId: uuid().references((): AnyPgColumn => posts.id, { onDelete: 'set null' }),
    /** The group this post was published into (top-level posts only). */
    groupId: uuid().references(() => groups.id, { onDelete: 'set null' }),
    /**
     * Set on a private group's posts when the group opens: the post and its replies stay with
     * their authors and the members who had joined before this time.
     */
    membersOnlyUntil: timestamp({ withTimezone: true }),
    /** A quote post: the post shown embedded beneath this one. */
    quotedPostId: uuid().references((): AnyPgColumn => posts.id, { onDelete: 'set null' }),
    visibility: contentVisibility().notNull().default('public'),
    moderationState: moderationState().notNull().default('visible'),
    editedAt: timestamp({ withTimezone: true }),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index('posts_author_created_idx').on(t.authorId, t.createdAt),
    index('posts_created_idx').on(t.createdAt),
    index('posts_group_created_idx').on(t.groupId, t.createdAt),
    index('posts_feed_idx')
      .on(t.createdAt, t.id)
      .where(
        sql`${t.replyToId} IS NULL AND ${t.deletedAt} IS NULL AND ${t.moderationState} = 'visible'`,
      ),
    index('posts_reply_to_idx').on(t.replyToId, t.createdAt),
    index('posts_thread_root_idx').on(t.threadRootId),
    index('posts_verse_idx').on(t.verseId),
    index('posts_quoted_idx').on(t.quotedPostId),
    check(
      'posts_body_length',
      sql`${t.body} IS NULL OR char_length(${t.body}) <= ${sql.raw(String(POST_BODY_MAX))}`,
    ),
    check(
      'posts_own_writing_is_original',
      sql`${t.kind} NOT IN ('original', 'thought') OR ${t.attribution} = 'original'`,
    ),
    check(
      'posts_original_label_kinds',
      sql`${t.attribution} <> 'original' OR ${t.kind} IN ('original', 'thought', 'recitation')`,
    ),
    check(
      'posts_verified_needs_corpus_link',
      sql`${t.attribution} <> 'verified' OR ${t.verseId} IS NOT NULL OR ${t.poemId} IS NOT NULL`,
    ),
    check(
      'posts_recitation_has_audio',
      sql`${t.kind} <> 'recitation' OR ${t.audioAssetId} IS NOT NULL`,
    ),
    check(
      'posts_has_content',
      sql`${t.body} IS NOT NULL OR ${t.verseId} IS NOT NULL OR ${t.audioAssetId} IS NOT NULL OR ${t.poetryLines} IS NOT NULL`,
    ),
    check(
      'posts_corpus_link_matches_label',
      sql`(${t.attribution} IN ('verified', 'likely')) = (${t.verseId} IS NOT NULL OR ${t.poemId} IS NOT NULL)`,
    ),
    check(
      'posts_poetry_kinds_have_poetry',
      sql`${t.kind} NOT IN ('verse', 'original') OR ${t.poetryLines} IS NOT NULL OR ${t.verseId} IS NOT NULL`,
    ),
    check('posts_thought_has_body', sql`${t.kind} <> 'thought' OR ${t.body} IS NOT NULL`),
    check(
      'posts_poetry_lines_shape',
      sql`${t.poetryLines} IS NULL OR (jsonb_typeof(${t.poetryLines}) = 'array' AND jsonb_array_length(${t.poetryLines}) BETWEEN 1 AND ${sql.raw(String(POETRY_LINES_MAX))})`,
    ),
    check(
      'posts_claimed_poet_length',
      sql`${t.claimedPoet} IS NULL OR char_length(${t.claimedPoet}) <= ${sql.raw(String(CLAIMED_POET_MAX))}`,
    ),
    check(
      'posts_match_score_range',
      sql`${t.matchScore} IS NULL OR (${t.matchScore} >= 0 AND ${t.matchScore} <= 1)`,
    ),
    check('posts_not_reply_to_self', sql`${t.replyToId} IS NULL OR ${t.replyToId} <> ${t.id}`),
  ],
);

/**
 * A poll attached to a post (the question is the post's text). Readers vote once; the
 * result is shown to those who voted, to the author, and to everyone when it closes.
 */
/** Up to three posts a group's founder or admins keep at the top of the group. */
export const groupPins = pgTable(
  'group_pins',
  {
    groupId: uuid()
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    postId: uuid()
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    pinnedBy: text().references(() => users.id, { onDelete: 'set null' }),
    pinnedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.postId] })],
);

export const polls = pgTable('polls', {
  postId: uuid()
    .primaryKey()
    .references((): AnyPgColumn => posts.id, { onDelete: 'cascade' }),
  /** Voting ends at this time; null stays open. */
  closesAt: timestamp({ withTimezone: true }),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const pollOptions = pgTable(
  'poll_options',
  {
    id: uuid().primaryKey().defaultRandom(),
    postId: uuid()
      .notNull()
      .references(() => polls.postId, { onDelete: 'cascade' }),
    position: smallint().notNull(),
    label: text().notNull(),
  },
  (t) => [
    uniqueIndex('poll_options_position_idx').on(t.postId, t.position),
    check('poll_options_label_length', sql`char_length(${t.label}) BETWEEN 1 AND 200`),
  ],
);

/** One vote per reader per poll; a vote is final. */
export const pollVotes = pgTable(
  'poll_votes',
  {
    postId: uuid()
      .notNull()
      .references(() => polls.postId, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    optionId: uuid()
      .notNull()
      .references(() => pollOptions.id, { onDelete: 'cascade' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.postId, t.userId] }),
    index('poll_votes_option_idx').on(t.optionId),
  ],
);

export const postReactions = pgTable(
  'post_reactions',
  {
    postId: uuid()
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: reactionKind().notNull().default('like'),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.postId, t.userId, t.kind] }),
    index('post_reactions_user_idx').on(t.userId, t.createdAt),
  ],
);

/** A reader sharing someone else's post with their followers, unchanged. */
export const reposts = pgTable(
  'reposts',
  {
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    postId: uuid()
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.postId] }),
    index('reposts_post_idx').on(t.postId, t.createdAt),
    index('reposts_user_created_idx').on(t.userId, t.createdAt),
  ],
);

/** A user's saved item: a post, corpus verse, poet, or poem. */
export const savedItems = pgTable(
  'saved_items',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    postId: uuid().references(() => posts.id, { onDelete: 'cascade' }),
    verseId: uuid().references(() => verses.id, { onDelete: 'cascade' }),
    poetId: uuid().references(() => poets.id, { onDelete: 'cascade' }),
    poemId: uuid().references(() => poems.id, { onDelete: 'cascade' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('saved_items_user_post_idx')
      .on(t.userId, t.postId)
      .where(sql`${t.postId} IS NOT NULL`),
    uniqueIndex('saved_items_user_verse_idx')
      .on(t.userId, t.verseId)
      .where(sql`${t.verseId} IS NOT NULL`),
    uniqueIndex('saved_items_user_poet_idx')
      .on(t.userId, t.poetId)
      .where(sql`${t.poetId} IS NOT NULL`),
    uniqueIndex('saved_items_user_poem_idx')
      .on(t.userId, t.poemId)
      .where(sql`${t.poemId} IS NOT NULL`),
    index('saved_items_user_created_idx').on(t.userId, t.createdAt),
    check(
      'saved_items_exactly_one_target',
      sql`num_nonnulls(${t.postId}, ${t.verseId}, ${t.poetId}, ${t.poemId}) = 1`,
    ),
  ],
);
