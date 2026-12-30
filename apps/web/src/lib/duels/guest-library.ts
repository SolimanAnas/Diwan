import 'server-only';
import { containsArabic, firstLetter } from '@workspace/arabic';
import { schema } from '@workspace/db';
import { eq } from 'drizzle-orm';
import { ipLimitKey, trustedClientIp } from '../client-ip';
import { getDb } from '../db';
import { serverEnv } from '../env';
import { hitFixedWindow } from '../fixed-window';
import { isSameOrigin } from '../http';
import type { RecordingInput } from '../recordings';
import { getRecognizer } from '../voice';
import { recite } from './recite';
import { pickLibraryVerse } from './service';
import { BOT_LEVELS, MAX_VERSE_CHARS, type BotLevel } from './shared';
import type { GuestLibraryRef, GuestBotReply, GuestCheck } from './guest-shared';

const { poems, poets, verses } = schema;

/**
 * Per-visitor limits for the signed-out duel. Its game runs in the browser, so these calls are the
 * only server work a visitor causes: the bot's answer, the library check of a verse, and (only with
 * a real speech provider) a transcription. Each limit is a minute window and a day window, keyed on
 * a keyed hash of the visitor's address (see `ipLimitKey`).
 */
export const GUEST_LIMITS = {
  check: { perMinute: 40, perDay: 600 },
  bot: { perMinute: 30, perDay: 500 },
  transcribe: { perMinute: 6, perDay: 60 },
} as const;

export type GuestScope = keyof typeof GUEST_LIMITS;

/** Speech requests from all visitors together, where they cannot be told apart. */
const SHARED_TRANSCRIBE = { perMinute: 30, perDay: 1000 };

/**
 * Count one call against the visitor's limits for `scope`. Where the platform gives no trusted
 * address (any host but Vercel) there is no one to tell apart: speech requests, which may cost
 * money, then share one allowance, and the rest are not limited.
 */
export async function guestCallAllowed(
  scope: GuestScope,
  headers: Pick<Headers, 'get'>,
): Promise<boolean> {
  const ip = trustedClientIp(headers);
  if (!ip) {
    if (scope !== 'transcribe') return true;
    return (
      (await hitFixedWindow('guest-duel-transcribe-m', SHARED_TRANSCRIBE.perMinute, 60_000)) &&
      (await hitFixedWindow('guest-duel-transcribe-d', SHARED_TRANSCRIBE.perDay, 86_400_000))
    );
  }
  const secret = serverEnv().BETTER_AUTH_SECRET;
  const { perMinute, perDay } = GUEST_LIMITS[scope];
  const [minute, day] = await Promise.all([
    hitFixedWindow(ipLimitKey(`guest-duel-${scope}-m`, ip, secret), perMinute, 60_000),
    hitFixedWindow(ipLimitKey(`guest-duel-${scope}-d`, ip, secret), perDay, 86_400_000),
  ]);
  return minute && day;
}

/**
 * The request comes from our own pages. Besides the usual check against APP_URL, the browser's
 * own `Sec-Fetch-Site` is accepted, so preview deployments (on another host than APP_URL) work
 * too. These endpoints act for nobody (no session), so this is not what protects them: the
 * per-visitor limits are.
 */
export function fromOurPages(request: Request): boolean {
  return request.headers.get('sec-fetch-site') === 'same-origin' || isSameOrigin(request);
}

/** The poem a library verse belongs to, for its citation and the device-only favorites. */
async function libraryRef(verseId: string): Promise<GuestLibraryRef | null> {
  const [row] = await getDb()
    .select({
      poemSlug: poems.slug,
      poemTitle: poems.titleAr,
      poetName: poets.nameAr,
    })
    .from(verses)
    .innerJoin(poems, eq(poems.id, verses.poemId))
    .leftJoin(poets, eq(poets.id, poems.poetId))
    .where(eq(verses.id, verseId))
    .limit(1);
  return row ?? null;
}

const MAX_USED_KEYS = 400;
const MAX_KEY_CHARS = 500;

/** Keys the browser says were already played, checked for shape and size. */
export function parseUsedKeys(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > MAX_USED_KEYS) return null;
  const keys: string[] = [];
  for (const key of value) {
    if (typeof key !== 'string' || key.length > MAX_KEY_CHARS) return null;
    keys.push(key);
  }
  return keys;
}

export function parseBotLevel(value: unknown): BotLevel | null {
  return (BOT_LEVELS as readonly unknown[]).includes(value) ? (value as BotLevel) : null;
}

/**
 * The bot's answer for a signed-out duel: the same choice as in a signed-in duel against the bot,
 * from the whole verified library, at the chosen level.
 */
export async function guestBotReply(
  requiredLetter: string | null,
  usedKeys: readonly string[],
  level: BotLevel,
): Promise<GuestBotReply> {
  const verse = await pickLibraryVerse(getDb(), requiredLetter, usedKeys, level);
  if (!verse?.verseId) return { verse: null, ref: null };
  return { verse, ref: await libraryRef(verse.verseId) };
}

/** Whether `text` is something the library check can take (Arabic, within the size limit). */
export function checkableText(text: unknown): text is string {
  if (typeof text !== 'string') return false;
  const trimmed = text.trim();
  return (
    trimmed.length <= MAX_VERSE_CHARS && containsArabic(trimmed) && Boolean(firstLetter(trimmed))
  );
}

/**
 * A verse typed (or dictated) in a signed-out duel, checked against the whole library as in a
 * signed-in duel. The browser applies the rules itself; this only identifies the verse.
 */
export async function guestCheck(text: string): Promise<GuestCheck> {
  const { verse, suggestion } = await recite(text.trim(), { source: 'typed', audioAssetId: null });
  const best =
    suggestion && (suggestion.decision === 'verified' || suggestion.decision === 'likely')
      ? suggestion.best
      : null;
  return {
    verse,
    library: best
      ? {
          verseId: best.verseId,
          sadr: best.sadr,
          ajuz: best.ajuz,
          firstLetter: best.firstLetter,
          rhymeLetter: best.rhymeLetter,
          verified: best.verified,
          poetName: best.poetName,
          poemTitle: best.poemTitle,
          poemSlug: best.poemSlug,
        }
      : null,
  };
}

/** True when speech is handled by the visitor’s browser or device rather than Diwan’s server. */
export function guestSpeechOnDevice(): boolean {
  return getRecognizer().isMock;
}

/**
 * A signed-out player's recording, turned into text by the speech provider and identified. The
 * route requires affirmative guest consent before forwarding the clip. Diwan does not save it.
 */
export async function guestTranscribe(
  input: RecordingInput,
): Promise<{ text: string; check: GuestCheck | null }> {
  const recognizer = getRecognizer();
  let text = '';
  try {
    text = (await recognizer.transcribe(input)).text.trim();
  } catch (error) {
    console.error('Speech recognition failed', error);
  }
  if (!checkableText(text)) return { text, check: null };
  return { text, check: await guestCheck(text) };
}
