import { NextResponse } from 'next/server';
import { ACTION_LIMIT_MESSAGE, withinActionLimit } from '@/lib/action-limits';
import { isSameOrigin } from '@/lib/http';
import { POST_IMAGE_MAX_BYTES } from '@/lib/post-images';
import { readImageUpload } from '@/lib/image-upload';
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

  if (!(await withinActionLimit(viewer.user.id, 'postImage'))) {
    return failure(ACTION_LIMIT_MESSAGE, 429);
  }

  const upload = await readImageUpload(request, POST_IMAGE_MAX_BYTES);
  if (!upload.ok) return failure(upload.message, upload.status);
  const { image } = upload;
  const imageId = await storePendingImage(viewer.user.id, image);
  if (!imageId) return failure('رفعت صورًا كثيرة دون نشر. انشر أو انتظر قليلًا.', 429);
  return NextResponse.json({ ok: true, imageId, url: `/api/post-images/${imageId}` });
}
