'use server';

import { schema } from '@workspace/db';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { ATTRIBUTION_EVENTS } from '@/lib/moderation-attribution';
import { SUSPENSION_DAYS, type SuspensionDays } from '@/lib/suspension-rules';
import {
  liftSuspension,
  MODERATION_ERROR_MESSAGES,
  ModerationError,
  suspendUser,
  warnUser,
} from '@/lib/suspensions';
import { getViewer } from '@/lib/viewer';

export interface ModerationState {
  status: 'idle' | 'done' | 'error';
  message?: string;
}

const noteSchema = z
  .string()
  .transform((value) => value.trim())
  .pipe(z.string().max(1000, 'الملاحظة أطول من ١٠٠٠ حرف.'));

async function requireModeratorId(): Promise<string | null> {
  const viewer = await getViewer();
  return viewer && viewer.user.role !== 'user' ? viewer.user.id : null;
}

const reportIntent = z.enum([
  'reviewing',
  'resolved',
  'dismissed',
  // For reports about a post: act on the post and close the report in one step.
  'hide_post',
  'remove_post',
  'restore_post',
]);

const POST_ACTIONS = {
  hide_post: { state: 'hidden', action: 'hide' },
  remove_post: { state: 'removed', action: 'remove' },
  restore_post: { state: 'visible', action: 'restore' },
} as const;

/**
 * Move a report through review. Closing it (resolved, dismissed, or acting on
 * the reported post) requires a note, which goes to the audit log.
 */
export async function updateReport(
  _previous: ModerationState,
  formData: FormData,
): Promise<ModerationState> {
  const moderatorId = await requireModeratorId();
  if (!moderatorId) return { status: 'error', message: 'لا تملك صلاحية المراجعة.' };

  const id = z.uuid().safeParse(formData.get('id'));
  const intent = reportIntent.safeParse(formData.get('intent'));
  const note = noteSchema.safeParse(String(formData.get('note') ?? ''));
  if (!id.success || !intent.success) return { status: 'error', message: 'طلب غير صالح.' };
  if (!note.success) return { status: 'error', message: note.error.issues[0]?.message };
  if (intent.data !== 'reviewing' && note.data === '') {
    return { status: 'error', message: 'اكتب ما فعلته أو سبب الرفض قبل الإغلاق.' };
  }

  const db = getDb();
  const [report] = await db
    .select({ targetType: schema.reports.targetType, targetId: schema.reports.targetId })
    .from(schema.reports)
    .where(eq(schema.reports.id, id.data))
    .limit(1);
  if (!report) return { status: 'error', message: 'لم نجد البلاغ.' };

  const postAction =
    intent.data in POST_ACTIONS ? POST_ACTIONS[intent.data as keyof typeof POST_ACTIONS] : null;
  if (postAction && report.targetType !== 'post') {
    return { status: 'error', message: 'هذا الإجراء للمنشورات فقط.' };
  }
  const status =
    intent.data === 'reviewing'
      ? 'reviewing'
      : intent.data === 'dismissed'
        ? 'dismissed'
        : 'resolved';
  const closing = status !== 'reviewing';

  await db.transaction(async (tx) => {
    if (postAction) {
      await tx
        .update(schema.posts)
        .set({ moderationState: postAction.state })
        .where(eq(schema.posts.id, report.targetId));
      await tx.insert(schema.moderationActions).values({
        moderatorId,
        targetType: 'post',
        targetId: report.targetId,
        action: postAction.action,
        reason: note.data,
        reportId: id.data,
      });
    }
    await tx
      .update(schema.reports)
      .set({
        status,
        resolutionNote: note.data || null,
        resolvedBy: closing ? moderatorId : null,
        resolvedAt: closing ? new Date() : null,
      })
      .where(eq(schema.reports.id, id.data));
    await tx.insert(schema.auditEvents).values({
      actorId: moderatorId,
      action: postAction ? `post.${postAction.action}` : `report.${status}`,
      targetType: postAction ? 'post' : 'report',
      targetId: postAction ? report.targetId : id.data,
      metadata: { report: id.data, ...(note.data ? { note: note.data } : {}) },
    });
  });
  revalidatePath('/moderation');
  revalidatePath('/feed');
  return { status: 'done' };
}

