import { schema } from '@workspace/db';
import { and, eq, isNull } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { UUID_RE } from '@/lib/http';
import { getViewer } from '@/lib/viewer';

const { postImages, posts } = schema;

/**
 * GET /api/post-images/:id — a post's picture. Public while its post is
 * visible; an unpublished picture (or one whose post was deleted or hidden)
 * is served only to its owner. Anything else is a plain 404.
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

  let isPublic = false;
  if (row.postId) {
    const [post] = await getDb()
      .select({ id: posts.id })
      .from(posts)
      .where(
        and(
          eq(posts.id, row.postId),
          isNull(posts.deletedAt),
          eq(posts.moderationState, 'visible'),
        ),
      )
      .limit(1);
    isPublic = Boolean(post);
  }
  if (!isPublic) {
    const viewer = await getViewer();
    if (viewer?.user.id !== row.ownerId) return new Response('Not found', { status: 404 });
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
