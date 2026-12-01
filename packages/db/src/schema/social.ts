import { sql } from 'drizzle-orm';
import {
  check,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { POST_BODY_MAX } from '../rules';
import { audioAssets } from './audio';
import { users } from './auth';
import { poems, verses } from './corpus';
import {
  contentVisibility,
  moderationState,
  postAttribution,
  postKind,
  reactionKind,
} from './enums';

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
    body: text(),
    verseId: uuid().references(() => verses.id, { onDelete: 'set null' }),
    poemId: uuid().references(() => poems.id, { onDelete: 'set null' }),
    audioAssetId: uuid().references(() => audioAssets.id, { onDelete: 'set null' }),
    /** Poet name as typed by the user when it is not linked to the corpus. */
    claimedPoet: text(),
    attribution: postAttribution().notNull(),
    replyToId: uuid().references((): AnyPgColumn => posts.id, { onDelete: 'set null' }),
    threadRootId: uuid().references((): AnyPgColumn => posts.id, { onDelete: 'set null' }),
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
    index('posts_reply_to_idx').on(t.replyToId, t.createdAt),
    index('posts_thread_root_idx').on(t.threadRootId),
    index('posts_verse_idx').on(t.verseId),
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
      sql`${t.body} IS NOT NULL OR ${t.verseId} IS NOT NULL OR ${t.audioAssetId} IS NOT NULL`,
    ),
    check('posts_not_reply_to_self', sql`${t.replyToId} IS NULL OR ${t.replyToId} <> ${t.id}`),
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

/** A user's saved item: either a post or a corpus verse. */
export const savedItems = pgTable(
  'saved_items',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    postId: uuid().references(() => posts.id, { onDelete: 'cascade' }),
    verseId: uuid().references(() => verses.id, { onDelete: 'cascade' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('saved_items_user_post_idx')
      .on(t.userId, t.postId)
      .where(sql`${t.postId} IS NOT NULL`),
    uniqueIndex('saved_items_user_verse_idx')
      .on(t.userId, t.verseId)
      .where(sql`${t.verseId} IS NOT NULL`),
    index('saved_items_user_created_idx').on(t.userId, t.createdAt),
    check('saved_items_exactly_one_target', sql`num_nonnulls(${t.postId}, ${t.verseId}) = 1`),
  ],
);