const directPostIntent = z.enum([
  'hide_post',
  'restore_post',
  'correct_attribution',
  'withdraw_attribution_correction',
]);
const correctionKinds = ['verse', 'recitation', 'poem'] as const;

/** Admin-only direct controls. Keep author content and the existing report workflow unchanged. */
export async function moderatePostDirectly(formData: FormData): Promise<ModerationState> {
  const viewer = await getViewer();
  if (!viewer?.profile || viewer.user.role !== 'admin') {
    return { status: 'error', message: 'هذا الإجراء متاح للإدارة فقط.' };
  }
  const id = z.uuid().safeParse(formData.get('id'));
  const intent = directPostIntent.safeParse(formData.get('intent'));
  const note = noteSchema.safeParse(formData.get('note'));
  if (!id.success || !intent.success || !note.success || !note.data) {
    return { status: 'error', message: 'أدخل ملاحظة لا تتجاوز ١٠٠٠ حرف.' };
  }
  const postId = id.data;
  const text = note.data;
  const actorId = viewer.user.id;
  const { posts, moderationActions, auditEvents } = schema;

  try {
    const changed = await getDb().transaction(async (tx) => {
      if (
        intent.data === 'correct_attribution' ||
        intent.data === 'withdraw_attribution_correction'
      ) {
        const [post] = await tx
          .select({ id: posts.id })
          .from(posts)
          .where(
            and(
              eq(posts.id, postId),
              isNull(posts.deletedAt),
              eq(posts.moderationState, 'visible'),
              inArray(posts.kind, correctionKinds),
            ),
          )
          .for('update');
        if (!post) return false;
        const withdrawing = intent.data === 'withdraw_attribution_correction';
        if (withdrawing) {
          // The post row lock serializes correction changes. Do not withdraw a
          // newer note than the one the admin saw when opening the dialog.
          const [latest] = await tx
            .select({
              action: auditEvents.action,
              publicCorrection: sql<string | null>`${auditEvents.metadata} ->> 'publicCorrection'`,
            })
            .from(auditEvents)
            .where(
              and(
                eq(auditEvents.targetType, 'post'),
                eq(auditEvents.targetId, postId),
                inArray(auditEvents.action, [
                  ATTRIBUTION_EVENTS.correct,
                  ATTRIBUTION_EVENTS.withdraw,
                ]),
              ),
            )
            .orderBy(desc(auditEvents.id))
            .limit(1);
          const shownCorrection = formData.get('shownCorrection');
          if (
            latest?.action !== ATTRIBUTION_EVENTS.correct ||
            typeof shownCorrection !== 'string' ||
            !shownCorrection ||
            latest.publicCorrection !== shownCorrection
          )
            return false;
        }
        await tx.insert(auditEvents).values({
          actorId,
          targetType: 'post',
          targetId: postId,
          action: withdrawing ? ATTRIBUTION_EVENTS.withdraw : ATTRIBUTION_EVENTS.correct,
          metadata: withdrawing ? { note: text } : { publicCorrection: text },
        });
        return true;
      }
      const hiding = intent.data === 'hide_post';
      const action = hiding ? 'hide' : 'restore';
      const [post] = await tx
        .update(posts)
        .set({ moderationState: hiding ? 'hidden' : 'visible' })
        .where(
          and(
            eq(posts.id, postId),
            isNull(posts.deletedAt),
            eq(posts.moderationState, hiding ? 'visible' : 'hidden'),
          ),
        )
        .returning({ id: posts.id });
      if (!post) return false;
      await tx.insert(moderationActions).values({
        moderatorId: actorId,
        targetType: 'post',
        targetId: postId,
        action,
        reason: text,
      });
      await tx.insert(auditEvents).values({
        actorId,
        action: `post.${action}`,
        targetType: 'post',
        targetId: postId,
        metadata: { note: text, via: 'direct' },
      });
      return true;
    });
    if (!changed)
      return { status: 'error', message: 'تغيّرت حالة المنشور، أو لم يعد الإجراء متاحًا.' };
  } catch {
    return { status: 'error', message: 'تعذّر حفظ الإجراء. حاول مرة أخرى.' };
  }
  revalidatePath('/feed');
  revalidatePath('/moderation');
  revalidatePath(`/posts/${postId}`);
  return { status: 'done' };
}

