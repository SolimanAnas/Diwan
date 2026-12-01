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
  Seat,
  Verdict,
} from '@workspace/duel-engine';

export type { DuelMode, InvalidReason, Phase, Seat, Verdict };

export const TURN_SECONDS_OPTIONS = [45, 60, 90] as const;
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

export const MODE_LABELS: Record<DuelMode, string> = {
  last_letter: 'بحرف الرويّ',
  same_letter: 'بحرف واحد',
};

export const MODE_DESCRIPTIONS: Record<DuelMode, string> = {
  last_letter: 'يبدأ كل بيت بالحرف الذي ختم به خصمك بيته.',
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

export const RESULT_REASON_LABELS: Record<DuelResult['reason'], string> = {
  strikes: 'باستنفاد المحاولات',
  max_turns: 'بعد اكتمال الأدوار',
  forfeit: 'بانسحاب',
};

export type DuelStatus = 'lobby' | 'active' | 'finished' | 'abandoned' | 'cancelled';

export interface PlayerView {
  seat: Seat;
  kind: 'human' | 'library_bot';
  name: string;
  handle: string | null;
  strikes: number;
  score: number;
  result: 'won' | 'lost' | 'draw' | 'abandoned' | null;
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
  inputMode: RecitedVerse['inputMode'];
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
  verse: VerseView | null;
}

export interface CurrentTurnView {
  number: number;
  seat: Seat;
  requiredLetter: string | null;
  phase: Phase;
  deadline: string;
  pending: (VerseView & { problem: InvalidReason | null }) | null;
}

export interface DuelView {
  id: string;
  status: DuelStatus;
  mode: DuelMode;
  rules: DuelRules;
  seq: number;
  /** Server clock when this view was built, to correct the browser's clock. */
  serverNow: string;
  viewerSeat: Seat;
  isCreator: boolean;
  /** Only for the creator while waiting for an opponent. */
  inviteCode: string | null;
  players: [PlayerView, PlayerView | null];
  turn: CurrentTurnView | null;
  /** Newest first. */
  history: TurnView[];
  result: DuelResult | null;
  /** The speech provider is the development mock: recordings are not transcribed. */
  mockRecognizer: boolean;
  /** The viewer may record (consent given under the current terms). */
  canRecord: boolean;
}

export type DuelActionResult =
  { ok: true; view: DuelView } | { ok: false; message: string; view?: DuelView | null };
