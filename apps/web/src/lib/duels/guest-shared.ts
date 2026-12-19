import type { RecitedVerse } from '@workspace/duel-engine';

/** Where a library verse comes from: its citation link and a device-only favorite. */
export interface GuestLibraryRef {
  poemSlug: string;
  poemTitle: string | null;
  poetName: string | null;
}

/** The library verse a typed verse was matched to (sure or likely). */
export interface GuestLibraryMatch extends GuestLibraryRef {
  verseId: string;
  sadr: string;
  ajuz: string | null;
  firstLetter: string;
  rhymeLetter: string | null;
  verified: boolean;
}

/** What the server found about a typed verse; the browser applies the duel's rules. */
export interface GuestCheck {
  verse: RecitedVerse;
  library: GuestLibraryMatch | null;
}

export interface GuestBotReply {
  /** Null when no unused verse starts with the letter: the bot passes. */
  verse: RecitedVerse | null;
  ref: GuestLibraryRef | null;
}

export type GuestResult<T> = ({ ok: true } & T) | { ok: false; message: string };

// Bump the affirmation version when the guest recording notice materially changes.
export const GUEST_RECORDING_CONSENT_HEADER = 'x-diwan-guest-recording-consent';
export const GUEST_RECORDING_CONSENT_VERSION = '1';
export const GUEST_RECORDING_CONSENT_REQUIRED = 'وافق على تسجيل الصوت أولًا، أو اكتب بيتك.';

export const GUEST_RATE_LIMITED = 'محاولات كثيرة في وقت قصير. انتظر قليلًا ثم أعد المحاولة.';
const OFFLINE = 'تعذّر الاتصال. تحقق من الاتصال وأعد المحاولة.';

async function post<T>(path: string, body: BodyInit, json: boolean): Promise<GuestResult<T>> {
  try {
    const response = await fetch(path, {
      method: 'POST',
      body,
      headers: json ? { 'content-type': 'application/json' } : undefined,
    });
    return (await response.json()) as GuestResult<T>;
  } catch {
    return { ok: false, message: OFFLINE };
  }
}

export function fetchGuestCheck(text: string) {
  return post<{ check: GuestCheck }>('/api/duels/guest/verse', JSON.stringify({ text }), true);
}

export function fetchGuestBotReply(input: {
  requiredLetter: string | null;
  usedKeys: readonly string[];
  level: string;
}) {
  return post<{ reply: GuestBotReply }>('/api/duels/guest/bot', JSON.stringify(input), true);
}
