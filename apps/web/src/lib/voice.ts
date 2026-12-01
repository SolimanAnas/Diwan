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
export const AUDIO_TERMS_VERSION = '2026-12-2';

/**
 * Version of the public-sharing terms (recordings attached to published posts
 * and public duel recaps). Withdrawing this consent makes every such recording
 * private again at once: playback checks it on every request.
 */
export const PUBLIC_SHARING_TERMS_VERSION = '2026-12-1';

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

type ConsentKind = 'audio_recording' | 'audio_public_sharing';

async function activeConsent(
  userId: string,
  kind: ConsentKind,
  policyVersion: string,
): Promise<{ id: string; grantedAt: Date } | null> {
  const [row] = await getDb()
    .select({ id: consents.id, grantedAt: consents.grantedAt })
    .from(consents)
    .where(
      and(
        eq(consents.userId, userId),
        eq(consents.kind, kind),
        eq(consents.policyVersion, policyVersion),
        isNull(consents.revokedAt),
      ),
    )
    .orderBy(desc(consents.grantedAt))
    .limit(1);
  return row ?? null;
}

/** The user's current consent to record, under the current terms, or null. */
export function activeRecordingConsent(userId: string) {
  return activeConsent(userId, 'audio_recording', recordingPolicyVersion());
}

/** The user's current consent to let others hear their published recordings, or null. */
export function activePublicSharingConsent(userId: string) {
  return activeConsent(userId, 'audio_public_sharing', PUBLIC_SHARING_TERMS_VERSION);
}

/** Grant a consent under its current terms (idempotent). */
export async function grantConsent(userId: string, kind: ConsentKind): Promise<void> {
  const version =
    kind === 'audio_recording' ? recordingPolicyVersion() : PUBLIC_SHARING_TERMS_VERSION;
  if (await activeConsent(userId, kind, version)) return;
  await getDb().insert(consents).values({ userId, kind, policyVersion: version });
}

/** Withdraw every active consent of a kind. */
export async function revokeConsent(userId: string, kind: ConsentKind): Promise<void> {
  await getDb()
    .update(consents)
    .set({ revokedAt: new Date() })
    .where(and(eq(consents.userId, userId), eq(consents.kind, kind), isNull(consents.revokedAt)));
}

/** What the composer needs to offer recording: consents in place, and whether recognition is the mock. */
export async function publishingVoiceStatus(
  userId: string,
): Promise<{ canPublish: boolean; mock: boolean }> {
  const [recording, sharing] = await Promise.all([
    activeRecordingConsent(userId),
    activePublicSharingConsent(userId),
  ]);
  return { canPublish: Boolean(recording && sharing), mock: getRecognizer().isMock };
}
