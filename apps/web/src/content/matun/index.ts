import tuhfa from './tuhfa-al-atfal.json';
import bayquniyya from './bayquniyya.json';
import jazariyya from './jazariyya.json';
import sullam from './sullam-munauraq.json';
import ajurrumiyya from './nazm-ajurrumiyya.json';
import type { Matn, MatnField } from './types';

export type { Matn, MatnAudio, MatnField, MatnReciter, MatnSection, MatnVerse } from './types';

/** Display order: the beginner's route through the sciences. */
export const MATUN: Matn[] = [tuhfa, jazariyya, bayquniyya, ajurrumiyya, sullam] as Matn[];

export const MATN_FIELDS: { id: MatnField; label: string }[] = [
  { id: 'tajweed', label: 'التجويد وعلوم القرآن' },
  { id: 'hadith', label: 'مصطلح الحديث' },
  { id: 'nahw', label: 'النحو' },
  { id: 'logic', label: 'المنطق' },
];

export function getMatn(slug: string): Matn | undefined {
  return MATUN.find((matn) => matn.slug === slug);
}

/** Letters only: drops vowel marks and tatweel and folds common letter variants. */
export function normalizeArabic(text: string): string {
  return text
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}
