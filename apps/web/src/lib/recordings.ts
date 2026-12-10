import 'server-only';
import { randomUUID } from 'node:crypto';
import { normalizeForSearch } from '@workspace/arabic';
import { schema } from '@workspace/db';
import { and, count, eq, gt, isNull, sql } from 'drizzle-orm';
import { getDb } from './db';
import { getAudioStorage, getRecognizer } from './voice';

const { audioAssets, transcripts } = schema;

/** Recordings one person may upload per minute (duels and posts together). */
export const RECORDINGS_PER_MINUTE = 6;
/**
 * Recordings one person may upload per day. Each one is sent to the speech
 * provider, so this bounds what one account can cost.
 */
export const RECORDINGS_PER_DAY = 150;

const EXTENSIONS: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/wav': 'wav',
};

export interface RecordingInput {
  bytes: Uint8Array;
  /** Sniffed container type, e.g. "audio/webm". */
  mimeType: string;
  durationMs: number | null;
}

export async function recordingRateLimited(userId: string, now = new Date()): Promise<boolean> {
  const minuteAgo = new Date(now.getTime() - 60_000).toISOString();
  const [recent] = await getDb()
    .select({
      lastMinute:
        sql<number>`count(*) FILTER (WHERE ${audioAssets.createdAt} > ${minuteAgo}::timestamptz)`.mapWith(
          Number,
        ),
      lastDay: count(),
    })
    .from(audioAssets)
    .where(
      and(
        eq(audioAssets.ownerId, userId),
        gt(audioAssets.createdAt, new Date(now.getTime() - 86_400_000)),
      ),
    );
  return (
    (recent?.lastMinute ?? 0) >= RECORDINGS_PER_MINUTE ||
    (recent?.lastDay ?? 0) >= RECORDINGS_PER_DAY
  );
}

/**
 * Store a clip privately and record it. Always private at first; a post makes
 * it playable by others only when it is published (and only while the owner
 * allows public sharing).
 */
export async function storeRecording(options: {
  ownerId: string;
  purpose: 'duel_turn' | 'post' | 'reply';
  /** Storage folder, e.g. `duels/<id>` or `posts`. */
  folder: string;
  consentId: string;
  deleteAfter: Date | null;
  input: RecordingInput;
}): Promise<{ assetId: string; storageKey: string }> {
  const assetId = randomUUID();
  const storageKey = `${options.folder}/${assetId}.${EXTENSIONS[options.input.mimeType] ?? 'bin'}`;
  await getAudioStorage().put(storageKey, options.input.bytes);
  await getDb().insert(audioAssets).values({
    id: assetId,
    ownerId: options.ownerId,
    purpose: options.purpose,
    storageKey,
    mimeType: options.input.mimeType,
    byteSize: options.input.bytes.byteLength,
    durationMs: options.input.durationMs,
    status: 'processing',
    visibility: 'private',
    consentId: options.consentId,
    deleteAfter: options.deleteAfter,
  });
  return { assetId, storageKey };
}

/**
 * Transcribe a stored clip with the configured provider and keep the
 * transcript (flagged when it comes from the mock). A provider failure is not
 * fatal: the person types the text instead.
 */
export async function transcribeRecording(
  assetId: string,
  input: RecordingInput,
): Promise<{ text: string; transcriptId: string | null; isMock: boolean }> {
  const db = getDb();
  const recognizer = getRecognizer();
  try {
    const started = performance.now();
    const output = await recognizer.transcribe(input);
    const [row] = await db
      .insert(transcripts)
      .values({
        audioAssetId: assetId,
        source: 'asr',
        provider: recognizer.id,
        providerModel: recognizer.model,
        text: output.text,
        textNorm: normalizeForSearch(output.text),
        confidence: output.confidence,
        latencyMs: Math.round(performance.now() - started),
        raw: output.raw,
        isMock: recognizer.isMock,
      })
      .returning({ id: transcripts.id });
    // A recording deleted meanwhile (Settings → delete) stays deleted.
    await db
      .update(audioAssets)
      .set({ status: 'ready' })
      .where(and(eq(audioAssets.id, assetId), isNull(audioAssets.deletedAt)));
    return { text: output.text, transcriptId: row!.id, isMock: recognizer.isMock };
  } catch (error) {
    console.error('Speech recognition failed', error);
    await db
      .update(audioAssets)
      .set({ status: 'failed' })
      .where(and(eq(audioAssets.id, assetId), isNull(audioAssets.deletedAt)));
    return { text: '', transcriptId: null, isMock: recognizer.isMock };
  }
}
