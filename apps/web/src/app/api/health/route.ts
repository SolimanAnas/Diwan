import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getAudioStorage } from '@/lib/voice';

const headers = { 'Cache-Control': 'no-store' };

/** The storage check writes, reads and deletes an object: callers share one result for a while. */
const STORAGE_CHECK_MS = 60_000;
let storageCheck: { at: number; result: Promise<boolean> } | null = null;

function storageWorks(): Promise<boolean> {
  const now = Date.now();
  if (!storageCheck || now - storageCheck.at >= STORAGE_CHECK_MS) {
    storageCheck = {
      at: now,
      result: getAudioStorage()
        .check()
        .then(
          () => true,
          () => false,
        ),
    };
  }
  return storageCheck.result;
}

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
  if (!(await storageWorks())) {
    return NextResponse.json(
      { status: 'unavailable', reason: 'audio_storage' },
      { status: 503, headers },
    );
  }
  return NextResponse.json(
    { status: 'ok', audioStorage: { durableAndShared: getAudioStorage().durableAndShared } },
    { headers },
  );
}
