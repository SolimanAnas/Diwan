import { sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import {
  moderationActionKind,
  reportReason,
  reportStatus,
  reportTarget,
  takedownStatus,
} from './enums';

/**
 * A user report. Targets are referenced by type and id rather than by foreign
 * key, so a report survives the removal of what it points at.
 */
export const reports = pgTable(
  'reports',
  {
    id: uuid().primaryKey().defaultRandom(),
    reporterId: text().references(() => users.id, { onDelete: 'set null' }),
    targetType: reportTarget().notNull(),
    targetId: text().notNull(),
    reason: reportReason().notNull(),
    details: text(),
    /** For corpus reports: the wording or value the reporter believes is right. */
    suggestedCorrection: text(),
    /** For corpus reports: where the reporter found the correct version. */
    referenceUrl: text(),
    status: reportStatus().notNull().default('open'),
    resolutionNote: text(),
    resolvedBy: text().references(() => users.id, { onDelete: 'set null' }),
    resolvedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('reports_queue_idx').on(t.status, t.createdAt),
    index('reports_target_idx').on(t.targetType, t.targetId),
    check('reports_details_length', sql`${t.details} IS NULL OR char_length(${t.details}) <= 2000`),
    check(
      'reports_suggestion_length',
      sql`${t.suggestedCorrection} IS NULL OR char_length(${t.suggestedCorrection}) <= 1000`,
    ),
    check(
      'reports_reference_url_https',
      sql`${t.referenceUrl} IS NULL OR (${t.referenceUrl} ~ '^https://' AND char_length(${t.referenceUrl}) <= 500)`,
    ),
  ],
);

export const moderationActions = pgTable(
  'moderation_actions',
  {
    id: uuid().primaryKey().defaultRandom(),
    moderatorId: text().references(() => users.id, { onDelete: 'set null' }),
    targetType: reportTarget().notNull(),
    targetId: text().notNull(),
    action: moderationActionKind().notNull(),
    reason: text().notNull(),
    reportId: uuid().references(() => reports.id, { onDelete: 'set null' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('moderation_actions_target_idx').on(t.targetType, t.targetId)],
);

/**
 * A reader barred from publishing (posts, replies, polls) until `until`. Reading and
 * everything else keeps working. A moderator can lift it early (`liftedAt`).
 */
export const userSuspensions = pgTable(
  'user_suspensions',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    moderatorId: text().references(() => users.id, { onDelete: 'set null' }),
    reason: text().notNull(),
    reportId: uuid().references(() => reports.id, { onDelete: 'set null' }),
    until: timestamp({ withTimezone: true }).notNull(),
    liftedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('user_suspensions_user_idx').on(t.userId, t.until)],
);

/**
 * Copyright takedown requests. Claimants need not have an account. Contact
 * details are personal data: visible to moderators only, and purged according
 * to the retention policy.
 */
export const takedownRequests = pgTable(
  'takedown_requests',
  {
    id: uuid().primaryKey().defaultRandom(),
    claimantName: text().notNull(),
    claimantEmail: text().notNull(),
    claimantRelationship: text().notNull(),
    workDescription: text().notNull(),
    targetUrls: text().array().notNull(),
    goodFaithStatement: boolean().notNull(),
    status: takedownStatus().notNull().default('received'),
    notes: text(),
    handledBy: text().references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index('takedown_requests_queue_idx').on(t.status, t.createdAt),
    check('takedown_requests_good_faith', sql`${t.goodFaithStatement}`),
    check('takedown_requests_has_targets', sql`cardinality(${t.targetUrls}) >= 1`),
  ],
);

/** Security- and trust-relevant events (role changes, takedowns, deletions, disputes). */
export const auditEvents = pgTable(
  'audit_events',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    actorId: text().references(() => users.id, { onDelete: 'set null' }),
    action: text().notNull(),
    targetType: text(),
    targetId: text(),
    metadata: jsonb()
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('audit_events_target_idx').on(t.targetType, t.targetId),
    index('audit_events_actor_idx').on(t.actorId, t.createdAt),
  ],
);
