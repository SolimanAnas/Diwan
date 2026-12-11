import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { sweepExpiredDuels } from '@/lib/duels/service';
import { serverEnv } from '@/lib/env';
import { lapseExpiredVip } from '@/lib/frames-server';
import { secretsMatch } from '@/lib/secret-compare';

function authorized(request: Request, secret: string): boolean {
  return secretsMatch(request.headers.get('authorization') ?? '', `Bearer ${secret}`);
}

/**
 * Cron-triggered sweeper (expired duels, lapsed VIP frames). Requires `CRON_SECRET` to be configured and
 * passed as `Authorization: Bearer <CRON_SECRET>`; returns 404 otherwise.
 */
export async function POST(request: Request) {
  const secret = serverEnv().CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  if (!authorized(request, secret)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const result = await sweepExpiredDuels();
  // Lapsed VIP memberships ride on the same schedule; a failure here never fails the sweep.
  const vipLapsed = await lapseExpiredVip(getDb()).catch((error: unknown) => {
    console.error('lapseExpiredVip failed', error);
    return 0;
  });
  return NextResponse.json({ ...result, vipLapsed }, { headers: { 'Cache-Control': 'no-store' } });
}
