/**
 * App-only editorial readings of the corpus tags. Rules are identity-specific;
 * a death year or a keyword in a biography is never a reassignment rule.
 * See docs/poet-era-review.md before adding a slug.
 */
export const POET_ERAS = {
  jahili: { nameAr: 'العصر الجاهلي', order: 1 },
  'early-islamic': { nameAr: 'عصر صدر الإسلام', order: 2 },
  umayyad: { nameAr: 'العصر الأموي', order: 3 },
  'umayyad-abbasid': { nameAr: 'من الأموي إلى العباسي', order: 3.5 },
  abbasid: { nameAr: 'العصر العباسي', order: 4 },
  andalusian: { nameAr: 'الأندلس', order: 5 },
  ayyubid: { nameAr: 'العصر الأيوبي', order: 5.5 },
  mamluk: { nameAr: 'العصر المملوكي', order: 6 },
  ottoman: { nameAr: 'العصر العثماني', order: 7 },
  modern: { nameAr: 'العصر الحديث', order: 8 },
} as const;

export const POET_ERA_CORRECTIONS: Readonly<Record<string, keyof typeof POET_ERAS>> = {
  's2-poet-198': 'early-islamic', // أبو الأسود الدؤلي (archive duplicate)
  's2-poet-170': 'umayyad', // هدبة بن الخشرم
  's2-poet-10002': 'early-islamic', // عدي بن حاتم
  's2-poet-1359': 'umayyad', // أرطاة بن سهية
  's2-poet-10051': 'early-islamic', // أنس بن زنيم
  's2-poet-116': 'umayyad', // القتال الكلابي
  's2-poet-828': 'early-islamic', // النجاشي الحارثي
  's2-poet-135': 'early-islamic', // عمرو بن الأهتم
  's2-poet-132': 'early-islamic', // عبد الله بن الزبعرى
  's2-poet-10018': 'umayyad-abbasid', // أبو عطاء السندي
  's2-poet-77': 'umayyad', // الأقيشر الأسدي
  's2-poet-10017': 'umayyad', // البعيث المجاشعي
  's2-poet-210': 'umayyad', // العجاج
  's2-poet-827': 'early-islamic', // كعب بن مالك
  's2-poet-822': 'abbasid', // السيد الحميري
  's2-poet-677': 'andalusian', // ابن زهر الحفيد
  's2-poet-1742': 'umayyad-abbasid', // أبو حية النميري
  'abu-hayya-al-numayri': 'umayyad-abbasid',
  's2-poet-203': 'umayyad-abbasid', // رؤبة بن العجاج
  'ruba-bin-al-ajjaj': 'umayyad-abbasid',
  's2-poet-10016': 'umayyad-abbasid', // مطيع بن إياس
  'muti-bin-iyas': 'umayyad-abbasid',
  's2-poet-740': 'umayyad-abbasid', // ابن هرمة
  's2-poet-51': 'umayyad-abbasid', // ابن ميادة
  's2-poet-1191': 'abbasid', // حماد عجرد
  's2-poet-10020': 'abbasid', // العماني الراجز
  's2-poet-75': 'early-islamic', // النابغة الجعدي
  's2-poet-824': 'andalusian', // ابن الحداد الأندلسي
  's2-poet-874': 'andalusian', // ابن حريق البلنسي
  's2-poet-37': 'jahili', // دريد بن الصمة
  's2-poet-50': 'jahili', // أمية بن أبي الصلت
  's2-poet-400': 'jahili', // صيفي بن الأسلت
  's2-poet-47': 'jahili', // الأعشى الكبير (the same poet as al-asha, already jahili)
  'baha-al-din-zuhayr': 'ayyubid',
  'ibn-al-farid': 'ayyubid',
};

interface PoetEraRow {
  slug: string;
  eraSlug: string | null;
  eraName: string | null;
  eraOrder?: number | null;
}

export function correctedPoetEraSlug(slug: string) {
  return Object.hasOwn(POET_ERA_CORRECTIONS, slug) ? POET_ERA_CORRECTIONS[slug] : undefined;
}

export function correctPoetEra<T extends PoetEraRow>(poet: T) {
  const correction = correctedPoetEraSlug(poet.slug);
  if (!correction) return poet;
  const { nameAr, order } = POET_ERAS[correction];
  return { ...poet, eraSlug: correction, eraName: nameAr, eraOrder: order };
}

export function poetEraOrder(slug: string | null) {
  return slug && Object.hasOwn(POET_ERAS, slug)
    ? POET_ERAS[slug as keyof typeof POET_ERAS].order
    : 999;
}
