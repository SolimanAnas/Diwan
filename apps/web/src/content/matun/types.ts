export type MatnField = 'tajweed' | 'hadith' | 'nahw' | 'logic';

export interface MatnVerse {
  /** Running number across the whole matn. */
  n: number;
  sadr: string;
  ajuz: string;
  /** Short original explanation of this verse. */
  note?: string;
}

export interface MatnSection {
  id: string;
  title: string;
  /** Original explanation of the section. */
  sharh: string;
  points: string[];
  verses: MatnVerse[];
}

export interface Matn {
  slug: string;
  title: string;
  fullTitle: string;
  author: string;
  authorNote: string;
  field: MatnField;
  fieldLabel: string;
  meter: string;
  level: string;
  summary: string;
  whyLearn: string;
  intro: string;
  howToStudy: string[];
  verseCount: number;
  source: string;
  sections: MatnSection[];
}
