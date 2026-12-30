import { revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { refuseCron } from '@/lib/cron-auth';
import { LIBRARY_TAG } from '@/lib/library-tag';

const headers = { 'Cache-Control': 'no-store' };

/**
 * POST /api/library/refresh — show library changes made outside the app (the import scripts, a
 * direct database edit) on the next visit instead of within a day. Needs `CRON_SECRET`, passed as
 * `Authorization: Bearer <CRON_SECRET>`; returns 404 when none is configured.
 */
export async function POST(request: Request) {
  const refused = refuseCron(request);
  if (refused) return refused;
  // Expired at once, not served stale while refreshing: a takedown must not show once more.
  revalidateTag(LIBRARY_TAG, { expire: 0 });
  return NextResponse.json({ refreshed: true }, { headers });
}
