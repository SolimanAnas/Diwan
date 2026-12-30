import 'server-only';
import { schema } from '@workspace/db';
import { and, count, eq, gte, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { getDb } from './db';
import type { CleanImage } from './image-upload';
import { POST_IMAGES_PENDING_MAX } from './post-images';

const { postImages } = schema;

/** A picture uploaded for a post that was never published is deleted after this long. */
export const PENDING_IMAGE_MS = 86_400_000;

export const PENDING_IMAGE_PURGE_BATCH = 24;
type Tx = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];

/** Lock every requested image before changing a post. Expired drafts must be uploaded again. */
export async function lockUsableImages(
  tx: Tx,
  ids: string[],
  ownerId: string,
  postId?: string,
  now = Date.now(),
): Promise<boolean> {
  if (!ids.length) return true;
  const pending = and(
    isNull(postImages.postId),
    gte(postImages.createdAt, new Date(now - PENDING_IMAGE_MS)),
  );
  const rows = await tx
    .select({ id: postImages.id })
    .from(postImages)
    .where(
      and(
        inArray(postImages.id, ids),
        eq(postImages.ownerId, ownerId),
        postId ? or(pending, eq(postImages.postId, postId)) : pending,
      ),
    )
    .orderBy(postImages.id)
    .for('update');
  return rows.length === ids.length;
}

/** Retire at most one small batch; never wait for an image a publishing transaction holds. */
export async function purgePendingImages(now = Date.now()): Promise<number> {
  return getDb().transaction(async (tx) => {
    const expired = and(
      isNull(postImages.postId),
      lt(postImages.createdAt, new Date(now - PENDING_IMAGE_MS)),
    );
    const batch = await tx
      .select({ id: postImages.id })
      .from(postImages)
      .where(expired)
      .orderBy(postImages.createdAt, postImages.id)
      .limit(PENDING_IMAGE_PURGE_BATCH)
      .for('update', { skipLocked: true });
    if (!batch.length) return 0;
    const deleted = await tx
      .delete(postImages)
      .where(
        and(
          expired,
          inArray(
            postImages.id,
            batch.map((row) => row.id),
          ),
        ),
      )
      .returning({ id: postImages.id });
    return deleted.length;
  });
}

/**
 * Keep a picture until its post is published. Returns its id, or null when the reader already
 * holds as many unpublished pictures as they may. One reader's uploads are counted one at a
 * time, so sending many together does not get past the limit.
 */
export async function storePendingImage(
  ownerId: string,
  image: CleanImage,
): Promise<string | null> {
  // An upload retires only a bounded batch. Expired rows awaiting cleanup do not
  // consume the reader's active draft allowance.
  const now = Date.now();
  await purgePendingImages(now);
  return getDb().transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`post-images:${ownerId}`}, 0))`,
    );
    const [pending] = await tx
      .select({ value: count() })
      .from(postImages)
      .where(
        and(
          eq(postImages.ownerId, ownerId),
          isNull(postImages.postId),
          gte(postImages.createdAt, new Date(now - PENDING_IMAGE_MS)),
        ),
      );
    if ((pending?.value ?? 0) >= POST_IMAGES_PENDING_MAX) return null;
    const [row] = await tx
      .insert(postImages)
      .values({ ownerId, ...image })
      .returning({ id: postImages.id });
    return row!.id;
  });
}
