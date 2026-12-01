import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getAudioStorage } from '@/lib/voice';

const headers = { 'Cache-Control': 'no-store' };

/**
 * Readiness probe: the app is up, can reach the database, and can write to
 * recording storage (a misconfigured or read-only volume shows up here, not
 * in the middle of a duel). `audioStorage.durableAndShared` is false for
 * local disk: see docs/voice-and-duels.md before a public launch.
 */
export async function GET() {
  try {
    await getDb().execute(sql`SELECT 1`);
  } catch {
    return NextResponse.json(
      { status: 'unavailable', reason: 'database' },
      { status: 503, headers },
    );
  }
  const storage = getAudioStorage();
  try {
    await storage.check();
  } catch {
    return NextResponse.json(
      { status: 'unavailable', reason: 'audio_storage' },
      { status: 503, headers },
    );
  }
  return NextResponse.json(
    { status: 'ok', audioStorage: { durableAndShared: storage.durableAndShared } },
    { headers },
  );
}
