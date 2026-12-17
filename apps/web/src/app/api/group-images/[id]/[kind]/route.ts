import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { ACTION_LIMIT_MESSAGE, withinActionLimit } from '@/lib/action-limits';
import { GROUP_IMAGE_MAX_BYTES } from '@/lib/group-rules';
import {
  getGroupImage,
  GROUP_ERROR_MESSAGES,
  GroupError,
  removeGroupImage,
  setGroupImage,
} from '@/lib/groups';
import { isSameOrigin, UUID_RE } from '@/lib/http';
import { sniffImageType } from '@/lib/post-images';
import { getViewer } from '@/lib/viewer';

type Params = { params: Promise<{ id: string; kind: string }> };

function parse(id: string, kind: string): { id: string; kind: 'cover' | 'icon' } | null {
  if (!UUID_RE.test(id)) return null;
  if (kind !== 'cover' && kind !== 'icon') return null;
  return { id, kind };
}

function failure(message: string, status: number) {
  return NextResponse.json({ ok: false, message }, { status });
}

function groupFailure(error: unknown) {
  if (!(error instanceof GroupError)) throw error;
  const status = error.code === 'not_found' ? 404 : 403;
  return failure(GROUP_ERROR_MESSAGES[error.code], status);
}

function refresh(id: string) {
  revalidatePath(`/groups/${id}`);
  revalidatePath('/groups');
}

/**
 * GET /api/group-images/:id/:kind — a group's public cover or icon.
 * Cache-busted via `?v=<timestamp>` whenever the founder replaces it.
 */
export async function GET(request: Request, ctx: Params) {
  const { id, kind } = await ctx.params;
  const target = parse(id, kind);
  if (!target) return new Response('Not found', { status: 404 });
  const row = await getGroupImage(target.id, target.kind);
  if (!row) return new Response('Not found', { status: 404 });
  const versioned = new URL(request.url).searchParams.has('v');
  return new Response(new Uint8Array(row.data), {
    headers: {
      'Content-Type': row.mimeType,
      'Content-Length': String(row.data.length),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': versioned ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
    },
  });
}

/** POST /api/group-images/:id/:kind — the founder uploads or replaces a picture. */
export async function POST(request: Request, ctx: Params) {
  if (!isSameOrigin(request)) return failure('طلب من مصدر غير معروف.', 403);
  const { id, kind } = await ctx.params;
  const target = parse(id, kind);
  if (!target) return failure(GROUP_ERROR_MESSAGES.not_found, 404);
  const viewer = await getViewer();
  if (!viewer?.profile) return failure('سجّل الدخول أولًا.', 401);
  if (!(await withinActionLimit(viewer.user.id, 'editGroup'))) {
    return failure(ACTION_LIMIT_MESSAGE, 429);
  }
  if (Number(request.headers.get('content-length') ?? 0) > GROUP_IMAGE_MAX_BYTES + 32_000) {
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
  if (image.size > GROUP_IMAGE_MAX_BYTES) return failure('الصورة كبيرة جدًا.', 413);
  const bytes = new Uint8Array(await image.arrayBuffer());
  const mimeType = sniffImageType(bytes);
  if (!mimeType) return failure('صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WebP.', 415);

  let url: string;
  try {
    url = await setGroupImage(viewer.user.id, target.id, target.kind, {
      mimeType,
      data: Buffer.from(bytes),
    });
  } catch (error) {
    return groupFailure(error);
  }
  refresh(target.id);
  return NextResponse.json({ ok: true, url });
}

/** DELETE /api/group-images/:id/:kind — the founder removes a picture. */
export async function DELETE(request: Request, ctx: Params) {
  if (!isSameOrigin(request)) return failure('طلب من مصدر غير معروف.', 403);
  const { id, kind } = await ctx.params;
  const target = parse(id, kind);
  if (!target) return failure(GROUP_ERROR_MESSAGES.not_found, 404);
  const viewer = await getViewer();
  if (!viewer?.profile) return failure('سجّل الدخول أولًا.', 401);
  try {
    await removeGroupImage(viewer.user.id, target.id, target.kind);
  } catch (error) {
    return groupFailure(error);
  }
  refresh(target.id);
  return NextResponse.json({ ok: true });
}
