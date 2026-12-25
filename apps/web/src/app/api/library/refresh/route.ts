import { revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { serverEnv } from '@/lib/env';
import { LIBRARY_TAG } from '@/lib/library-tag';
import { secretsMatch } from '@/lib/secret-compare';

const headers = { 'Cache-Control': 'no-store' };

/**
 * POST /api/library/refresh — show library changes made outside the app (the import scripts, a
 * direct database edit) on the next visit instead of within a day. Needs `CRON_SECRET`, passed as
 * `Authorization: Bearer <CRON_SECRET>`; returns 404 when none is configured.
 */
export async function POST(request: Request) {
  const secret = serverEnv().CRON_SECRET;
  if (!secret) return NextResponse.json({ error: 'not_found' }, { status: 404, headers });
  if (!secretsMatch(request.headers.get('authorization') ?? '', `Bearer ${secret}`)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers });
  }
  // Expired at once, not served stale while refreshing: a takedown must not show once more.
  revalidateTag(LIBRARY_TAG, { expire: 0 });
  return NextResponse.json({ refreshed: true }, { headers });
}
