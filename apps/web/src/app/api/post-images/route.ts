import { NextResponse } from 'next/server';
import { isSameOrigin } from '@/lib/http';
import { POST_IMAGE_MAX_BYTES, sniffImageType } from '@/lib/post-images';
import { storePendingImage } from '@/lib/pending-images';
import { getViewer } from '@/lib/viewer';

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

  const imageId = await storePendingImage(viewer.user.id, {
    mimeType: type,
    width,
    height,
    data: Buffer.from(bytes),
  });
  if (!imageId) return failure('رفعت صورًا كثيرة دون نشر. انشر أو انتظر قليلًا.', 429);
  return NextResponse.json({ ok: true, imageId, url: `/api/post-images/${imageId}` });
}
