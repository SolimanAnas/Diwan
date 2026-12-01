'use server';

import { schema } from '@workspace/db';
import { and, count, eq, gt, inArray } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { corpusReportSchema, REPORTS_PER_HOUR, socialReportSchema } from '@/lib/report-rules';
import { getViewer } from '@/lib/viewer';

export interface ReportState {
  status: 'idle' | 'sent' | 'duplicate' | 'error';
  message?: string;
  fieldErrors?: Partial<
    Record<'reason' | 'details' | 'suggestedCorrection' | 'referenceUrl', string>
  >;
}

async function targetExists(type: 'verse' | 'poem', id: string): Promise<boolean> {
  const db = getDb();
  if (type === 'poem') {
    const rows = await db
      .select({ id: schema.poems.id })
      .from(schema.poems)
      .where(and(eq(schema.poems.id, id), eq(schema.poems.isPublished, true)))
      .limit(1);
    return rows.length > 0;
  }
  const rows = await db
    .select({ id: schema.verses.id })
    .from(schema.verses)
    .innerJoin(schema.poems, eq(schema.poems.id, schema.verses.poemId))
    .where(and(eq(schema.verses.id, id), eq(schema.poems.isPublished, true)))
    .limit(1);
  return rows.length > 0;
}

/** File a report about a verse or poem. Signed-in readers only; rate-limited. */
export async function submitCorpusReport(
  _previous: ReportState,
  formData: FormData,
): Promise<ReportState> {
  const viewer = await getViewer();
  if (!viewer) {
    return { status: 'error', message: 'سجّل الدخول لترسل البلاغ.' };
  }

  const parsed = corpusReportSchema.safeParse({
    targetType: formData.get('targetType'),
    targetId: formData.get('targetId'),
    reason: formData.get('reason') ?? '',
    details: String(formData.get('details') ?? ''),
    suggestedCorrection: String(formData.get('suggestedCorrection') ?? ''),
    referenceUrl: String(formData.get('referenceUrl') ?? ''),
  });
  if (!parsed.success) {
    const fieldErrors: ReportState['fieldErrors'] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (
        (field === 'reason' ||
          field === 'details' ||
          field === 'suggestedCorrection' ||
          field === 'referenceUrl') &&
        !fieldErrors[field]
      ) {
        fieldErrors[field] = issue.message;
      }
    }
    if (Object.keys(fieldErrors).length === 0) {
      return { status: 'error', message: 'تعذّر قراءة البلاغ. أعد تحميل الصفحة وحاول مرة أخرى.' };
    }
    return { status: 'error', fieldErrors };
  }
  const input = parsed.data;

  if (!(await targetExists(input.targetType, input.targetId))) {
    return { status: 'error', message: 'لم نجد النص الذي تبلّغ عنه. ربما حُذف أو تغيّر.' };
  }

  const db = getDb();
  const { reports, auditEvents } = schema;

  const [recent] = await db
    .select({ value: count() })
    .from(reports)
    .where(
      and(
        eq(reports.reporterId, viewer.user.id),
        gt(reports.createdAt, new Date(Date.now() - 3_600_000)),
      ),
    );
  if ((recent?.value ?? 0) >= REPORTS_PER_HOUR) {
    return { status: 'error', message: 'أرسلت بلاغات كثيرة في ساعة واحدة. حاول بعد قليل.' };
  }

  const [existing] = await db
    .select({ id: reports.id })
    .from(reports)
    .where(
      and(
        eq(reports.reporterId, viewer.user.id),
        eq(reports.targetType, input.targetType),
        eq(reports.targetId, input.targetId),
        eq(reports.reason, input.reason),
        inArray(reports.status, ['open', 'reviewing']),
      ),
    )
    .limit(1);
  if (existing) {
    return { status: 'duplicate' };
  }

  await db.transaction(async (tx) => {
    const [report] = await tx
      .insert(reports)
      .values({
        reporterId: viewer.user.id,
        targetType: input.targetType,
        targetId: input.targetId,
        reason: input.reason,
        details: input.details,
        suggestedCorrection: input.suggestedCorrection,
        referenceUrl: input.referenceUrl,
      })
      .returning({ id: reports.id });
    await tx.insert(auditEvents).values({
      actorId: viewer.user.id,
      action: 'report.created',
      targetType: 'report',
      targetId: report!.id,
      metadata: { reason: input.reason, about: `${input.targetType}:${input.targetId}` },
    });
  });

  return { status: 'sent' };
}

/** Report a post or a profile. Signed-in readers only; shares the hourly limit. */
export async function submitSocialReport(
  _previous: ReportState,
  formData: FormData,
): Promise<ReportState> {
  const viewer = await getViewer();
  if (!viewer) return { status: 'error', message: 'سجّل الدخول لترسل البلاغ.' };

  const parsed = socialReportSchema.safeParse({
    targetType: formData.get('targetType'),
    targetId: formData.get('targetId'),
    reason: formData.get('reason') ?? '',
    details: String(formData.get('details') ?? ''),
  });
  if (!parsed.success) {
    const fieldErrors: ReportState['fieldErrors'] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if ((field === 'reason' || field === 'details') && !fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }
    return Object.keys(fieldErrors).length
      ? { status: 'error', fieldErrors }
      : { status: 'error', message: 'تعذّر قراءة البلاغ. أعد تحميل الصفحة وحاول مرة أخرى.' };
  }
  const input = parsed.data;
  const db = getDb();
  const { reports, auditEvents, posts, users } = schema;

  const exists =
    input.targetType === 'post'
      ? (await db.select({ id: posts.id }).from(posts).where(eq(posts.id, input.targetId)).limit(1))
          .length > 0
      : (await db.select({ id: users.id }).from(users).where(eq(users.id, input.targetId)).limit(1))
          .length > 0;
  if (!exists) return { status: 'error', message: 'لم نجد ما تبلّغ عنه.' };
  if (input.targetType === 'profile' && input.targetId === viewer.user.id) {
    return { status: 'error', message: 'لا يمكنك الإبلاغ عن حسابك.' };
  }

  const [recent] = await db
    .select({ value: count() })
    .from(reports)
    .where(
      and(
        eq(reports.reporterId, viewer.user.id),
        gt(reports.createdAt, new Date(Date.now() - 3_600_000)),
      ),
    );
  if ((recent?.value ?? 0) >= REPORTS_PER_HOUR) {
    return { status: 'error', message: 'أرسلت بلاغات كثيرة في ساعة واحدة. حاول بعد قليل.' };
  }

  const [existing] = await db
    .select({ id: reports.id })
    .from(reports)
    .where(
      and(
        eq(reports.reporterId, viewer.user.id),
        eq(reports.targetType, input.targetType),
        eq(reports.targetId, input.targetId),
        inArray(reports.status, ['open', 'reviewing']),
      ),
    )
    .limit(1);
  if (existing) return { status: 'duplicate' };

  await db.transaction(async (tx) => {
    const [report] = await tx
      .insert(reports)
      .values({
        reporterId: viewer.user.id,
        targetType: input.targetType,
        targetId: input.targetId,
        reason: input.reason,
        details: input.details,
      })
      .returning({ id: reports.id });
    await tx.insert(auditEvents).values({
      actorId: viewer.user.id,
      action: 'report.created',
      targetType: 'report',
      targetId: report!.id,
      metadata: { reason: input.reason, about: `${input.targetType}:${input.targetId}` },
    });
  });
  return { status: 'sent' };
}
