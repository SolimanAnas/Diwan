import { sql } from 'drizzle-orm';
import { check, index, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { groupRole } from './enums';

/**
 * A group: an open circle of readers around a taste (a poet, a meter, a region). Anyone can
 * read it and join; members publish into it. A post in a group is still a post, seen in the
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
  },
  (t) => [
    check('groups_name_len', sql`char_length(${t.name}) BETWEEN 2 AND 60`),
    check(
      'groups_description_len',
      sql`${t.description} IS NULL OR char_length(${t.description}) <= 300`,
    ),
    index('groups_created_idx').on(t.createdAt),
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
    joinedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.groupId, t.userId] }),
    index('group_members_user_idx').on(t.userId),
  ],
);
