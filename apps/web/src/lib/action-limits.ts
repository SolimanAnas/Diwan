import 'server-only';
import { hitFixedWindow } from './fixed-window';
import { POLLS_PER_DAY } from './poll-rules';
import { FOLLOWS_PER_DAY, POSTS_PER_HOUR } from './post-rules';
import { RECORDING_XP_DAILY_LIMIT } from './recording-points';
import { REPORTS_PER_HOUR } from './report-rules';

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

/**
 * Per-reader ceilings, far above what a person does by hand. Each is counted in one atomic
 * step, so requests sent together cannot slip past it.
 * Only adding counts (a like, a save, a follow): undoing one, unblocking and
 * blocking are never limited, so a reader can always tidy up or protect themselves.
 */
export const ACTION_LIMITS = {
  like: { max: 300, windowMs: HOUR },
  save: { max: 300, windowMs: HOUR },
  repost: { max: 100, windowMs: HOUR },
  /** Counts every follow, including following again after unfollowing. */
  follow: { max: 100, windowMs: HOUR },
  followDaily: { max: FOLLOWS_PER_DAY, windowMs: DAY },
  /** Posts and replies. */
  publish: { max: POSTS_PER_HOUR, windowMs: HOUR },
  poll: { max: POLLS_PER_DAY, windowMs: DAY },
  report: { max: REPORTS_PER_HOUR, windowMs: HOUR },
  /** Each recording may be sent to a paid speech provider. */
  recording: { max: 6, windowMs: MINUTE },
  recordingDaily: { max: 150, windowMs: DAY },
  /** Poem recordings that earn points. */
  recordingXp: { max: RECORDING_XP_DAILY_LIMIT, windowMs: DAY },
  createDuel: { max: 20, windowMs: HOUR },
  /** A typed duel verse, sent or only checked: each runs a library search. */
  duelVerse: { max: 30, windowMs: MINUTE },
  duelPreview: { max: 40, windowMs: MINUTE },
  /** Merging this device's saved items into the account (up to 600 at a time). */
  saveSync: { max: 60, windowMs: HOUR },
  editPost: { max: 30, windowMs: HOUR },
  /** The live library match while composing; it runs a library search each time. */
  attributionCheck: { max: 600, windowMs: HOUR },
  /** Bound image decoding, including invalid and abandoned uploads. */
  postImage: { max: 60, windowMs: HOUR },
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

/** Count one `action` by `userId` and say whether it is still within the limit. `now` is only for tests. */
export function withinActionLimit(
  userId: string,
  action: LimitedAction,
  now?: number,
): Promise<boolean> {
  const { max, windowMs } = ACTION_LIMITS[action];
  return hitFixedWindow(`action:${action}:${userId}`, max, windowMs, now);
}
