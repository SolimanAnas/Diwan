import { NextResponse } from 'next/server';
import { refuseCron } from '@/lib/cron-auth';
import { getDb } from '@/lib/db';
import { sweepExpiredDuels } from '@/lib/duels/service';
import { lapseExpiredVip } from '@/lib/frames-server';

/**
 * Cron-triggered sweeper (expired duels, lapsed VIP frames). Requires `CRON_SECRET` to be configured and
 * passed as `Authorization: Bearer <CRON_SECRET>`; returns 404 otherwise.
 */
export async function POST(request: Request) {
  const refused = refuseCron(request);
  if (refused) return refused;
  const result = await sweepExpiredDuels();
  // Lapsed VIP memberships ride on the same schedule; a failure here never fails the sweep.
  const vipLapsed = await lapseExpiredVip(getDb()).catch((error: unknown) => {
    console.error('lapseExpiredVip failed', error);
    return 0;
  });
  return NextResponse.json({ ...result, vipLapsed }, { headers: { 'Cache-Control': 'no-store' } });
}
