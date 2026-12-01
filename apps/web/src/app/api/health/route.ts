import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

/** Readiness probe: the app is up and can reach the database. */
export async function GET() {
  try {
    await getDb().execute(sql`SELECT 1`);
    return NextResponse.json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json(
      { status: 'unavailable', reason: 'database' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
