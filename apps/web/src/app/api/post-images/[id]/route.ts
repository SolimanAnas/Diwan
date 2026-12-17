import { schema } from '@workspace/db';
import { and, eq, isNull } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { postReadableInGroups } from '@/lib/group-access';
import { UUID_RE } from '@/lib/http';
import { getViewer } from '@/lib/viewer';

const { postImages, posts } = schema;

/**
 * GET /api/post-images/:id — a post's picture. Public while its post is
 * visible; a picture in a private group's post is served only to members, and
 * never cached in shared caches; an unpublished picture (or one whose post was
 * deleted or hidden) is served only to its owner. Anything else is a plain 404.
 */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return new Response('Not found', { status: 404 });
  const [row] = await getDb()
    .select({
      ownerId: postImages.ownerId,
      mimeType: postImages.mimeType,
      data: postImages.data,
      postId: postImages.postId,
    })
    .from(postImages)
    .where(eq(postImages.id, id))
    .limit(1);
  if (!row) return new Response('Not found', { status: 404 });

  const visiblePost = (readerId: string | null) =>
    getDb()
      .select({ id: posts.id })
      .from(posts)
      .where(
        and(
          eq(posts.id, row.postId!),
          isNull(posts.deletedAt),
          eq(posts.moderationState, 'visible'),
          postReadableInGroups(readerId),
        ),
      )
      .limit(1);

  let isPublic = false;
  let readable = false;
  if (row.postId) {
    isPublic = (await visiblePost(null)).length > 0;
    readable = isPublic;
  }
  if (!readable) {
    const viewer = await getViewer();
    const viewerId = viewer?.user.id ?? null;
    readable =
      viewerId === row.ownerId ||
      (Boolean(row.postId) && Boolean(viewerId) && (await visiblePost(viewerId)).length > 0);
    if (!readable) return new Response('Not found', { status: 404 });
  }
  return new Response(new Uint8Array(row.data), {
    headers: {
      'Content-Type': row.mimeType,
      'Content-Length': String(row.data.byteLength),
      'Cache-Control': isPublic ? 'public, max-age=300' : 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
