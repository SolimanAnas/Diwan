'use server';

import { schema } from '@workspace/db';
import { deleteAudio } from '@workspace/recognition/retention';
import { and, eq, isNull } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { getDb } from '@/lib/db';
import { getViewer } from '@/lib/viewer';
import { getAudioStorage, grantConsent, revokeConsent } from '@/lib/voice';

const { audioAssets } = schema;

export interface VoiceActionResult {
  ok: boolean;
  message?: string;
}

/** Agree to the current recording terms (shown in the consent dialog). */
export async function grantRecordingConsent(): Promise<VoiceActionResult> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { ok: false, message: 'سجّل الدخول أولًا.' };
  await grantConsent(viewer.user.id, 'audio_recording');
  revalidatePath('/settings');
  return { ok: true };
}

/**
 * Agree to record for publishing: recording terms plus public sharing (others
 * may hear recordings attached to published posts and public recaps).
 */
export async function grantPublishingConsent(): Promise<VoiceActionResult> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { ok: false, message: 'سجّل الدخول أولًا.' };
  await grantConsent(viewer.user.id, 'audio_recording');
  await grantConsent(viewer.user.id, 'audio_public_sharing');
  revalidatePath('/settings');
  return { ok: true };
}

/** Withdraw consent: no new recordings. Existing ones stay until deleted or expired. */
export async function revokeRecordingConsent(): Promise<VoiceActionResult> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { ok: false, message: 'سجّل الدخول أولًا.' };
  await revokeConsent(viewer.user.id, 'audio_recording');
  revalidatePath('/settings');
  return { ok: true, message: 'سحبتَ موافقتك. لن نسجّل صوتك حتى توافق من جديد.' };
}

/**
 * Withdraw public sharing: from now on nobody else can play the viewer's
 * published recordings (posts, replies, recaps). Their text stays.
 */
export async function revokePublicSharingConsent(): Promise<VoiceActionResult> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { ok: false, message: 'سجّل الدخول أولًا.' };
  await revokeConsent(viewer.user.id, 'audio_public_sharing');
  revalidatePath('/settings');
  revalidatePath('/feed');
  return {
    ok: true,
    message: 'لم يعد أحد غيرك يستطيع سماع تسجيلاتك المنشورة. تبقى نصوص منشوراتك كما هي.',
  };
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
