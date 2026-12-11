import 'server-only';
import { schema } from '@workspace/db';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import { getDb } from './db';
import { notifyInTransaction } from './notifications';
import type { SuspensionDays } from './suspension-rules';

const { userSuspensions, moderationActions, auditEvents, users } = schema;

export class ModerationError extends Error {
  constructor(public readonly code: 'not_found' | 'protected' | 'not_suspended') {
    super(code);
  }
}

export const MODERATION_ERROR_MESSAGES: Record<ModerationError['code'], string> = {
  not_found: 'لم نجد هذا القارئ.',
  protected: 'لا يُتخذ هذا الإجراء بحق فريق المراجعة.',
  not_suspended: 'ليس على هذا القارئ إيقاف قائم.',
};

/** The suspension that is in force for this reader right now, if any. */
export async function activeSuspension(userId: string, now: Date = new Date()) {
  const [row] = await getDb()
    .select({ until: userSuspensions.until, reason: userSuspensions.reason })
    .from(userSuspensions)
    .where(
      and(
        eq(userSuspensions.userId, userId),
        gt(userSuspensions.until, now),
        isNull(userSuspensions.liftedAt),
      ),
    )
    .orderBy(desc(userSuspensions.until))
    .limit(1);
  return row ?? null;
}

type Action = 'warn' | 'suspend' | 'unsuspend';

interface Input {
  moderatorId: string;
  userId: string;
  note: string;
  reportId?: string | null;
}

/** Only ordinary readers can be warned or suspended; the team answers to the admins. */
async function ordinaryReader(
  tx: Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0],
  userId: string,
) {
  const [row] = await tx
    .select({ role: users.role })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!row) throw new ModerationError('not_found');
  if (row.role !== 'user') throw new ModerationError('protected');
}

async function record(
  tx: Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0],
  input: Input,
  action: Action,
  until: Date | null,
) {
  await tx.insert(moderationActions).values({
    moderatorId: input.moderatorId,
    targetType: 'profile',
    targetId: input.userId,
    action,
    reason: input.note,
    reportId: input.reportId ?? null,
  });
  await tx.insert(auditEvents).values({
    actorId: input.moderatorId,
    action: `user.${action}`,
    targetType: 'user',
    targetId: input.userId,
    metadata: { note: input.note, ...(until ? { until: until.toISOString() } : {}) },
  });
  // The reader hears from "the team", never from the individual moderator.
  await notifyInTransaction(tx, [
    {
      recipientId: input.userId,
      actorId: null,
      kind: 'moderation',
      data: {
        moderation: {
          action,
          ...(until ? { until: until.toISOString() } : {}),
          note: input.note,
        },
      },
    },
  ]);
}

/** A formal warning: recorded and sent to the reader, with no restriction. */
export async function warnUser(input: Input): Promise<void> {
  await getDb().transaction(async (tx) => {
    await ordinaryReader(tx, input.userId);
    await record(tx, input, 'warn', null);
  });
}

/** Bar a reader from publishing for a fixed time. A new one replaces any earlier one. */
export async function suspendUser(
  input: Input & { days: SuspensionDays },
  now: Date = new Date(),
): Promise<Date> {
  const until = new Date(now.getTime() + input.days * 86_400_000);
  await getDb().transaction(async (tx) => {
    await ordinaryReader(tx, input.userId);
    await tx
      .update(userSuspensions)
      .set({ liftedAt: now })
      .where(
        and(
          eq(userSuspensions.userId, input.userId),
          gt(userSuspensions.until, now),
          isNull(userSuspensions.liftedAt),
        ),
      );
    await tx.insert(userSuspensions).values({
      userId: input.userId,
      moderatorId: input.moderatorId,
      reason: input.note,
      reportId: input.reportId ?? null,
      until,
    });
    await record(tx, input, 'suspend', until);
  });
  return until;
}

/** End a suspension early. */
export async function liftSuspension(input: Input, now: Date = new Date()): Promise<void> {
  await getDb().transaction(async (tx) => {
    const lifted = await tx
      .update(userSuspensions)
      .set({ liftedAt: now })
      .where(
        and(
          eq(userSuspensions.userId, input.userId),
          gt(userSuspensions.until, now),
          isNull(userSuspensions.liftedAt),
        ),
      )
      .returning({ id: userSuspensions.id });
    if (lifted.length === 0) throw new ModerationError('not_suspended');
    await record(tx, input, 'unsuspend', null);
  });
}
