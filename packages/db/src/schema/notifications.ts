import { sql } from 'drizzle-orm';
import { index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { duels } from './duels';
import { notificationKind } from './enums';
import { groups } from './groups';
import { posts } from './social';

/** Small extras a notification needs to read well, by kind. */
export interface NotificationData {
  /** duel_result: how it ended for the recipient. */
  result?: 'won' | 'lost' | 'draw';
  /** achievement: the achievement unlocked. */
  achievementKey?: string;
  /** frame: the avatar frame earned. */
  frameKey?: string;
  /** duel_invite: when the challenge lapses (ISO time). */
  expiresAt?: string;
  /** moderation: what the team did to this reader's account or post, and until when. */
  moderation?: {
    action: 'warn' | 'suspend' | 'unsuspend' | 'remove_post' | 'redact_post' | 'purge_post';
    until?: string;
    note?: string;
    /** redact_post: what was taken out of the post. */
    removed?: ('image' | 'text')[];
  };
  /** group_post: how many new posts this unread row stands for. */
  count?: number;
}

/**
 * In-app notifications. One row per event, except where `groupKey` is set: while a row with
 * the same key is unread, a new event refreshes it (latest actor, newest time) instead of
 * adding another, so twenty likes on a post make one notification, not twenty.
 *
 * Rows point at what they are about; pages hide those whose post or actor the recipient can
 * no longer see (deleted, hidden, blocked). Read rows are pruned after a while.
 */
export const notifications = pgTable(
  'notifications',
  {
    id: uuid().primaryKey().defaultRandom(),
    recipientId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Who did it; null for the system (an achievement). */
    actorId: text().references(() => users.id, { onDelete: 'cascade' }),
    kind: notificationKind().notNull(),
    postId: uuid().references(() => posts.id, { onDelete: 'cascade' }),
    duelId: uuid().references(() => duels.id, { onDelete: 'cascade' }),
    /** group_invite, group_request, group_approved, group_post, group_opening: the group it is about. */
    groupId: uuid().references(() => groups.id, { onDelete: 'cascade' }),
    data: jsonb().$type<NotificationData>(),
    groupKey: text(),
    readAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('notifications_recipient_created_idx').on(t.recipientId, t.createdAt),
    index('notifications_recipient_unread_idx')
      .on(t.recipientId)
      .where(sql`${t.readAt} IS NULL`),
    uniqueIndex('notifications_unread_group_idx')
      .on(t.recipientId, t.groupKey)
      .where(sql`${t.readAt} IS NULL AND ${t.groupKey} IS NOT NULL`),
  ],
);
