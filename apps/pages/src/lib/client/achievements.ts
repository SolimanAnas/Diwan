export interface AchievementDef {
  key: string;
  titleAr: string;
  descriptionAr: string;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { key: 'first_win', titleAr: 'أول انتصار', descriptionAr: 'حقّقت فوزك الأول في السجال.' },
  { key: 'streak_3', titleAr: 'ثلاثية متتالية', descriptionAr: 'ثلاثة انتصارات متتالية.' },
  { key: 'streak_5', titleAr: 'خماسية متتالية', descriptionAr: 'خمسة انتصارات متتالية.' },
  { key: 'ranked_10', titleAr: 'منافس متمرّس', descriptionAr: 'أتممت ١٠ سجالات مُصنّفة.' },
  { key: 'rank_knight', titleAr: 'فارس القافية', descriptionAr: 'بلغت تصنيف ١٢٠٠ فأكثر.' },
  { key: 'rank_prince', titleAr: 'أمير الشعر', descriptionAr: 'بلغت تصنيف ١٤٠٠ فأكثر.' },
  { key: 'rank_legend', titleAr: 'أسطورة الديوان', descriptionAr: 'بلغت تصنيف ١٦٠٠ فأكثر.' },
];

export const ACHIEVEMENT_MAP = new Map(ACHIEVEMENTS.map((a) => [a.key, a]));

export function unlockedAchievementKeys(stats: {
  wins: number;
  rankedPlayed: number;
  bestStreak: number;
  peakRating: number;
}): string[] {
  const keys: string[] = [];
  if (stats.wins >= 1) keys.push('first_win');
  if (stats.bestStreak >= 3) keys.push('streak_3');
  if (stats.bestStreak >= 5) keys.push('streak_5');
  if (stats.rankedPlayed >= 10) keys.push('ranked_10');
  if (stats.peakRating >= 1200) keys.push('rank_knight');
  if (stats.peakRating >= 1400) keys.push('rank_prince');
  if (stats.peakRating >= 1600) keys.push('rank_legend');
  return keys;
}
