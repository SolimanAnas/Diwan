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
    key: 'crown',
    titleAr: 'تاج ديوان',
    titleEn: 'Diwan Crown',
    ruleAr: 'تصدُّر ترتيب موسم من مواسم السجال.',
    award: 'granted',
    circle: { cx: 0.5, cy: 0.6997, r: 0.2324 },
  },
  {
    key: 'poetry-lover',
    titleAr: 'عاشق الشعر',
    titleEn: 'Poetry Lover',
    ruleAr: 'حفظ ٣٠ بيتًا أو قصيدة أو شاعرًا أو منشورًا.',
    award: 'earned',
    target: 30,
    circle: { cx: 0.5, cy: 0.675, r: 0.2696 },
  },
  {
    key: 'night-reader',
    titleAr: 'رفيق الليل',
    titleEn: 'Night Reader',
    ruleAr: 'النشر أو السجال في ٧ ليالٍ مختلفة، بين العاشرة مساءً والرابعة فجرًا.',
    award: 'earned',
    target: 7,
    circle: { cx: 0.5, cy: 0.6781, r: 0.2689 },
  },
  {
    key: 'avid-reader',
    titleAr: 'القارئ النهم',
    titleEn: 'Avid Reader',
    ruleAr: 'لقرّاء المكتبة المداومين. يُفتح قريبًا.',
    award: 'soon',
    circle: { cx: 0.5, cy: 0.676, r: 0.2709 },
  },
  {
    key: 'creative-spark',
    titleAr: 'شعلة الإبداع',
    titleEn: 'Creative Spark',
    ruleAr: 'جمع ٢٥ إعجابًا من القرّاء على شعرك وخواطرك.',
    award: 'earned',
    target: 25,
    circle: { cx: 0.5, cy: 0.6875, r: 0.2601 },
  },
  {
    key: 'challenge-champion',
    titleAr: 'بطل التحدي',
    titleEn: 'Challenge Champion',
    ruleAr: 'الفوز في ٢٥ سجالًا.',
    award: 'earned',
    target: 25,
    circle: { cx: 0.4991, cy: 0.6595, r: 0.2705 },
  },
  {
    key: 'high-achiever',
    titleAr: 'عالي الهمة',
    titleEn: 'High Achiever',
    ruleAr: 'النشر أو السجال ٧ أيام متتالية.',
    award: 'earned',
    target: 7,
    circle: { cx: 0.5, cy: 0.6646, r: 0.2719 },
  },
  {
    key: 'verse-contributor',
    titleAr: 'راوي القصيد',
    titleEn: 'Verse Contributor',
    ruleAr: 'نشر ١٠ تسجيلات إلقاء.',
    award: 'earned',
    target: 10,
    circle: { cx: 0.5009, cy: 0.6691, r: 0.271 },
  },
  {
    key: 'majlis-member',
    titleAr: 'أهل المجلس',
    titleEn: 'Majlis Member',
    ruleAr: 'المشاركة في المجلس بمنشور أو ردّ في ١٥ يومًا مختلفًا.',
    award: 'earned',
    target: 15,
    circle: { cx: 0.4991, cy: 0.6646, r: 0.2688 },
  },
  {
    key: 'ambassador',
    titleAr: 'سفير ديوان',
    titleEn: 'Diwan Ambassador',
    ruleAr: 'دعوة الأصدقاء إلى ديوان فيبقون معنا. يُفتح مع الدعوات قريبًا.',
    award: 'soon',
    circle: { cx: 0.5, cy: 0.6646, r: 0.2731 },
  },
  {
    key: 'gem',
    titleAr: 'جوهرة ديوان',
    titleEn: 'Diwan Gem',
    ruleAr: 'يهديه فريق ديوان لمن أثرى المجتمع.',
    award: 'granted',
    circle: { cx: 0.5, cy: 0.6798, r: 0.2635 },
  },
  {
    key: 'founder',
    titleAr: 'مؤسس ديوان',
    titleEn: 'Diwan Founder',
    ruleAr: 'لمؤسس ديوان وحده.',
    award: 'granted',
    circle: { cx: 0.5009, cy: 0.7041, r: 0.2284 },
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
