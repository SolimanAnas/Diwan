import { getBrand } from '@workspace/brand';

const { numberingSystem } = getBrand();

const integerFormat = new Intl.NumberFormat('ar', { numberingSystem, useGrouping: false });
const groupedIntegerFormat = new Intl.NumberFormat('ar', { numberingSystem, useGrouping: true });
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

/** The era name as shown in lists (every era reads «العصر …»). */
export function eraDisplayName(name: string): string {
  return name === 'الأندلس' ? 'العصر الأندلسي' : name;
}

/** A year or count in the brand's numbering system (Arabic-Indic by default). */
export function formatInteger(value: number): string {
  // Years and line numbers stay ungrouped (١٩٣٢); corpus-sized counts are grouped (١,٠٤١,٣٦٥).
  // The Arabic thousands separator (U+066C ٬) sits high in Amiri and IBM Plex Sans Arabic
  // and reads as an apostrophe, so a baseline comma is used instead.
  if (Math.abs(value) < 10000) return integerFormat.format(value);
  return groupedIntegerFormat.format(value).replaceAll('٬', ',');
}

export function formatMonthYear(date: Date): string {
  return monthYearFormat.format(date);
}

export function formatDate(date: Date): string {
  return dayMonthYearFormat.format(date);
}

/**
 * Known years, e.g. «٣٥٤ هـ / ٩٦٥ م», or whichever part is known; null when neither is.
 * Years before the Hijra are stored as negative numbers (a pre-Islamic poet who died 79 years
 * before it is -79) and read «٧٩ ق.هـ»; a bare minus sign in Arabic text reads as a stray dash.
 */
export function formatHijriGregorian(ah: number | null, ce: number | null): string | null {
  const parts: string[] = [];
  if (ah !== null) parts.push(ah < 0 ? `${formatInteger(-ah)} ق.هـ` : `${formatInteger(ah)} هـ`);
  if (ce !== null) parts.push(ce < 0 ? `${formatInteger(-ce)} ق.م` : `${formatInteger(ce)} م`);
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

/** A streak in days: «يوم واحد»، «يومين»، «٣ أيام»، «١١ يومًا». */
export function formatStreakDays(days: number): string {
  if (days === 1) return 'سلسلة يوم واحد';
  if (days === 2) return 'سلسلة يومين';
  if (days <= 10) return `سلسلة ${formatInteger(days)} أيام`;
  return `سلسلة ${formatInteger(days)} يومًا`;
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

export const POET_FORMS: CountForms = {
  one: 'شاعر واحد',
  two: 'شاعران',
  few: 'شعراء',
  many: 'شاعرًا',
  other: 'شاعر',
};

export const RESULT_FORMS: CountForms = {
  one: 'نتيجة واحدة',
  two: 'نتيجتان',
  few: 'نتائج',
  many: 'نتيجة',
  other: 'نتيجة',
};

export const MEMBER_FORMS: CountForms = {
  one: 'عضو واحد',
  two: 'عضوان',
  few: 'أعضاء',
  many: 'عضوًا',
  other: 'عضو',
};

export const GROUP_FORMS: CountForms = {
  one: 'مجموعة واحدة',
  two: 'مجموعتان',
  few: 'مجموعات',
  many: 'مجموعة',
  other: 'مجموعة',
};

export const REPORT_FORMS: CountForms = {
  one: 'بلاغ واحد',
  two: 'بلاغان',
  few: 'بلاغات',
  many: 'بلاغًا',
  other: 'بلاغ',
};

// The numbering system goes in the locale tag (the options type does not declare it).
const relativeFormat = new Intl.RelativeTimeFormat(`ar-u-nu-${numberingSystem}`, {
  numeric: 'auto',
  style: 'long',
});

/** «قبل ٥ دقائق»، «أمس»، or a date for anything older than a week. */
export function formatRelativeTime(date: Date, now: Date = new Date()): string {
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return 'الآن';
  if (abs < 3600) return relativeFormat.format(Math.round(seconds / 60), 'minute');
  if (abs < 86_400) return relativeFormat.format(Math.round(seconds / 3600), 'hour');
  if (abs < 7 * 86_400) return relativeFormat.format(Math.round(seconds / 86_400), 'day');
  return formatDate(date);
}

export const FOLLOWER_FORMS = {
  one: 'متابِع واحد',
  two: 'متابِعان',
  few: 'متابِعين',
  many: 'متابِعًا',
  other: 'متابِع',
};

export const POST_FORMS = {
  one: 'منشور واحد',
  two: 'منشوران',
  few: 'منشورات',
  many: 'منشورًا',
  other: 'منشور',
};

export const REPLY_FORMS = {
  one: 'ردّ واحد',
  two: 'ردّان',
  few: 'ردود',
  many: 'ردًّا',
  other: 'ردّ',
};
