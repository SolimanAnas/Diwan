import tuhfa from './tuhfa-al-atfal.json';
import bayquniyya from './bayquniyya.json';
import jazariyya from './jazariyya.json';
import sullam from './sullam-munauraq.json';
import ajurrumiyya from './nazm-ajurrumiyya.json';
import alfiyya from './alfiyyat-ibn-malik.json';
import shatibiyya from './shatibiyya.json';
import type { Matn, MatnField } from './types';

export type { Matn, MatnAudio, MatnField, MatnReciter, MatnSection, MatnVerse } from './types';

/** Display order: the beginner's route through the sciences. */
export const MATUN: Matn[] = [
  tuhfa,
  jazariyya,
  bayquniyya,
  ajurrumiyya,
  alfiyya,
  sullam,
  shatibiyya,
] as Matn[];

export const MATN_FIELDS: { id: MatnField; label: string }[] = [
  { id: 'tajweed', label: 'التجويد وعلوم القرآن' },
  { id: 'qiraat', label: 'القراءات' },
  { id: 'hadith', label: 'مصطلح الحديث' },
  { id: 'nahw', label: 'النحو' },
  { id: 'logic', label: 'المنطق' },
];

export function getMatn(slug: string): Matn | undefined {
  return MATUN.find((matn) => matn.slug === slug);
}

export { normalizeArabic } from './types-client';