const takedownIntent = z.enum(['reviewing', 'actioned', 'rejected']);

/** Move a takedown request through review. Closing it requires a note. */
export async function updateTakedown(
  _previous: ModerationState,
  formData: FormData,
): Promise<ModerationState> {
  const moderatorId = await requireModeratorId();
  if (!moderatorId) return { status: 'error', message: 'لا تملك صلاحية المراجعة.' };

  const id = z.uuid().safeParse(formData.get('id'));
  const intent = takedownIntent.safeParse(formData.get('intent'));
  const note = noteSchema.safeParse(String(formData.get('note') ?? ''));
  if (!id.success || !intent.success) return { status: 'error', message: 'طلب غير صالح.' };
  if (!note.success) return { status: 'error', message: note.error.issues[0]?.message };
  if (intent.data !== 'reviewing' && note.data === '') {
    return { status: 'error', message: 'اكتب ما فعلته أو سبب الرفض قبل الإغلاق.' };
  }

  const closing = intent.data !== 'reviewing';
  await getDb().transaction(async (tx) => {
    await tx
      .update(schema.takedownRequests)
      .set({
        status: intent.data,
        notes: note.data || null,
        handledBy: moderatorId,
        resolvedAt: closing ? new Date() : null,
      })
      .where(eq(schema.takedownRequests.id, id.data));
    await tx.insert(schema.auditEvents).values({
      actorId: moderatorId,
      action: `takedown.${intent.data}`,
      targetType: 'takedown_request',
      targetId: id.data,
      metadata: note.data ? { note: note.data } : {},
    });
  });
  revalidatePath('/moderation');
  return { status: 'done' };
}

const readerIntent = z.enum(['warn', 'suspend', 'unsuspend']);

/**
 * Act on the reader behind a report: warn, bar from publishing for a fixed time, or lift that.
 * Every step needs a note (the reader sees it), and is logged for the admins.
 */
export async function moderateReader(
  _previous: ModerationState,
  formData: FormData,
): Promise<ModerationState> {
  const moderatorId = await requireModeratorId();
  if (!moderatorId) return { status: 'error', message: 'لا تملك صلاحية المراجعة.' };

  const userId = z.string().min(1).max(100).safeParse(formData.get('userId'));
  const reportId = z.uuid().safeParse(formData.get('reportId'));
  const intent = readerIntent.safeParse(formData.get('intent'));
  const note = noteSchema.safeParse(String(formData.get('note') ?? ''));
  const days = Number(formData.get('days'));
  if (!userId.success || !intent.success) return { status: 'error', message: 'طلب غير صالح.' };
  if (!note.success) return { status: 'error', message: note.error.issues[0]?.message };
  if (note.data === '') return { status: 'error', message: 'اكتب السبب؛ سيصل إلى القارئ.' };
  if (intent.data === 'suspend' && !(SUSPENSION_DAYS as readonly number[]).includes(days)) {
    return { status: 'error', message: 'اختر مدة الإيقاف.' };
  }

  const base = {
    moderatorId,
    userId: userId.data,
    note: note.data,
    reportId: reportId.success ? reportId.data : null,
  };
  try {
    if (intent.data === 'warn') await warnUser(base);
    else if (intent.data === 'suspend')
      await suspendUser({ ...base, days: days as SuspensionDays });
    else await liftSuspension(base);
  } catch (error) {
    if (error instanceof ModerationError) {
      return { status: 'error', message: MODERATION_ERROR_MESSAGES[error.code] };
    }
    throw error;
  }
  revalidatePath('/moderation');
  return { status: 'done' };
}
