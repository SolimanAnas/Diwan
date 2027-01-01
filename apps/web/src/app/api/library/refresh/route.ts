import { revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { refuseCron } from '@/lib/cron-auth';
import { WITHDRAWN_TAG } from '@/lib/library-tags';
import { canConfirmPublication } from '@/lib/published-library';

const headers = { 'Cache-Control': 'no-store' };

/**
 * POST /api/library/refresh — hide the poems unpublished in the database (or show them again) from
 * the next visit instead of within a day. Needs `CRON_SECRET`, passed as
 * `Authorization: Bearer <CRON_SECRET>`; returns 404 when none is configured, and 503 with nothing
 * changed when the database cannot answer.
 */
export async function POST(request: Request) {
  const refused = refuseCron(request);
  if (refused) return refused;
  if (!(await canConfirmPublication())) {
    return NextResponse.json({ error: 'database_unavailable' }, { status: 503, headers });
  }
  // Expired at once, not served stale while refreshing: a takedown must not show once more.
  revalidateTag(WITHDRAWN_TAG, { expire: 0 });
  return NextResponse.json({ refreshed: true }, { headers });
}
