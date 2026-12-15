import { schema } from '@workspace/db';
import { and, asc, desc, like, sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { withinActionLimit } from '@/lib/action-limits';
import { avatarUrlFor } from '@/lib/avatar';
import { getDb } from '@/lib/db';
import { getViewer } from '@/lib/viewer';

const { profiles, follows, blocks } = schema;
const headers = { 'Cache-Control': 'no-store' };
const SUGGESTIONS = 6;

export const dynamic = 'force-dynamic';

export interface MentionSuggestion {
  handle: string;
  displayName: string;
  avatarUrl: string | null;
}

/**
 * GET /api/mentions?q=han — readers to suggest while typing @han in a post. Handles that start
 * with `q`, people the viewer follows first; with no `q`, the people they follow. Signed-in
 * readers only; never the viewer, and nobody with a block either way.
 */
export async function GET(request: Request) {
  const viewer = await getViewer();
  if (!viewer?.profile) return NextResponse.json({ suggestions: [] }, { status: 401, headers });
  const q = (new URL(request.url).searchParams.get('q') ?? '').toLowerCase();
  if (!/^[a-z0-9_]{0,20}$/u.test(q)) return NextResponse.json({ suggestions: [] }, { headers });
  if (!(await withinActionLimit(viewer.user.id, 'mentionSearch'))) {
    return NextResponse.json({ suggestions: [] }, { status: 429, headers });
  }

  const me = viewer.user.id;
  const followed = sql<boolean>`EXISTS (SELECT 1 FROM ${follows} WHERE ${follows.followerId} = ${me} AND ${follows.followeeId} = ${profiles.userId})`;
  const rows = await getDb()
    .select({
      userId: profiles.userId,
      handle: profiles.handle,
      displayName: profiles.displayName,
      avatarAt: profiles.avatarUpdatedAt,
    })
    .from(profiles)
    .where(
      and(
        sql`${profiles.userId} <> ${me}`,
        // `q` holds only a-z, 0-9 and _; escape _ so it is not a LIKE wildcard.
        q ? like(profiles.handle, `${q.replace(/_/gu, '\\_')}%`) : followed,
        sql`NOT EXISTS (SELECT 1 FROM ${blocks} WHERE
          (${blocks.blockerId} = ${me} AND ${blocks.blockedId} = ${profiles.userId}) OR
          (${blocks.blockerId} = ${profiles.userId} AND ${blocks.blockedId} = ${me}))`,
      ),
    )
    .orderBy(desc(followed), asc(sql`length(${profiles.handle})`), asc(profiles.handle))
    .limit(SUGGESTIONS);

  const suggestions: MentionSuggestion[] = rows.map((row) => ({
    handle: row.handle,
    displayName: row.displayName,
    avatarUrl: avatarUrlFor(row.userId, row.avatarAt),
  }));
  return NextResponse.json({ suggestions }, { headers });
}
