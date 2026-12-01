import 'server-only';
import { schema } from '@workspace/db';
import {
  audioStorageFromEnv,
  createRecognizer,
  type AudioStorage,
  type SpeechRecognizer,
} from '@workspace/recognition';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { getDb } from './db';
import { serverEnv } from './env';

const { consents } = schema;

/**
 * Version of the recording terms text. Bump it when the terms change (who can
 * hear recordings, retention, deletion): everyone is asked again before their
 * next recording.
 */
export const AUDIO_TERMS_VERSION = '2026-12-1';

const globalForVoice = globalThis as unknown as {
  __recognizer?: SpeechRecognizer;
  __audioStorage?: AudioStorage;
};

export function getRecognizer(): SpeechRecognizer {
  globalForVoice.__recognizer ??= createRecognizer(serverEnv());
  return globalForVoice.__recognizer;
}

/**
 * The consent version a recording needs: the terms text plus who processes the
 * audio. Switching speech provider (or its host) therefore asks everyone again
 * automatically, e.g. "2026-12-1/mock" → "2026-12-1/openai-compatible@api.example.com".
 */
export function recordingPolicyVersion(): string {
  const recognizer = getRecognizer();
  const processor = recognizer.processor ? `@${recognizer.processor}` : '';
  return `${AUDIO_TERMS_VERSION}/${recognizer.id}${processor}`;
}

export function getAudioStorage(): AudioStorage {
  if (!globalForVoice.__audioStorage) {
    const env = serverEnv();
    globalForVoice.__audioStorage = audioStorageFromEnv(env);
    if (env.NODE_ENV === 'production' && !globalForVoice.__audioStorage.durableAndShared) {
      console.warn(
        'Recordings are stored on local disk (AUDIO_STORAGE_DIR). They survive restarts only on a ' +
          'persistent volume and are not shared between instances. Durable shared storage is ' +
          'required before public launch (docs/voice-and-duels.md).',
      );
    }
  }
  return globalForVoice.__audioStorage;
}

/** The user's current consent to record, under the current terms, or null. */
export async function activeRecordingConsent(userId: string): Promise<{ id: string } | null> {
  const [row] = await getDb()
    .select({ id: consents.id })
    .from(consents)
    .where(
      and(
        eq(consents.userId, userId),
        eq(consents.kind, 'audio_recording'),
        eq(consents.policyVersion, recordingPolicyVersion()),
        isNull(consents.revokedAt),
      ),
    )
    .orderBy(desc(consents.grantedAt))
    .limit(1);
  return row ?? null;
}
