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
