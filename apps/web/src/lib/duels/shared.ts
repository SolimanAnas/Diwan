/*
 * Duel types, options and labels shared by the server and the browser.
 * No server code here.
 */
import type {
  DuelMode,
  DuelResult,
  DuelRules,
  InvalidReason,
  Phase,
  RecitedVerse,
  ReviewOutcome,
  Seat,
  TextSource,
  Verdict,
} from '@workspace/duel-engine';

export type { DuelMode, InvalidReason, Phase, ReviewOutcome, Seat, TextSource, Verdict };

export const TURN_SECONDS_OPTIONS = [45, 60, 90, 120] as const;
export const STRIKE_OPTIONS = [1, 2, 3] as const;

/** Letters offered in same-letter duels (comparison classes: ا covers أ إ آ). */
export const DUEL_LETTERS = [
  'ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص',
  'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي',
] as const; // prettier-ignore

/** Longest recording accepted, in seconds. One verse rarely takes more than 15. */
export const MAX_RECORDING_SECONDS = 20;
/** Upload limit: 20 s of Opus is about 100 KB; this leaves room for other codecs. */
export const MAX_RECORDING_BYTES = 1_500_000;
/** Typed verse limit (two hemistichs and a separator). */
export const MAX_VERSE_CHARS = 420;

export const BOT_LEVELS = ['easy', 'medium', 'hard'] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];

/**
 * The practice opponent, at three levels. It is always presented as a
 * computer opponent that answers only with verified library verses: these are
 * titles from the مجلس, not poets, and not an AI persona.
 */
export const BOT_PROFILES: Record<
  BotLevel,
  { name: string; blurb: string; tone: 'green' | 'amber' | 'red' }
> = {
  easy: {
    name: 'النديم',
    blurb: 'يجاريك برفق: يترك لك حروفًا سهلة، وقد يسهو أحيانًا.',
    tone: 'green',
  },
  medium: {
    name: 'المُساجِل',
    blurb: 'يجيب كلما وجد بيتًا، بلا تساهل ولا تشدد.',
    tone: 'amber',
  },
  hard: {
    name: 'الجهبذ',
    blurb: 'لا يسهو، ويختار أبياتًا تنتهي بأصعب الحروف.',
    tone: 'red',
  },
};

/** Duels saved before levels existed are shown at the middle level. */
export function botProfile(level: string | null | undefined) {
  return BOT_PROFILES[
    (BOT_LEVELS as readonly string[]).includes(level ?? '') ? (level as BotLevel) : 'medium'
  ];
}

/** Says, under the opponent's name, what it is. */
export const BOT_NOTE = 'خصم آلي يجيب من أبيات المكتبة';

export const MODE_LABELS: Record<DuelMode, string> = {
  last_letter: 'بآخر حرف',
  same_letter: 'بحرف واحد',
};

export const MODE_DESCRIPTIONS: Record<DuelMode, string> = {
  last_letter:
    'يبدأ كل بيت بآخر حرف نطق به خصمك: «غشينا» تنتهي بالنون، و«تعرفي» بالفاء. حرف العلة في آخر البيت لا يُحسب إلا إذا كان من أصل الكلمة.',
  same_letter: 'تبدأ الأبيات كلها بحرف تختاره الآن.',
};

export const VERDICT_LABELS: Record<Verdict, string> = {
  valid: 'مقبول وموثّق',
  accepted_unverified: 'قبله الخصم دون توثيق',
  disputed: 'اعترض عليه الخصم',
  invalid: 'مخالف للقواعد',
  timed_out: 'انتهى الوقت',
  passed: 'تخطّى الدور',
};

export const REASON_LABELS: Record<InvalidReason, string> = {
  wrong_letter: 'لا يبدأ بالحرف المطلوب',
  repeated: 'سبق إنشاده في هذا السجال',
};

export const RECOGNITION_LABELS: Record<RecitedVerse['recognition'], string> = {
  verified: 'موثّق',
  likely: 'مرجّح',
  none: 'غير موثّق',
  failed: 'لم يُتعرّف على شيء',
};

/** How the text was obtained. Shown beside every verse, next to its identification. */
export const SOURCE_LABELS: Record<TextSource, string> = {
  speech: 'كما سُمع من الإنشاد',
  corrected: 'نصّ صحّحه المنشد',
  typed: 'مكتوب',
  library: 'من المكتبة',
};

/**
 * The identification label for a verse's text. A typed or corrected text that
 * matches a verified corpus verse is «النص موثّق»: the wording and its poet are
 * verified, but what was recited was vouched for by the opponent, not by
 * recognition.
 */
export function identificationLabel(verse: Pick<VerseView, 'recognition' | 'source'>): string {
  if (
    verse.recognition === 'verified' &&
    (verse.source === 'typed' || verse.source === 'corrected')
  ) {
    return 'النص موثّق';
  }
  return RECOGNITION_LABELS[verse.recognition];
}

