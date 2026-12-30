import 'server-only';
import { randomUUID } from 'node:crypto';
import { normalizeForSearch } from '@workspace/arabic';
import { schema } from '@workspace/db';
import { and, eq, isNull } from 'drizzle-orm';
import { withinActionLimit } from './action-limits';
import { getDb } from './db';
import { getAudioStorage, getRecognizer } from './voice';

const { audioAssets, transcripts } = schema;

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

/** Count one recording and say whether the reader is over the per-minute or daily limit. */
export async function recordingRateLimited(userId: string, now = new Date()): Promise<boolean> {
  // One after the other: a burst refused by the minute limit does not use up the day.
  return !(
    (await withinActionLimit(userId, 'recording', now.getTime())) &&
    (await withinActionLimit(userId, 'recordingDaily', now.getTime()))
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
