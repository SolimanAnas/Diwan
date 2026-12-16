/**
 * Validation limits shared by the database constraints and the application.
 * Dependency-free so client code can import it without pulling in the ORM.
 */

/** Handles: lowercase Latin letters, digits and underscore (URL-safe, not spoofable). */
export const HANDLE_PATTERN = '^[a-z0-9_]{3,20}$';
export const DISPLAY_NAME_MAX = 50;
export const BIO_MAX = 280;
export const POST_BODY_MAX = 4000;
/** A picture's description for readers who cannot see it. */
export const IMAGE_ALT_MAX = 300;

/**
 * Avatar frames (أوسمة), in display order. Earned ones are stored per reader; a reader
 * wears at most one. The application validates keys against this list.
 */
export const FRAME_KEYS = [
  'vip',
  'crown',
  'poetry-lover',
  'night-reader',
  'avid-reader',
  'creative-spark',
  'challenge-champion',
  'high-achiever',
  'verse-contributor',
  'host',
  'majlis-member',
  'gem',
  'founder',
  'ambassador',
] as const;
export type FrameKey = (typeof FRAME_KEYS)[number];

/** Poetry in a post: at most this many lines (verses), each hemistich at most this long. */
export const POETRY_LINES_MAX = 60;
export const HEMISTICH_MAX = 200;
/** A poet name typed by a reader when the verse is not in the corpus. */
export const CLAIMED_POET_MAX = 80;

/** One line of poetry in a post: a verse (صدر and عجز) or a single line (عجز null). */
export interface PoetryLine {
  sadr: string;
  ajuz: string | null;
}
