/*
 * Duel types, options and labels for the local duel. The same names and
 * wording as the full app (apps/web/src/lib/duels/shared.ts), which this
 * mirrors rather than imports, because that file lives with the server code.
 */
export const BOT_LEVELS = ['easy', 'medium', 'hard'] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];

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
    name: 'الفحل',
    blurb: 'لا يسهو، ويختار أبياتًا تنتهي بأصعب الحروف.',
    tone: 'red',
  },
};

export const BOT_NOTE = 'خصم افتراضي يجيب من أبيات المكتبة';

export const TURN_SECONDS_OPTIONS = [45, 60, 90] as const;
export const STRIKE_OPTIONS = [1, 2, 3] as const;

export const DUEL_LETTERS = [
  'ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص',
  'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي',
] as const; // prettier-ignore

export const MODE_LABELS = { last_letter: 'بآخر حرف', same_letter: 'بحرف واحد' } as const;

export const MODE_DESCRIPTIONS = {
  last_letter:
    'يبدأ كل بيت بآخر حرف نطق به خصمك: «غشينا» تنتهي بالنون، و«تعرفي» بالفاء. حرف العلة في آخر البيت لا يُحسب إلا إذا كان من أصل الكلمة.',
  same_letter: 'تبدأ الأبيات كلها بحرف تختاره الآن.',
} as const;

export const VERDICT_LABELS = {
  valid: 'مقبول وموثّق',
  accepted_unverified: 'قبله الخصم دون توثيق',
  disputed: 'اعترض عليه الخصم',
  invalid: 'مخالف للقواعد',
  timed_out: 'انتهى الوقت',
  passed: 'تخطّى الدور',
} as const;

export const REASON_LABELS = {
  wrong_letter: 'لا يبدأ بالحرف المطلوب',
  repeated: 'سبق إنشاده في هذا السجال',
} as const;

export const RECOGNITION_LABELS = {
  verified: 'موثّق',
  likely: 'مرجّح',
  none: 'غير موثّق',
  failed: 'لم يُتعرّف على شيء',
} as const;

export const RESULT_REASON_LABELS = {
  strikes: 'باستنفاد المحاولات',
  max_turns: 'بعد اكتمال الأدوار',
  forfeit: 'بانسحاب',
} as const;
