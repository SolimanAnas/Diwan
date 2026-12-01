/**
 * Reference data: literary periods, the sixteen classical meters, and common
 * poetic purposes. These are conventional, uncontroversial classifications.
 * Period boundaries and meter patterns are deliberately left empty until they
 * are added with citations in the editorial pass.
 */

export const ERAS = [
  { slug: 'jahili', nameAr: 'العصر الجاهلي', sortOrder: 1 },
  { slug: 'early-islamic', nameAr: 'عصر صدر الإسلام', sortOrder: 2 },
  { slug: 'umayyad', nameAr: 'العصر الأموي', sortOrder: 3 },
  { slug: 'abbasid', nameAr: 'العصر العباسي', sortOrder: 4 },
  { slug: 'andalusian', nameAr: 'الأندلس', sortOrder: 5 },
  { slug: 'mamluk', nameAr: 'العصر المملوكي', sortOrder: 6 },
  { slug: 'ottoman', nameAr: 'العصر العثماني', sortOrder: 7 },
  { slug: 'modern', nameAr: 'العصر الحديث', sortOrder: 8 },
] as const;

export const METERS = [
  { slug: 'tawil', nameAr: 'الطويل', sortOrder: 1 },
  { slug: 'madid', nameAr: 'المديد', sortOrder: 2 },
  { slug: 'basit', nameAr: 'البسيط', sortOrder: 3 },
  { slug: 'wafir', nameAr: 'الوافر', sortOrder: 4 },
  { slug: 'kamil', nameAr: 'الكامل', sortOrder: 5 },
  { slug: 'hazaj', nameAr: 'الهزج', sortOrder: 6 },
  { slug: 'rajaz', nameAr: 'الرجز', sortOrder: 7 },
  { slug: 'ramal', nameAr: 'الرمل', sortOrder: 8 },
  { slug: 'sari', nameAr: 'السريع', sortOrder: 9 },
  { slug: 'munsarih', nameAr: 'المنسرح', sortOrder: 10 },
  { slug: 'khafif', nameAr: 'الخفيف', sortOrder: 11 },
  { slug: 'mudari', nameAr: 'المضارع', sortOrder: 12 },
  { slug: 'muqtadab', nameAr: 'المقتضب', sortOrder: 13 },
  { slug: 'mujtathth', nameAr: 'المجتث', sortOrder: 14 },
  { slug: 'mutaqarib', nameAr: 'المتقارب', sortOrder: 15 },
  { slug: 'mutadarak', nameAr: 'المتدارك', sortOrder: 16 },
] as const;

export const THEMES = [
  { slug: 'ghazal', nameAr: 'غزل', sortOrder: 1 },
  { slug: 'madih', nameAr: 'مدح', sortOrder: 2 },
  { slug: 'ritha', nameAr: 'رثاء', sortOrder: 3 },
  { slug: 'hija', nameAr: 'هجاء', sortOrder: 4 },
  { slug: 'fakhr', nameAr: 'فخر', sortOrder: 5 },
  { slug: 'hamasa', nameAr: 'حماسة', sortOrder: 6 },
  { slug: 'hikma', nameAr: 'حكمة', sortOrder: 7 },
  { slug: 'wasf', nameAr: 'وصف', sortOrder: 8 },
  { slug: 'zuhd', nameAr: 'زهد', sortOrder: 9 },
  { slug: 'itidhar', nameAr: 'اعتذار', sortOrder: 10 },
  { slug: 'itab', nameAr: 'عتاب', sortOrder: 11 },
  { slug: 'watani', nameAr: 'شعر وطني', sortOrder: 12 },
] as const;

export type EraSlug = (typeof ERAS)[number]['slug'];
export type MeterSlug = (typeof METERS)[number]['slug'];
