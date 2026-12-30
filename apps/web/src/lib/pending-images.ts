import 'server-only';
import { schema } from '@workspace/db';
import { and, count, eq, isNull, lt, sql } from 'drizzle-orm';
import { getDb } from './db';
import { POST_IMAGES_PENDING_MAX, type PostImageType } from './post-images';

const { postImages } = schema;

/** A picture uploaded for a post that was never published is deleted after this long. */
export const PENDING_IMAGE_MS = 86_400_000;

/** Delete every reader's pictures that no post was published with in time. */
export async function purgePendingImages(now = Date.now()): Promise<number> {
  const deleted = await getDb()
    .delete(postImages)
    .where(
      and(isNull(postImages.postId), lt(postImages.createdAt, new Date(now - PENDING_IMAGE_MS))),
    )
    .returning({ id: postImages.id });
  return deleted.length;
}

/**
 * Keep a picture until its post is published. Returns its id, or null when the reader already
 * holds as many unpublished pictures as they may. One reader's uploads are counted one at a
 * time, so sending many together does not get past the limit.
 */
export async function storePendingImage(
  ownerId: string,
  image: { mimeType: PostImageType; width: number; height: number; data: Buffer },
): Promise<string | null> {
  // Uploads clear out what was left behind, so it needs no schedule of its own.
  await purgePendingImages();
  return getDb().transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`post-images:${ownerId}`}, 0))`,
    );
    const [pending] = await tx
      .select({ value: count() })
      .from(postImages)
      .where(and(eq(postImages.ownerId, ownerId), isNull(postImages.postId)));
    if ((pending?.value ?? 0) >= POST_IMAGES_PENDING_MAX) return null;
    const [row] = await tx
      .insert(postImages)
      .values({ ownerId, ...image })
      .returning({ id: postImages.id });
    return row!.id;
  });
}
