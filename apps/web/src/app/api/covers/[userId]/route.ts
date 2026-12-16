import { schema } from '@workspace/db';
import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/db';

const { profileCovers } = schema;

/**
 * GET /api/covers/:userId — the public picture above a reader's profile.
 * Cache-busted via `?v=<timestamp>` whenever the reader replaces it.
 */
export async function GET(request: Request, ctx: { params: Promise<{ userId: string }> }) {
  const { userId } = await ctx.params;
  if (!userId || userId.length > 128) return new Response('Not found', { status: 404 });

  const [row] = await getDb()
    .select({
      mimeType: profileCovers.mimeType,
      data: profileCovers.data,
    })
    .from(profileCovers)
    .where(eq(profileCovers.userId, userId))
    .limit(1);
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
