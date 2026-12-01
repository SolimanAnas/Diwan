import { getBrand } from '@workspace/brand';

const { numberingSystem } = getBrand();

const integerFormat = new Intl.NumberFormat('ar', { numberingSystem, useGrouping: false });
const monthYearFormat = new Intl.DateTimeFormat('ar', {
  numberingSystem,
  calendar: 'gregory',
  year: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const dayMonthYearFormat = new Intl.DateTimeFormat('ar', {
  numberingSystem,
  calendar: 'gregory',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});

/** A year or count in the brand's numbering system (Arabic-Indic by default). */
export function formatInteger(value: number): string {
  return integerFormat.format(value);
}

export function formatMonthYear(date: Date): string {
  return monthYearFormat.format(date);
}

export function formatDate(date: Date): string {
  return dayMonthYearFormat.format(date);
}

/** "٣٥٤ هـ / ٩٦٥ م", or whichever part is known; null when neither is. */
export function formatHijriGregorian(ah: number | null, ce: number | null): string | null {
  const parts: string[] = [];
  if (ah !== null) parts.push(`${formatInteger(ah)} هـ`);
  if (ce !== null) parts.push(`${formatInteger(ce)} م`);
  return parts.length > 0 ? parts.join(' / ') : null;
}

interface CountForms {
  /** e.g. «بيت واحد» */
  one: string;
  /** e.g. «بيتان» */
  two: string;
  /** 3–10, e.g. «أبيات» */
  few: string;
  /** 11–99, e.g. «بيتًا» */
  many: string;
  /** 0, 100, 101–102 and the like, e.g. «بيت» */
  other: string;
}

const pluralRules = new Intl.PluralRules('ar');

/** A count with the noun in the right Arabic form: «بيتان»، «٣ أبيات»، «١١ بيتًا». */
export function formatCount(value: number, forms: CountForms): string {
  switch (pluralRules.select(value)) {
    case 'one':
      return forms.one;
    case 'two':
      return forms.two;
    case 'few':
      return `${formatInteger(value)} ${forms.few}`;
    case 'many':
      return `${formatInteger(value)} ${forms.many}`;
    default:
      return `${formatInteger(value)} ${forms.other}`;
  }
}

export const VERSE_FORMS: CountForms = {
  one: 'بيت واحد',
  two: 'بيتان',
  few: 'أبيات',
  many: 'بيتًا',
  other: 'بيت',
};

export const POEM_FORMS: CountForms = {
  one: 'قصيدة واحدة',
  two: 'قصيدتان',
  few: 'قصائد',
  many: 'قصيدة',
  other: 'قصيدة',
};

export const RESULT_FORMS: CountForms = {
  one: 'نتيجة واحدة',
  two: 'نتيجتان',
  few: 'نتائج',
  many: 'نتيجة',
  other: 'نتيجة',
};

export const REPORT_FORMS: CountForms = {
  one: 'بلاغ واحد',
  two: 'بلاغان',
  few: 'بلاغات',
  many: 'بلاغًا',
  other: 'بلاغ',
};
