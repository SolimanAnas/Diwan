import { NextResponse } from 'next/server';
import { sweepExpiredDuels } from '@/lib/duels/service';
import { serverEnv } from '@/lib/env';
import { secretsMatch } from '@/lib/secret-compare';

function authorized(request: Request, secret: string): boolean {
  return secretsMatch(request.headers.get('authorization') ?? '', `Bearer ${secret}`);
}

/**
 * Cron-triggered duel sweeper. Requires `CRON_SECRET` to be configured and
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
  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
