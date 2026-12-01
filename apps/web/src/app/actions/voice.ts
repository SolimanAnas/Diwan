'use server';

import { schema } from '@workspace/db';
import { deleteAudio } from '@workspace/recognition/retention';
import { and, eq, isNull } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { getDb } from '@/lib/db';
import { getViewer } from '@/lib/viewer';
import { activeRecordingConsent, getAudioStorage, recordingPolicyVersion } from '@/lib/voice';

const { audioAssets, consents } = schema;

export interface VoiceActionResult {
  ok: boolean;
  message?: string;
}

/** Agree to the current recording terms (shown in the consent dialog). */
export async function grantRecordingConsent(): Promise<VoiceActionResult> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { ok: false, message: 'سجّل الدخول أولًا.' };
  if (!(await activeRecordingConsent(viewer.user.id))) {
    await getDb().insert(consents).values({
      userId: viewer.user.id,
      kind: 'audio_recording',
      policyVersion: recordingPolicyVersion(),
    });
  }
  revalidatePath('/settings');
  return { ok: true };
}

/** Withdraw consent: no new recordings. Existing ones stay until deleted or expired. */
export async function revokeRecordingConsent(): Promise<VoiceActionResult> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { ok: false, message: 'سجّل الدخول أولًا.' };
  await getDb()
    .update(consents)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(consents.userId, viewer.user.id),
        eq(consents.kind, 'audio_recording'),
        isNull(consents.revokedAt),
      ),
    );
  revalidatePath('/settings');
  return { ok: true, message: 'سحبتَ موافقتك. لن نسجّل صوتك حتى توافق من جديد.' };
}

/** Delete every recording the viewer has made. Transcripts and duel results remain. */
export async function deleteMyRecordings(): Promise<VoiceActionResult> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { ok: false, message: 'سجّل الدخول أولًا.' };
  const db = getDb();
  const mine = await db
    .select({ id: audioAssets.id, storageKey: audioAssets.storageKey })
    .from(audioAssets)
    .where(and(eq(audioAssets.ownerId, viewer.user.id), isNull(audioAssets.deletedAt)));
  const removed = await deleteAudio(db, getAudioStorage(), mine);
  revalidatePath('/settings');
  return {
    ok: true,
    message: removed === 0 ? 'لا توجد تسجيلات لحذفها.' : 'حُذفت تسجيلاتك.',
  };
}