/** The outcome of a finished turn, including who accepted it. */
export function verdictLabel(turn: Pick<TurnView, 'verdict' | 'review'>): string {
  const by: Record<ReviewOutcome, string> = {
    accepted: 'قبله الخصم',
    expired: 'قُبل لانتهاء وقت المراجعة',
    library_bot: 'قبله الخصم الآلي',
    challenged: 'اعترض عليه الخصم',
  };
  if (turn.verdict === 'valid') return turn.review ? by[turn.review] : VERDICT_LABELS.valid;
  if (turn.verdict === 'accepted_unverified') {
    return turn.review ? `${by[turn.review]} دون توثيق` : VERDICT_LABELS.accepted_unverified;
  }
  return VERDICT_LABELS[turn.verdict];
}

export const RESULT_REASON_LABELS: Record<DuelResult['reason'], string> = {
  strikes: 'باستنفاد المحاولات',
  max_turns: 'بعد اكتمال الأدوار',
  forfeit: 'بانسحاب',
};

export type DuelStatus = 'lobby' | 'active' | 'finished' | 'abandoned' | 'cancelled';

export interface PlayerView {
  seat: Seat;
  kind: 'human' | 'library_bot';
  /** The practice opponent's level; null for people. */
  botLevel: BotLevel | null;
  name: string;
  handle: string | null;
  /** The person's profile picture (null for the library bot or when they have none). */
  avatarUrl: string | null;
  strikes: number;
  score: number;
  result: 'won' | 'lost' | 'draw' | 'abandoned' | null;
  rating: number | null;
}

export interface DuelProgressionView {
  ratingBefore: number;
  ratingAfter: number;
  ratingDelta: number;
  xpEarned: number;
  currentStreak: number;
  totalXp: number;
  seasonNameAr: string | null;
}

export interface CorpusRef {
  verseId: string;
  sadr: string;
  ajuz: string | null;
  poetName: string | null;
  poemTitle: string | null;
  poemSlug: string;
}

export interface VerseView {
  sadr: string;
  ajuz: string | null;
  recognition: RecitedVerse['recognition'];
  source: TextSource;
  /** The corpus verse it was identified as (verified or likely). */
  corpus: CorpusRef | null;
  /** Playback URL while the recording exists. */
  audioUrl: string | null;
  /** The recording existed but has been deleted. */
  audioDeleted: boolean;
}

export interface TurnView {
  number: number;
  seat: Seat;
  requiredLetter: string | null;
  verdict: Verdict;
  reason: InvalidReason | null;
  points: number;
  review: ReviewOutcome | null;
  verse: VerseView | null;
}

export interface CurrentTurnView {
  number: number;
  seat: Seat;
  requiredLetter: string | null;
  phase: Phase;
  deadline: string;
  pending: (VerseView & { problem: InvalidReason | null; canUseLibraryText: boolean }) | null;
}

export interface DuelView {
  id: string;
  status: DuelStatus;
  mode: DuelMode;
  isRanked: boolean;
  /** A ranked duel between friends: it moves their friends' rating, not the main one. */
  betweenFriends: boolean;
  rules: DuelRules;
  seq: number;
  /** Server clock when this view was built, to correct the browser's clock. */
  serverNow: string;
  viewerSeat: Seat;
  isCreator: boolean;
  /** Only for the creator while waiting for an opponent. */
  inviteCode: string | null;
  /** A challenge sent to one reader: who, and when it lapses (creator, while waiting). */
  invite: { handle: string; displayName: string; expiresAt: string } | null;
  players: [PlayerView, PlayerView | null];
  turn: CurrentTurnView | null;
  /** Newest first. */
  history: TurnView[];
  result: DuelResult | null;
  progression: DuelProgressionView | null;
  /** The speech provider is the development mock: recordings are not transcribed. */
  mockRecognizer: boolean;
  /** The viewer may record (consent given under the current terms). */
  canRecord: boolean;
  /** Sharing a finished duel as a public recap (null until it ends). */
  recap: RecapStatus | null;
}

export interface RecapStatus {
  /** The viewer agreed to publish, and whether with their recordings. */
  mine: { consented: boolean; includeAudio: boolean };
  /** Every other human player agreed (the library bot always does). */
  opponentConsented: boolean;
  /** Public now: every human player agreed. */
  isPublic: boolean;
  /** The viewer allows public sharing of recordings (needed to include audio). */
  sharesRecordings: boolean;
}

/** What a verse would be if sent now: shown before the player commits to it. */
export interface VersePreview {
  /** As the library has it (fully voweled) when it is found there for sure; else as given. */
  sadr: string;
  ajuz: string | null;
  recognition: VerseView['recognition'];
  /** The library verse it was matched to (sure or likely), and its text as the library has it. */
  library: {
    sadr: string;
    ajuz: string | null;
    poetName: string | null;
    poemTitle: string | null;
    verseId: string;
  } | null;
  canUseLibraryText: boolean;
  /** A rule it would break (wrong letter, already said, …); sending it anyway costs a strike. */
  problem: InvalidReason | null;
}

export type DuelActionResult =
  | { ok: true; view: DuelView }
  | { ok: false; message: string; code?: string; view?: DuelView | null };

export type VersePreviewResult =
  { ok: true; preview: VersePreview } | { ok: false; message: string; code?: string };

/** How long a challenge sent to a reader stays open: an hour to three days. */
export const INVITE_TTL_MINUTES = [60, 360, 1440, 4320] as const;
export const DEFAULT_INVITE_TTL_MINUTES = 1440;
