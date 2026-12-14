import { normalizeForSearch } from '@workspace/arabic';

/**
 * The names famous poems are known by («لامية العرب», «البردة», «نونية القحطاني»…), which are
 * rarely their titles: a title here is usually the opening hemistich. Keyed by poem slug.
 * A name needs no diacritics or spelling care: both sides are normalised for search.
 */
export const POEM_NAMES: Readonly<Record<string, readonly string[]>> = {
  'imru-al-qays-muallaqa': ['معلقة امرئ القيس', 'معلقة امرؤ القيس', 'المعلقات'],
  'tarafa-muallaqa': ['معلقة طرفة', 'المعلقات'],
  'zuhayr-muallaqa': ['معلقة زهير', 'المعلقات'],
  'labid-muallaqa': ['معلقة لبيد', 'المعلقات'],
  'antara-muallaqa': ['معلقة عنترة', 'المعلقات'],
  'amr-bin-kulthum-muallaqa': ['معلقة عمرو بن كلثوم', 'المعلقات'],
  'harith-muallaqa': ['معلقة الحارث بن حلزة', 'المعلقات'],
  'al-asha-muallaqa': ['معلقة الأعشى', 'المعلقات'],
  'nabigha-muallaqa': ['معلقة النابغة', 'المعلقات'],
  'abid-muallaqa': ['معلقة عبيد بن الأبرص', 'المعلقات'],
  'shanfara-lamiyyat-al-arab': ['لامية العرب', 'لامية الشنفرى'],
  'tughrai-lamiyyat-al-ajam': ['لامية العجم', 'لامية الطغرائي'],
  'ibn-al-wardi-lamiyya': ['لامية ابن الوردي'],
  'kab-banat-suad': ['بانت سعاد', 'البردة النبوية لكعب', 'بردة كعب بن زهير', 'لامية كعب'],
  'busiri-burda': ['البردة', 'بردة البوصيري', 'ميمية البوصيري', 'الكواكب الدرية في مدح خير البرية'],
  'shawqi-nahj-al-burda': ['نهج البردة'],
  'shawqi-wulida-al-huda': ['الهمزية النبوية', 'همزية شوقي'],
  'shawqi-siniyya-andalus': ['سينية شوقي', 'الأندلسية'],
  'buhturi-suntu-nafsi': ['سينية البحتري', 'إيوان كسرى'],
  'al-qahtani-nuniyya': ['نونية القحطاني', 'النونية القحطانية', 'يا منزل الآيات والفرقان'],
  'ibn-zaydun-nuniyya': ['نونية ابن زيدون'],
  'rundi-li-kulli-shay': ['نونية أبي البقاء الرندي', 'رثاء الأندلس', 'مرثية الأندلس'],
  'busti-unwan-al-hikam': ['عنوان الحكم', 'نونية البستي'],
  'ibn-al-nahwi-al-munfarija': ['المنفرجة', 'القصيدة المنفرجة', 'أم الفرج'],
  'ibn-durayd-maqsura': ['المقصورة', 'مقصورة ابن دريد', 'المقصورة الدريدية'],
  'ibn-zurayq-la-tadhalihi': ['يتيمة ابن زريق', 'عينية ابن زريق'],
  'abu-tammam-amuriyya': ['فتح عمورية', 'عمورية', 'بائية أبي تمام'],
  'abu-firas-araka': ['رائية أبي فراس'],
  'tihami-hukm-al-maniyya': ['رائية التهامي', 'رثاء التهامي لابنه'],
  'maarri-ghayr-mujdin': ['دالية المعري'],
  'hafiz-al-umariyya': ['العمرية', 'عمرية حافظ'],
  'hafiz-al-lugha': ['اللغة العربية تنعى حظها', 'قصيدة اللغة العربية'],
  'hafiz-misr-tatahaddath': ['مصر تتحدث عن نفسها'],
  'shabbi-iradat-al-hayat': ['إرادة الحياة'],
  'abu-al-hasan-al-anbari-uluwwun-fi-al-hayat': ['رثاء ابن بقية', 'علو في الحياة وفي الممات'],
};

/** Shorter queries ("ال", "لا") would name half the list. */
const MIN_QUERY_LENGTH = 3;

const NORMALISED: readonly (readonly [slug: string, names: readonly string[]])[] = Object.entries(
  POEM_NAMES,
).map(([slug, names]) => [slug, names.map((name) => normalizeForSearch(name))]);

/**
 * Slugs of poems known by a name that contains the query («لامية» → every lamiyya), or whose
 * name the query contains («قصيدة البردة للبوصيري» → the Burda). `qNorm` is already normalised.
 */
export function poemSlugsNamed(qNorm: string): string[] {
  if (qNorm.length < MIN_QUERY_LENGTH) return [];
  return NORMALISED.filter(([, names]) =>
    names.some((name) => name.includes(qNorm) || qNorm.includes(name)),
  ).map(([slug]) => slug);
}
