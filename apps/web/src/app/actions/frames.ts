'use server';

import { revalidatePath } from 'next/cache';
import { setWornFrame } from '@/lib/frames-server';
import { isFrameKey } from '@/lib/frames';
import { getViewer } from '@/lib/viewer';

/** Wear an earned frame, or take it off (`null`). */
export async function wearFrame(frameKey: string | null): Promise<{ ok: boolean }> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { ok: false };
  if (frameKey !== null && !isFrameKey(frameKey)) return { ok: false };
  const ok = await setWornFrame(viewer.user.id, frameKey);
  if (ok) {
    revalidatePath(`/u/${viewer.profile.handle}`);
    revalidatePath('/badges');
  }
  return { ok };
}
