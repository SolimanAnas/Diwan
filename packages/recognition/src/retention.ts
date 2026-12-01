import { schema, type Database } from '@workspace/db';
import { and, inArray, isNull, lte } from 'drizzle-orm';
import { AUDIO_RETENTION_DAYS } from './policy';
import type { AudioStorage } from './storage';

const { audioAssets } = schema;

export { AUDIO_RETENTION_DAYS };

export function retentionDeadline(from: Date): Date {
  return new Date(from.getTime() + AUDIO_RETENTION_DAYS * 86_400_000);
}

/**
 * Delete the files, then mark the rows deleted. The rows stay (without audio)
 * so turn history and transcripts keep making sense.
 */
export async function deleteAudio(
  db: Database,
  storage: AudioStorage,
  assets: readonly { id: string; storageKey: string }[],
  now = new Date(),
): Promise<number> {
  if (assets.length === 0) return 0;
  for (const asset of assets) await storage.delete(asset.storageKey);
  await db
    .update(audioAssets)
    .set({ status: 'deleted', deletedAt: now })
    .where(
      and(
        inArray(
          audioAssets.id,
          assets.map((asset) => asset.id),
        ),
        isNull(audioAssets.deletedAt),
      ),
    );
  return assets.length;
}

/** Delete every recording past its retention date. Returns how many were removed. */
export async function purgeExpiredAudio(
  db: Database,
  storage: AudioStorage,
  now = new Date(),
  batchSize = 200,
): Promise<number> {
  let total = 0;
  for (;;) {
    const due = await db
      .select({ id: audioAssets.id, storageKey: audioAssets.storageKey })
      .from(audioAssets)
      .where(and(isNull(audioAssets.deletedAt), lte(audioAssets.deleteAfter, now)))
      .limit(batchSize);
    total += await deleteAudio(db, storage, due, now);
    if (due.length < batchSize) return total;
  }
}
