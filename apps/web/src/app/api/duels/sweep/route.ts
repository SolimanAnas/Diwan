import { NextResponse } from 'next/server';
import { sweepExpiredDuels } from '@/lib/duels/service';

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  return request.headers.get('authorization') === `Bearer ${secret}`;
}

/**
 * Cron-triggered duel sweeper. Requires `CRON_SECRET` to be configured and
 * passed as `Authorization: Bearer <CRON_SECRET>`; returns 404 otherwise.
 */
export async function POST(request: Request) {
  if (!process.env.CRON_SECRET?.trim()) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  if (!authorized(request)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const result = await sweepExpiredDuels();
  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
