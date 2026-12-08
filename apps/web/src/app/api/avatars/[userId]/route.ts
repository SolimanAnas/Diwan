import { schema } from '@workspace/db';
import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/db';

const { profileAvatars } = schema;

/**
 * GET /api/avatars/:userId — public profile picture for a reader.
 * Cache-busted via `?v=<timestamp>` whenever the reader replaces their photo.
 */
export async function GET(request: Request, ctx: { params: Promise<{ userId: string }> }) {
  const { userId } = await ctx.params;
  if (!userId || userId.length > 128) return new Response('Not found', { status: 404 });

  const [row] = await getDb()
    .select({
      mimeType: profileAvatars.mimeType,
      data: profileAvatars.data,
    })
    .from(profileAvatars)
    .where(eq(profileAvatars.userId, userId))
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
