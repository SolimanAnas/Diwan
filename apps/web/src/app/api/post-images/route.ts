import { schema } from '@workspace/db';
import { and, count, eq, gt, isNull } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { isSameOrigin } from '@/lib/http';
import { POST_IMAGE_MAX_BYTES, POST_IMAGES_PENDING_MAX, sniffImageType } from '@/lib/post-images';
import { getViewer } from '@/lib/viewer';

const { postImages } = schema;

function failure(message: string, status: number) {
  return NextResponse.json({ ok: false, message }, { status });
}

/**
 * POST /api/post-images — a picture for a post (multipart: `image`, `width`,
 * `height`). The browser has already shrunk it. It stays visible only to its
 * owner until a post is published with it.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return failure('طلب من مصدر غير معروف.', 403);
  const viewer = await getViewer();
  if (!viewer?.profile) return failure('سجّل الدخول أولًا.', 401);

  if (Number(request.headers.get('content-length') ?? 0) > POST_IMAGE_MAX_BYTES + 64_000) {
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
  if (image.size > POST_IMAGE_MAX_BYTES) return failure('الصورة كبيرة جدًا.', 413);
  const bytes = new Uint8Array(await image.arrayBuffer());
  const type = sniffImageType(bytes);
  if (!type) return failure('صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WebP.', 415);
  const width = Math.round(Number(form.get('width')));
  const height = Math.round(Number(form.get('height')));
  if (!(width > 0 && width <= 4096 && height > 0 && height <= 4096)) {
    return failure('تعذّرت قراءة أبعاد الصورة.', 400);
  }

  const db = getDb();
  const [pending] = await db
    .select({ value: count() })
    .from(postImages)
    .where(
      and(
        eq(postImages.ownerId, viewer.user.id),
        isNull(postImages.postId),
        gt(postImages.createdAt, new Date(Date.now() - 86_400_000)),
      ),
    );
  if ((pending?.value ?? 0) >= POST_IMAGES_PENDING_MAX) {
    return failure('رفعت صورًا كثيرة دون نشر. انشر أو انتظر قليلًا.', 429);
  }

  const [row] = await db
    .insert(postImages)
    .values({
      ownerId: viewer.user.id,
      mimeType: type,
      width,
      height,
      data: Buffer.from(bytes),
    })
    .returning({ id: postImages.id });
  return NextResponse.json({ ok: true, imageId: row!.id, url: `/api/post-images/${row!.id}` });
}
