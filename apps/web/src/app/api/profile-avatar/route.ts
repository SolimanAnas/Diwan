import { schema } from '@workspace/db';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { ACTION_LIMIT_MESSAGE, withinActionLimit } from '@/lib/action-limits';
import { getDb } from '@/lib/db';
import { isSameOrigin } from '@/lib/http';
import { sniffImageType } from '@/lib/post-images';
import { getViewer } from '@/lib/viewer';

const { profileAvatars, profiles } = schema;

const AVATAR_MAX_BYTES = 350_000;

function failure(message: string, status: number) {
  return NextResponse.json({ ok: false, message }, { status });
}

/**
 * POST /api/profile-avatar — upload or replace the signed-in reader's square
 * profile picture (resized by the browser before upload).
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return failure('طلب من مصدر غير معروف.', 403);
  const viewer = await getViewer();
  if (!viewer?.profile) return failure('سجّل الدخول أولًا.', 401);
  if (!(await withinActionLimit(viewer.user.id, 'avatar'))) {
    return failure(ACTION_LIMIT_MESSAGE, 429);
  }

  if (Number(request.headers.get('content-length') ?? 0) > AVATAR_MAX_BYTES + 32_000) {
    return failure('الصورة كبيرة جدًا.', 413);
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return failure('تعذّرت قراءة الصورة.', 400);
  }
  const image = form.get('image');
  if (!(image instanceof Blob) || image.size === 0) return failure('تعذّرت قراءة الصورة.', 400);
  if (image.size > AVATAR_MAX_BYTES) return failure('الصورة كبيرة جدًا.', 413);
  const bytes = new Uint8Array(await image.arrayBuffer());
  const mimeType = sniffImageType(bytes);
  if (!mimeType) return failure('صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WebP.', 415);

  const now = new Date();
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx
      .insert(profileAvatars)
      .values({
        userId: viewer.user.id,
        mimeType,
        data: Buffer.from(bytes),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: profileAvatars.userId,
        set: { mimeType, data: Buffer.from(bytes), updatedAt: now },
      });
    await tx
      .update(profiles)
      .set({ avatarUpdatedAt: now })
      .where(eq(profiles.userId, viewer.user.id));
  });

  revalidatePath('/', 'layout');
  revalidatePath(`/u/${viewer.profile.handle}`);
  return NextResponse.json({
    ok: true,
    avatarUrl: `/api/avatars/${viewer.user.id}?v=${now.getTime()}`,
  });
}

/** DELETE /api/profile-avatar — remove the signed-in reader's profile picture. */
export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) return failure('طلب من مصدر غير معروف.', 403);
  const viewer = await getViewer();
  if (!viewer?.profile) return failure('سجّل الدخول أولًا.', 401);

  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.delete(profileAvatars).where(eq(profileAvatars.userId, viewer.user.id));
    await tx
      .update(profiles)
      .set({ avatarUpdatedAt: null })
      .where(eq(profiles.userId, viewer.user.id));
  });

  revalidatePath('/', 'layout');
  revalidatePath(`/u/${viewer.profile.handle}`);
  return NextResponse.json({ ok: true });
}
