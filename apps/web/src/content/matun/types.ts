export type MatnField = 'tajweed' | 'qiraat' | 'hadith' | 'nahw' | 'logic';

export interface MatnVerse {
  /** Running number across the whole matn. */
  n: number;
  sadr: string;
  ajuz: string;
  /** Short original explanation of this verse. */
  note?: string;
  /** Commentary of al-Dabbaʿ quoted from the printed book, where available. */
  dabba?: string;
}

export interface MatnSection {
  id: string;
  title: string;
  /** Original explanation of the section. */
  sharh: string;
  points: string[];
  verses: MatnVerse[];
}

export interface MatnReciter {
  id: string;
  name: string;
  url: string;
  duration: number;
  /** [start, end] in seconds for each verse; present only for verse-timed recordings. */
  abyat?: [number, number][];
  /** One recording per section (a bab), when the reciter is split by chapter; `url` is then unused. */
  tracks?: { section: string; url: string; duration: number }[];
}

export interface MatnAudio {
  source: string;
  /** True when every verse has its own start and end in each recording. */
  timed: boolean;
  note?: string;
  reciters: MatnReciter[];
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
  audio?: MatnAudio;
}
