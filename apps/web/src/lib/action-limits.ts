import 'server-only';
import { hitFixedWindow } from './fixed-window';

const HOUR = 3_600_000;

/**
 * Per-reader ceilings on social actions, far above what a person does by hand.
 * Only adding counts (a like, a save, a follow): undoing one, unblocking and
 * blocking are never limited, so a reader can always tidy up or protect themselves.
 * Posting, replies, reports, polls, recordings and duels keep their own limits.
 */
export const ACTION_LIMITS = {
  like: { max: 300, windowMs: HOUR },
  save: { max: 300, windowMs: HOUR },
  repost: { max: 100, windowMs: HOUR },
  /** Counts every follow, including following again after unfollowing. */
  follow: { max: 100, windowMs: HOUR },
  editPost: { max: 30, windowMs: HOUR },
  /** The live library match while composing; it runs a library search each time. */
  attributionCheck: { max: 600, windowMs: HOUR },
  avatar: { max: 10, windowMs: HOUR },
  cover: { max: 10, windowMs: HOUR },
  joinGroup: { max: 60, windowMs: HOUR },
  /** A founder changing a group's settings or pictures. */
  editGroup: { max: 60, windowMs: HOUR },
  moderateGroup: { max: 120, windowMs: HOUR },
  /** Handle suggestions while typing a mention. */
  mentionSearch: { max: 600, windowMs: HOUR },
} as const satisfies Record<string, { max: number; windowMs: number }>;

export type LimitedAction = keyof typeof ACTION_LIMITS;

export const ACTION_LIMIT_MESSAGE = 'محاولات كثيرة في وقت قصير. انتظر قليلًا ثم أعد المحاولة.';

/** Count one `action` by `userId` and say whether it is still within the limit. */
export function withinActionLimit(userId: string, action: LimitedAction): Promise<boolean> {
  const { max, windowMs } = ACTION_LIMITS[action];
  return hitFixedWindow(`action:${action}:${userId}`, max, windowMs);
}
