'use server';

import { normalizeForSearch } from '@workspace/arabic';
import { schema } from '@workspace/db';
import { getLibrary } from '@workspace/db/library';
import { compareLibrary } from '@workspace/db/library-check';
import { and, asc, desc, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import { revalidatePath, updateTag } from 'next/cache';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { formatInteger } from '@/lib/format';
import { WITHDRAWN_TAG } from '@/lib/library-tags';
import {
  ATTRIBUTION_EVENTS,
  parseAttributionSource,
  PURGE_CONFIRMATION,
  REDACTED_EVENT,
} from '@/lib/moderation-attribution';
import { notifyInTransaction } from '@/lib/notifications';
import { SUSPENSION_DAYS, type SuspensionDays } from '@/lib/suspension-rules';
import {
  liftSuspension,
  MODERATION_ERROR_MESSAGES,
  ModerationError,
  suspendUser,
  warnUser,
} from '@/lib/suspensions';
import { getViewer } from '@/lib/viewer';
import { getAudioStorage } from '@/lib/voice';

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

/** Find all server-held sources for the complete published quotation, without changing it. */
export async function searchPostAttributionSources(postId: string) {
  const viewer = await getViewer();
  if (!viewer?.profile || viewer.user.role !== 'admin' || !z.uuid().safeParse(postId).success)
    return [];

  const db = getDb();
  const { posts, verses, poems, poets } = schema;
  const [post] = await db
    .select({ lines: posts.poetryLines, sadr: verses.sadr, ajuz: verses.ajuz })
    .from(posts)
    .leftJoin(verses, eq(posts.verseId, verses.id))
    .where(
      and(
        eq(posts.id, postId),
        isNull(posts.deletedAt),
        eq(posts.moderationState, 'visible'),
        inArray(posts.kind, ['verse', 'recitation']),
      ),
    )
    .limit(1);
  const line = post?.lines?.length === 1 ? post.lines[0] : !post?.lines && post?.sadr ? post : null;
  const text = line ? normalizeForSearch([line.sadr, line.ajuz].filter(Boolean).join(' ')) : '';
  if (!text) return [];
  return db
    .selectDistinctOn([poems.id], {
      id: verses.id,
      poet: poets.nameAr,
      title: poems.titleAr,
      sadr: verses.sadr,
      ajuz: verses.ajuz,
    })
    .from(verses)
    .innerJoin(poems, eq(poems.id, verses.poemId))
    .leftJoin(poets, eq(poems.poetId, poets.id))
    .where(
      and(
        eq(verses.textNorm, text),
        eq(poems.isPublished, true),
        ne(poems.verificationStatus, 'rejected'),
        ne(poems.rightsStatus, 'takedown'),
      ),
    )
    .orderBy(asc(poems.id), asc(verses.position))
    .limit(40);
}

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
  const rawSource = String(formData.get('sourceLink') ?? '').trim();
  const source =
    intent.data === 'correct_attribution' && rawSource ? parseAttributionSource(rawSource) : null;
  if (intent.data === 'correct_attribution' && rawSource && !source)
    return { status: 'error', message: 'ألصق رابط بيت من مكتبة ديوان.' };
  const postId = id.data;
  const text = note.data;
  const actorId = viewer.user.id;
  const { posts, moderationActions, auditEvents, verses, poems } = schema;

  try {
    const changed = await getDb().transaction(async (tx) => {
      if (
        intent.data === 'correct_attribution' ||
        intent.data === 'withdraw_attribution_correction'
      ) {
        const [post] = await tx
          .select({
            id: posts.id,
            kind: posts.kind,
            lines: posts.poetryLines,
            verseId: posts.verseId,
          })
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
        let sourceVerseId: string | undefined;
        if (source) {
          if (post.kind !== 'verse' && post.kind !== 'recitation') return 'different_source';
          const [candidate] = await tx
            .select({ id: verses.id, sadr: verses.sadr, ajuz: verses.ajuz })
            .from(verses)
            .innerJoin(poems, eq(poems.id, verses.poemId))
            .where(
              and(
                'verseId' in source && source.verseId
                  ? eq(verses.id, source.verseId)
                  : and(eq(poems.slug, source.poemSlug!), eq(verses.position, source.position!)),
                eq(poems.isPublished, true),
                ne(poems.verificationStatus, 'rejected'),
                ne(poems.rightsStatus, 'takedown'),
              ),
            )
            .limit(1);
          const [previous] =
            !post.lines && post.verseId
              ? await tx
                  .select({ sadr: verses.sadr, ajuz: verses.ajuz })
                  .from(verses)
                  .where(eq(verses.id, post.verseId))
                  .limit(1)
              : [];
          const original = post.lines?.length === 1 ? post.lines[0] : previous;
          const key = (line: { sadr: string; ajuz?: string | null }) =>
            normalizeForSearch([line.sadr, line.ajuz].filter(Boolean).join(' '));
          if (!candidate) return 'missing_source';
          if (!original || !key(original) || key(original) !== key(candidate))
            return 'different_source';
          sourceVerseId = candidate.id;
        }
        const withdrawing = intent.data === 'withdraw_attribution_correction';
        if (withdrawing) {
          // The post row lock serializes correction changes. Do not withdraw a
          // newer note than the one the admin saw when opening the dialog.
          const [latest] = await tx
            .select({
              action: auditEvents.action,
              publicCorrection: sql<string | null>`${auditEvents.metadata} ->> 'publicCorrection'`,
              sourceVerseId: sql<string | null>`${auditEvents.metadata} ->> 'sourceVerseId'`,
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
          const shownCorrection = String(formData.get('shownCorrection') ?? '');
          const shownSource = String(formData.get('shownSource') ?? '');
          if (
            latest?.action !== ATTRIBUTION_EVENTS.correct ||
            (!shownCorrection && !shownSource) ||
            (latest.publicCorrection ?? '') !== shownCorrection ||
            (latest.sourceVerseId ?? '') !== shownSource
          )
            return false;
        }
        await tx.insert(auditEvents).values({
          actorId,
          targetType: 'post',
          targetId: postId,
          action: withdrawing ? ATTRIBUTION_EVENTS.withdraw : ATTRIBUTION_EVENTS.correct,
          metadata: withdrawing
            ? { note: text }
            : sourceVerseId
              ? { note: text, sourceVerseId }
              : { publicCorrection: text },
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
            hiding
              ? eq(posts.moderationState, 'visible')
              : inArray(posts.moderationState, ['hidden', 'removed']),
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
    if (changed === 'missing_source')
      return { status: 'error', message: 'لم نجد هذا البيت في المكتبة المتاحة على الموقع.' };
    if (changed === 'different_source')
      return { status: 'error', message: 'نصّ البيت في الرابط لا يطابق نصّ المنشور.' };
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

const contentIntent = z.enum(['remove_post', 'redact_post', 'purge_post']);

type Tx = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];
type ModerationNotice = NonNullable<
  NonNullable<(typeof schema.notifications.$inferInsert)['data']>['moderation']
>;

/** Tell the author what the team did, inside the transaction that did it. */
async function notifyAuthor(
  tx: Tx,
  authorId: string,
  moderation: ModerationNotice,
  postId?: string,
): Promise<void> {
  await notifyInTransaction(tx, [
    { recipientId: authorId, actorId: null, kind: 'moderation', postId, data: { moderation } },
  ]);
}

/** A permanent deletion stopped because the post's recording could not be removed. */
class RecordingNotRemoved extends Error {
  constructor(cause: unknown) {
    super('Recording not removed', { cause });
  }
}

/**
 * Admin-only actions on a post's content, each with a required reason, an audit entry and
 * a notice to the author from the team:
 * - remove: taken down for breaking the rules; restorable from the review page.
 * - redact: chosen pictures and/or the caption taken out, the rest kept. The post then
 *   says «عدّلته إدارة ديوان», and a removed caption is kept in the private audit log. Staff
 *   never rewrite a reader's words: they can only take parts away.
 * - purge: permanent, for legal reasons (a takedown, unlawful content). Text, pictures,
 *   poll and recording are erased, and the row stays as an empty, invisible placeholder so
 *   replies keep their thread. Nothing of the content is kept. If the recording cannot be
 *   removed, nothing changes and the author is not notified.
 */
export async function moderatePostContent(formData: FormData): Promise<ModerationState> {
  const viewer = await getViewer();
  if (!viewer?.profile || viewer.user.role !== 'admin') {
    return { status: 'error', message: 'هذا الإجراء متاح للإدارة فقط.' };
  }
  const id = z.uuid().safeParse(formData.get('id'));
  const intent = contentIntent.safeParse(formData.get('intent'));
  const note = noteSchema.safeParse(String(formData.get('note') ?? ''));
  if (!id.success || !intent.success) return { status: 'error', message: 'طلب غير صالح.' };
  if (!note.success || !note.data) {
    return { status: 'error', message: 'أدخل سببًا لا يتجاوز ١٠٠٠ حرف.' };
  }
  const imageIds = formData
    .getAll('removeImageId')
    .map(String)
    .filter((value) => z.uuid().safeParse(value).success);
  const removeText = formData.get('removeText') === '1';
  if (intent.data === 'redact_post' && imageIds.length === 0 && !removeText) {
    return { status: 'error', message: 'اختر ما تريد حذفه: صورة أو أكثر، أو النص.' };
  }
  if (
    intent.data === 'purge_post' &&
    String(formData.get('confirm') ?? '').trim() !== PURGE_CONFIRMATION
  ) {
    return { status: 'error', message: `اكتب «${PURGE_CONFIRMATION}» للتأكيد.` };
  }

  const postId = id.data;
  const reason = note.data;
  const actorId = viewer.user.id;
  const db = getDb();
  const { posts, postImages, polls, reposts, moderationActions, auditEvents, audioAssets } = schema;

  type Outcome = { ok: false; message: string } | { ok: true };
  const gone: Outcome = { ok: false, message: 'تغيّرت حالة المنشور، أو لم يعد الإجراء متاحًا.' };

  let outcome: Outcome;
  try {
    outcome = await db.transaction(async (tx): Promise<Outcome> => {
      const [post] = await tx
        .select({
          authorId: posts.authorId,
          kind: posts.kind,
          body: posts.body,
          poetryLines: posts.poetryLines,
          verseId: posts.verseId,
          poemId: posts.poemId,
          audioAssetId: posts.audioAssetId,
          moderationState: posts.moderationState,
        })
        .from(posts)
        .where(and(eq(posts.id, postId), isNull(posts.deletedAt)))
        .for('update');
      if (!post) return gone;

      if (intent.data === 'remove_post') {
        if (post.moderationState === 'removed') return gone;
        await tx.update(posts).set({ moderationState: 'removed' }).where(eq(posts.id, postId));
        await tx.insert(moderationActions).values({
          moderatorId: actorId,
          targetType: 'post',
          targetId: postId,
          action: 'remove',
          reason,
        });
        await tx.insert(auditEvents).values({
          actorId,
          action: 'post.remove',
          targetType: 'post',
          targetId: postId,
          metadata: { note: reason, via: 'direct' },
        });
        await notifyAuthor(tx, post.authorId, { action: 'remove_post', note: reason });
        return { ok: true };
      }

      if (intent.data === 'redact_post') {
        if (post.moderationState !== 'visible') return gone;
        const removed: ('image' | 'text')[] = [];
        if (removeText && post.body) {
          // A post must keep something of its own: a thought is all text, so it is
          // hidden or removed instead.
          if (
            post.kind === 'thought' ||
            !(post.poetryLines || post.verseId || post.poemId || post.audioAssetId)
          ) {
            return { ok: false, message: 'النص هو كل المنشور. أخفِه أو أزِله بدلًا من ذلك.' };
          }
          await tx.update(posts).set({ body: null }).where(eq(posts.id, postId));
          removed.push('text');
        }
        if (imageIds.length > 0) {
          const deleted = await tx
            .delete(postImages)
            .where(and(eq(postImages.postId, postId), inArray(postImages.id, imageIds)))
            .returning({ id: postImages.id });
          if (deleted.length > 0) removed.push('image');
        }
        if (removed.length === 0) {
          return { ok: false, message: 'لا يوجد في المنشور ما اخترت حذفه.' };
        }
        await tx.insert(auditEvents).values({
          actorId,
          action: REDACTED_EVENT,
          targetType: 'post',
          targetId: postId,
          metadata: {
            note: reason,
            removed,
            ...(removed.includes('text') ? { originalBody: post.body } : {}),
          },
        });
        await notifyAuthor(
          tx,
          post.authorId,
          { action: 'redact_post', note: reason, removed },
          postId,
        );
        return { ok: true };
      }

      // Permanent deletion: an empty placeholder that satisfies every post rule.
      await tx
        .update(posts)
        .set({
          kind: 'thought',
          attribution: 'original',
          body: '',
          poetryLines: null,
          verseId: null,
          poemId: null,
          audioAssetId: null,
          claimedPoet: null,
          quotedPostId: null,
          matchScore: null,
          matcherVersion: null,
          moderationState: 'removed',
          deletedAt: new Date(),
        })
        .where(eq(posts.id, postId));
      await tx.delete(postImages).where(eq(postImages.postId, postId));
      await tx.delete(polls).where(eq(polls.postId, postId));
      await tx.delete(reposts).where(eq(reposts.postId, postId));
      await tx.insert(moderationActions).values({
        moderatorId: actorId,
        targetType: 'post',
        targetId: postId,
        action: 'remove',
        reason,
      });
      await tx.insert(auditEvents).values({
        actorId,
        action: 'post.purged',
        targetType: 'post',
        targetId: postId,
        metadata: { note: reason },
      });
      await notifyAuthor(tx, post.authorId, { action: 'purge_post', note: reason });
      const [audio] = post.audioAssetId
        ? await tx
            .update(audioAssets)
            .set({ status: 'deleted', deletedAt: new Date() })
            .where(and(eq(audioAssets.id, post.audioAssetId), isNull(audioAssets.deletedAt)))
            .returning({ storageKey: audioAssets.storageKey })
        : [];
      // The recording goes last, still inside the transaction: if it cannot be removed,
      // nothing is erased and the author is not told their post was deleted.
      if (audio) {
        try {
          await getAudioStorage().delete(audio.storageKey);
        } catch (error) {
          throw new RecordingNotRemoved(error);
        }
      }
      return { ok: true };
    });
  } catch (error) {
    if (error instanceof RecordingNotRemoved) {
      console.error('purge: recording not removed', error.cause);
      return {
        status: 'error',
        message: 'تعذّر حذف التسجيل الصوتي، فلم يُحذف المنشور ولم يُبلَّغ صاحبه. حاول مرة أخرى.',
      };
    }
    console.error('moderatePostContent failed', error);
    return { status: 'error', message: 'تعذّر حفظ الإجراء. حاول مرة أخرى.' };
  }
  if (!outcome.ok) return { status: 'error', message: outcome.message };
  revalidatePath('/feed');
  revalidatePath('/moderation');
  revalidatePath(`/posts/${postId}`);
  return { status: 'done' };
}

/**
 * Admins: hide the poems withdrawn in the database (or show them again) from the next visit, and
 * check that the poems shipped with the site are the ones the database holds.
 */
export async function refreshLibrary(): Promise<ModerationState> {
  const viewer = await getViewer();
  if (!viewer?.profile || viewer.user.role !== 'admin') {
    return { status: 'error', message: 'هذا الإجراء متاح للإدارة فقط.' };
  }
  let comparison;
  try {
    comparison = await compareLibrary(getDb(), getLibrary());
  } catch (error) {
    // The stored list of published poems stays: without the database there is no new one.
    console.error('refreshLibrary failed', error);
    return { status: 'error', message: 'تعذّر الوصول إلى قاعدة البيانات، فبقيت المكتبة كما هي.' };
  }
  updateTag(WITHDRAWN_TAG);
  const { differences, withdrawn } = comparison;
  const hidden = withdrawn.length > 0 ? ` القصائد المحجوبة: ${withdrawn.join('، ')}.` : '';
  if (differences.length > 0) {
    const shown = differences.slice(0, 5).join('؛ ');
    return {
      status: 'error',
      message: `حُدّثت المكتبة، لكن ملفاتها تخالف قاعدة البيانات في ${formatInteger(differences.length)} موضعًا: ${shown}.${hidden}`,
    };
  }
  return { status: 'done', message: `حُدّثت المكتبة، ونصوصها مطابقة لقاعدة البيانات.${hidden}` };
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
