import { schema } from '@workspace/db';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { ACTION_LIMIT_MESSAGE, withinActionLimit } from '@/lib/action-limits';
import { getDb } from '@/lib/db';
import { isSameOrigin } from '@/lib/http';
import { readImageUpload } from '@/lib/image-upload';
import { getViewer } from '@/lib/viewer';

const { profileCovers, profiles } = schema;

const COVER_MAX_BYTES = 650_000;

function failure(message: string, status: number) {
  return NextResponse.json({ ok: false, message }, { status });
}

/**
 * POST /api/profile-cover — upload or replace the wide picture above the signed-in
 * reader's profile (resized by the browser before upload).
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return failure('طلب من مصدر غير معروف.', 403);
  const viewer = await getViewer();
  if (!viewer?.profile) return failure('سجّل الدخول أولًا.', 401);
  if (!(await withinActionLimit(viewer.user.id, 'cover'))) {
    return failure(ACTION_LIMIT_MESSAGE, 429);
  }

  const upload = await readImageUpload(request, COVER_MAX_BYTES);
  if (!upload.ok) return failure(upload.message, upload.status);
  const { image } = upload;

  const now = new Date();
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx
      .insert(profileCovers)
      .values({
        userId: viewer.user.id,
        mimeType: image.mimeType,
        data: image.data,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: profileCovers.userId,
        set: { mimeType: image.mimeType, data: image.data, updatedAt: now },
      });
    await tx
      .update(profiles)
      .set({ coverUpdatedAt: now })
      .where(eq(profiles.userId, viewer.user.id));
  });

  revalidatePath(`/u/${viewer.profile.handle}`);
  return NextResponse.json({
    ok: true,
    coverUrl: `/api/covers/${viewer.user.id}?v=${now.getTime()}`,
  });
}

/** DELETE /api/profile-cover — remove the picture above the signed-in reader's profile. */
export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) return failure('طلب من مصدر غير معروف.', 403);
  const viewer = await getViewer();
  if (!viewer?.profile) return failure('سجّل الدخول أولًا.', 401);

  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.delete(profileCovers).where(eq(profileCovers.userId, viewer.user.id));
    await tx
      .update(profiles)
      .set({ coverUpdatedAt: null })
      .where(eq(profiles.userId, viewer.user.id));
  });

  revalidatePath(`/u/${viewer.profile.handle}`);
  return NextResponse.json({ ok: true });
}
