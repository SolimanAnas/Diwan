'use server';

import { schema } from '@workspace/db';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getDb } from '@/lib/db';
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

const reportIntent = z.enum(['reviewing', 'resolved', 'dismissed']);

/** Move a report through review. Closing it (resolved or dismissed) requires a note. */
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

  const closing = intent.data !== 'reviewing';
  await getDb().transaction(async (tx) => {
    await tx
      .update(schema.reports)
      .set({
        status: intent.data,
        resolutionNote: note.data || null,
        resolvedBy: closing ? moderatorId : null,
        resolvedAt: closing ? new Date() : null,
      })
      .where(eq(schema.reports.id, id.data));
    await tx.insert(schema.auditEvents).values({
      actorId: moderatorId,
      action: `report.${intent.data}`,
      targetType: 'report',
      targetId: id.data,
      metadata: note.data ? { note: note.data } : {},
    });
  });
  revalidatePath('/moderation');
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
