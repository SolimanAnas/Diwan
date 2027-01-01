import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  customType,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { groupCategory, groupImageKind, groupRole, groupVisibility } from './enums';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
});

/** One of a group's own rules, written by its founder. */
export interface GroupRuleEntry {
  title: string;
  body: string;
}

/**
 * A group: a circle of readers around a taste (a poet, a meter, a region). An open group is
 * read by anyone and joined in one tap; a private one shows its posts to members only and
 * takes new members by request, invitation or invite link. Members publish into it. A post in a group is still a post, seen in the
 * majlis as usual, with the group's name on it.
 */
export const groups = pgTable(
  'groups',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    description: text(),
    createdBy: text().references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** What it is about; null until the founder picks one. */
    category: groupCategory(),
    /** The founder's own rules; null shows the house rules every group shares. */
    rules: jsonb().$type<GroupRuleEntry[]>(),
    /** When the cover or icon last changed, to bust caches; null when there is none. */
    coverUpdatedAt: timestamp({ withTimezone: true }),
    iconUpdatedAt: timestamp({ withTimezone: true }),
    updatedAt: timestamp({ withTimezone: true }),
    visibility: groupVisibility().notNull().default('open'),
    /**
     * When the founder announced that this private group will open to everyone. Members get a
     * day's notice before it can happen. Null when nothing is announced.
     */
    openingAnnouncedAt: timestamp({ withTimezone: true }),
    /** The secret in the group's invite link; null when the link is off. */
    inviteCode: text(),
  },
  (t) => [
    check('groups_name_len', sql`char_length(${t.name}) BETWEEN 2 AND 60`),
    check(
      'groups_description_len',
      sql`${t.description} IS NULL OR char_length(${t.description}) <= 300`,
    ),
    check(
      'groups_rules_shape',
      sql`${t.rules} IS NULL OR (jsonb_typeof(${t.rules}) = 'array' AND jsonb_array_length(${t.rules}) <= 10)`,
    ),
    index('groups_created_idx').on(t.createdAt),
    index('groups_category_idx').on(t.category),
    unique('groups_invite_code_unique').on(t.inviteCode),
  ],
);

export const groupMembers = pgTable(
  'group_members',
  {
    groupId: uuid()
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: groupRole().notNull().default('member'),
    /** Tell this member about each new post in the group (off unless they turn it on). */
    notifyPosts: boolean().notNull().default(false),
    joinedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.groupId, t.userId] }),
    index('group_members_user_idx').on(t.userId),
  ],
);

/** A group's cover band and icon, shrunk by the browser before upload. */
export const groupImages = pgTable(
  'group_images',
  {
    groupId: uuid()
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    kind: groupImageKind().notNull(),
    mimeType: text().notNull(),
    data: bytea().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.kind] })],
);

/**
 * Readers barred from a group by its founder, an admin or a moderator. A banned reader is
 * no longer a member and cannot join again until the ban is lifted.
 */
export const groupBans = pgTable(
  'group_bans',
  {
    groupId: uuid()
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bannedBy: text().references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.groupId, t.userId] }),
    index('group_bans_user_idx').on(t.userId),
  ],
);

/** A reader asking to join a private group, waiting for a founder, admin or moderator. */
export const groupJoinRequests = pgTable(
  'group_join_requests',
  {
    groupId: uuid()
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.groupId, t.userId] }),
    index('group_join_requests_user_idx').on(t.userId),
  ],
);

/** A reader invited into a group by one who runs it; they accept or decline. */
export const groupInvites = pgTable(
  'group_invites',
  {
    groupId: uuid()
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    invitedBy: text().references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.groupId, t.userId] }),
    index('group_invites_user_idx').on(t.userId),
  ],
);

/**
 * Groups a reader muted: their posts stay out of the reader's مجلس tabs. The group's own
 * page still shows them. Any reader may mute a group they can see, member or not.
 */
export const groupMutes = pgTable(
  'group_mutes',
  {
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    groupId: uuid()
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.groupId] })],
);
