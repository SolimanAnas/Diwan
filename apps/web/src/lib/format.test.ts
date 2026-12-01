import { describe, expect, it } from 'vitest';
import {
  formatCount,
  formatHijriGregorian,
  formatInteger,
  POEM_FORMS,
  VERSE_FORMS,
} from './format';

describe('formatInteger', () => {
  it('uses Arabic-Indic digits by default and no grouping (years read naturally)', () => {
    expect(formatInteger(354)).toBe('٣٥٤');
    expect(formatInteger(1932)).toBe('١٩٣٢');
  });
});

describe('formatCount (Arabic number agreement)', () => {
  it.each([
    [1, 'بيت واحد'],
    [2, 'بيتان'],
    [3, '٣ أبيات'],
    [10, '١٠ أبيات'],
    [11, '١١ بيتًا'],
    [99, '٩٩ بيتًا'],
    [100, '١٠٠ بيت'],
  ])('%i → %s', (value, expected) => {
    expect(formatCount(value, VERSE_FORMS)).toBe(expected);
  });

  it('agrees feminine nouns too', () => {
    expect(formatCount(1, POEM_FORMS)).toBe('قصيدة واحدة');
    expect(formatCount(5, POEM_FORMS)).toBe('٥ قصائد');
  });
});

describe('formatHijriGregorian', () => {
  it('joins known calendars and returns null when neither is known', () => {
    expect(formatHijriGregorian(354, 965)).toBe('٣٥٤ هـ / ٩٦٥ م');
    expect(formatHijriGregorian(null, 1932)).toBe('١٩٣٢ م');
    expect(formatHijriGregorian(null, null)).toBeNull();
  });
});
