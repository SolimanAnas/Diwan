import { sql } from 'drizzle-orm';
import {
  check,
  customType,
  index,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
});
import { users } from './auth';
import { poets, themes } from './corpus';
import { BIO_MAX, DISPLAY_NAME_MAX, HANDLE_PATTERN } from '../rules';
import { consentKind, duelOpponentGender, gender } from './enums';

/**
 * Public literary identity. Created during onboarding, one per user.
 * Handles are lowercase Latin letters, digits and underscores: they appear in
 * URLs and must not be spoofable with lookalike characters. Display names may
 * be Arabic.
 */
export const profiles = pgTable(
  'profiles',
  {
    userId: text()
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    handle: text().notNull(),
    displayName: text().notNull(),
    bio: text(),
    avatarUpdatedAt: timestamp({ withTimezone: true }),
    /** When the wide picture above the profile was last set; null when there is none. */
    coverUpdatedAt: timestamp({ withTimezone: true }),
    /** The avatar frame the reader wears: one they have earned (checked by the app). */
    frameKey: text(),
    /**
     * VIP membership runs until this time (null: not a VIP by date). While it is in the future
     * the reader has the VIP frame; the app takes the frame back once it passes.
     */
    vipUntil: timestamp({ withTimezone: true }),
    /** Optional. Arabic agrees with it (أعجبتْ / أعجبَ); unset reads as masculine. */
    gender: gender(),
    /** Whom ranked matchmaking may pair this reader with; both sides must accept. */
    duelOpponentGender: duelOpponentGender().notNull().default('any'),
    /** The reader's invite link code (/r/<code>); made the first time they open /invite. */
    referralCode: text().unique(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('profiles_handle_idx').on(t.handle),
    check('profiles_handle_format', sql`${t.handle} ~ ${sql.raw(`'${HANDLE_PATTERN}'`)}`),
    check(
      'profiles_display_name_length',
      sql`char_length(btrim(${t.displayName})) BETWEEN 1 AND ${sql.raw(String(DISPLAY_NAME_MAX))}`,
    ),
    check(
      'profiles_bio_length',
      sql`${t.bio} IS NULL OR char_length(${t.bio}) <= ${sql.raw(String(BIO_MAX))}`,
    ),
  ],
);

/** Optional square profile picture, stored small after browser-side resize. */
/**
 * Avatar frames a reader has earned (see FRAME_KEYS). Most are earned automatically from
 * activity; some are granted by the team (`grantedBy` set). Kept for good, except the VIP
 * frame, which is taken back when the membership lapses (see `profiles.vipUntil`).
 */
export const userFrames = pgTable(
  'user_frames',
  {
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    frameKey: text().notNull(),
    grantedBy: text().references(() => users.id, { onDelete: 'set null' }),
    earnedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.frameKey] })],
);

/**
 * A friend who joined through someone's invite link. It counts (`qualifiedAt`) once the
 * friend is genuinely active, so empty accounts earn the inviter nothing.
 */
export const referrals = pgTable(
  'referrals',
  {
    referredId: text()
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    referrerId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    qualifiedAt: timestamp({ withTimezone: true }),
  },
  (t) => [index('referrals_referrer_idx').on(t.referrerId, t.qualifiedAt)],
);

export const profileAvatars = pgTable('profile_avatars', {
  userId: text()
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  mimeType: text().notNull(),
  data: bytea().notNull(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

/** The wide picture at the top of a reader's profile, shrunk by the browser before upload. */
export const profileCovers = pgTable('profile_covers', {
  userId: text()
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  mimeType: text().notNull(),
  data: bytea().notNull(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const profileFavoritePoets = pgTable(
  'profile_favorite_poets',
  {
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    poetId: uuid()
      .notNull()
      .references(() => poets.id, { onDelete: 'cascade' }),
    position: smallint().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.poetId] })],
);

export const profileInterests = pgTable(
  'profile_interests',
  {
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    themeSlug: text()
      .notNull()
      .references(() => themes.slug),
  },
  (t) => [primaryKey({ columns: [t.userId, t.themeSlug] })],
);

export const follows = pgTable(
  'follows',
  {
    followerId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    followeeId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.followerId, t.followeeId] }),
    index('follows_followee_idx').on(t.followeeId),
    check('follows_not_self', sql`${t.followerId} <> ${t.followeeId}`),
  ],
);

export const blocks = pgTable(
  'blocks',
  {
    blockerId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.blockerId, t.blockedId] }),
    index('blocks_blocked_idx').on(t.blockedId),
    check('blocks_not_self', sql`${t.blockerId} <> ${t.blockedId}`),
  ],
);

/**
 * A quiet, one-way mute: the muter stops seeing the muted reader's posts in their feeds and
 * their social notifications. The muted reader is not told and nothing changes for them.
 */
export const mutes = pgTable(
  'mutes',
  {
    muterId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    mutedId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.muterId, t.mutedId] }),
    index('mutes_muted_idx').on(t.mutedId),
    check('mutes_not_self', sql`${t.muterId} <> ${t.mutedId}`),
  ],
);

/**
 * Explicit, versioned consent. Recording requires an active `audio_recording`
 * consent; publishing a recording also requires `audio_public_sharing`.
 * Revocation is recorded, not deleted, so the history stays auditable.
 */
export const consents = pgTable(
  'consents',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: consentKind().notNull(),
    policyVersion: text().notNull(),
    grantedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index('consents_user_kind_idx').on(t.userId, t.kind),
    check(
      'consents_revoked_after_granted',
      sql`${t.revokedAt} IS NULL OR ${t.revokedAt} >= ${t.grantedAt}`,
    ),
  ],
);
