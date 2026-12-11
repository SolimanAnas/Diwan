import { FRAME_KEYS, type FrameKey } from '@workspace/db/rules';

export { FRAME_KEYS, type FrameKey };

/**
 * How a frame is obtained:
 * - `earned`: unlocked automatically when the reader's activity reaches `target`;
 * - `granted`: given by the team (a season's champion, a gem of the community, the founder);
 * - `soon`: shown locked until the feature that earns it exists.
 */
export type FrameAward = 'earned' | 'granted' | 'soon';

export interface FrameDef {
  key: FrameKey;
  titleAr: string;
  titleEn: string;
  /** How to earn it, in one short line (verbal nouns, so it reads right for every reader). */
  ruleAr: string;
  award: FrameAward;
  /** For earned frames: the count that unlocks it. */
  target?: number;
  /** Where the avatar window sits in the square artwork, as fractions of its side. */
  circle: { cx: number; cy: number; r: number };
}

export const FRAMES: readonly FrameDef[] = [
  {
    key: 'vip',
    titleAr: 'عضو VIP',
    titleEn: 'VIP Member',
    ruleAr: 'لأعضاء ديوان المميّزين.',
    award: 'granted',
    circle: { cx: 0.4988, cy: 0.6552, r: 0.2657 },
  },
  {
    key: 'crown',
    titleAr: 'تاج ديوان',
    titleEn: 'Diwan Crown',
    ruleAr: 'تصدُّر ترتيب موسم من مواسم السجال.',
    award: 'granted',
    circle: { cx: 0.5016, cy: 0.6222, r: 0.2906 },
  },
  {
    key: 'poetry-lover',
    titleAr: 'عاشق الشعر',
    titleEn: 'Poetry Lover',
    ruleAr: 'حفظ ٣٠ بيتًا أو قصيدة أو شاعرًا أو منشورًا.',
    award: 'earned',
    target: 30,
    circle: { cx: 0.5006, cy: 0.6334, r: 0.3133 },
  },
  {
    key: 'night-reader',
    titleAr: 'رفيق الليل',
    titleEn: 'Night Reader',
    ruleAr: 'النشر أو السجال في ٧ ليالٍ مختلفة، بين العاشرة مساءً والرابعة فجرًا.',
    award: 'earned',
    target: 7,
    circle: { cx: 0.4993, cy: 0.6379, r: 0.3092 },
  },
  {
    key: 'avid-reader',
    titleAr: 'القارئ النهم',
    titleEn: 'Avid Reader',
    ruleAr: 'لقرّاء المكتبة المداومين. يُفتح قريبًا.',
    award: 'soon',
    circle: { cx: 0.4994, cy: 0.6246, r: 0.322 },
  },
  {
    key: 'creative-spark',
    titleAr: 'شعلة الإبداع',
    titleEn: 'Creative Spark',
    ruleAr: 'جمع ٢٥ إعجابًا من القرّاء على شعرك وخواطرك.',
    award: 'earned',
    target: 25,
    circle: { cx: 0.4984, cy: 0.6432, r: 0.3049 },
  },
  {
    key: 'challenge-champion',
    titleAr: 'بطل التحدي',
    titleEn: 'Challenge Champion',
    ruleAr: 'الفوز في ٢٥ سجالًا.',
    award: 'earned',
    target: 25,
    circle: { cx: 0.4987, cy: 0.6303, r: 0.3165 },
  },
  {
    key: 'high-achiever',
    titleAr: 'عالي الهمة',
    titleEn: 'High Achiever',
    ruleAr: 'النشر أو السجال ٧ أيام متتالية.',
    award: 'earned',
    target: 7,
    circle: { cx: 0.501, cy: 0.6316, r: 0.3149 },
  },
  {
    key: 'verse-contributor',
    titleAr: 'راوي القصيد',
    titleEn: 'Verse Reciter',
    ruleAr: 'نشر ١٠ تسجيلات إلقاء.',
    award: 'earned',
    target: 10,
    circle: { cx: 0.498, cy: 0.6333, r: 0.3115 },
  },
  {
    key: 'host',
    titleAr: 'مضياف المجلس',
    titleEn: 'Majlis Host',
    ruleAr: 'استضافة ١٠ سجالات ينضمّ إليها خصوم.',
    award: 'earned',
    target: 10,
    circle: { cx: 0.5003, cy: 0.6328, r: 0.3111 },
  },
  {
    key: 'majlis-member',
    titleAr: 'أهل المجلس',
    titleEn: 'Majlis Member',
    ruleAr: 'المشاركة في المجلس بمنشور أو ردّ في ١٥ يومًا مختلفًا.',
    award: 'earned',
    target: 15,
    circle: { cx: 0.5012, cy: 0.6205, r: 0.3247 },
  },
  {
    key: 'gem',
    titleAr: 'جوهرة ديوان',
    titleEn: 'Diwan Gem',
    ruleAr: 'يهديه فريق ديوان لمن أثرى المجتمع.',
    award: 'granted',
    circle: { cx: 0.4979, cy: 0.6319, r: 0.3162 },
  },
  {
    key: 'founder',
    titleAr: 'مؤسس ديوان',
    titleEn: 'Diwan Founder',
    ruleAr: 'لمؤسس ديوان وحده.',
    award: 'granted',
    circle: { cx: 0.4987, cy: 0.6426, r: 0.3091 },
  },
  {
    key: 'ambassador',
    titleAr: 'سفير ديوان',
    titleEn: 'Diwan Ambassador',
    ruleAr: 'دعوة ٣ أصدقاء ينضمون إلى ديوان ويقرؤون فيه.',
    award: 'earned',
    target: 3,
    circle: { cx: 0.4989, cy: 0.6377, r: 0.3105 },
  },
];

export const FRAME_MAP = new Map<string, FrameDef>(FRAMES.map((frame) => [frame.key, frame]));

export function isFrameKey(value: unknown): value is FrameKey {
  return typeof value === 'string' && FRAME_MAP.has(value);
}

/** The artwork, at a size suited to how large the frame is drawn. */
export function frameImage(key: FrameKey, displayPx: number): string {
  return `/badges/${key}-${displayPx > 80 ? 512 : 160}.webp`;
}

/**
 * Whether a reader is a VIP right now: their email is on the permanent VIP list, or their
 * membership runs until a time that has not passed.
 */
export function isVipActive(
  vipUntil: Date | null | undefined,
  emailListed: boolean,
  now: Date = new Date(),
): boolean {
  return emailListed || (vipUntil != null && vipUntil.getTime() > now.getTime());
}

/** Longest run of consecutive dates in a sorted list of `YYYY-MM-DD` strings. */
export function longestDailyRun(sortedDays: readonly string[]): number {
  let best = 0;
  let run = 0;
  let previous: number | null = null;
  for (const day of sortedDays) {
    const time = Date.parse(`${day}T00:00:00Z`);
    run = previous !== null && time - previous === 86_400_000 ? run + 1 : 1;
    best = Math.max(best, run);
    previous = time;
  }
  return best;
}
