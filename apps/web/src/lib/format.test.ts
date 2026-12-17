import { describe, expect, it } from 'vitest';
import {
  GROUP_FORMS,
  MEMBER_FORMS,
  POEM_FORMS,
  VERSE_FORMS,
  formatCount,
  formatHijriGregorian,
  formatInteger,
  formatRelativeTime,
} from './format';

describe('formatInteger', () => {
  it('uses Arabic-Indic digits by default and no grouping (years read naturally)', () => {
    expect(formatInteger(354)).toBe('٣٥٤');
    expect(formatInteger(1932)).toBe('١٩٣٢');
  });

  it('groups counts of five digits or more', () => {
    expect(formatInteger(1041365)).toBe('١,٠٤١,٣٦٥');
    expect(formatInteger(9999)).toBe('٩٩٩٩');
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

  it('counts group members and groups', () => {
    expect(formatCount(1, MEMBER_FORMS)).toBe('عضو واحد');
    expect(formatCount(2, MEMBER_FORMS)).toBe('عضوان');
    expect(formatCount(7, MEMBER_FORMS)).toBe('٧ أعضاء');
    expect(formatCount(25, MEMBER_FORMS)).toBe('٢٥ عضوًا');
    expect(formatCount(3, GROUP_FORMS)).toBe('٣ مجموعات');
  });
});

describe('formatHijriGregorian', () => {
  it('joins known calendars and returns null when neither is known', () => {
    expect(formatHijriGregorian(354, 965)).toBe('٣٥٤ هـ / ٩٦٥ م');
    expect(formatHijriGregorian(null, 1932)).toBe('١٩٣٢ م');
    expect(formatHijriGregorian(null, null)).toBeNull();
  });

  it('writes years before the Hijra as «ق.هـ», never with a minus sign', () => {
    expect(formatHijriGregorian(-79, 545)).toBe('٧٩ ق.هـ / ٥٤٥ م');
    expect(formatHijriGregorian(-79, null)).toBe('٧٩ ق.هـ');
    expect(formatHijriGregorian(null, -50)).toBe('٥٠ ق.م');
  });
});

describe('formatRelativeTime', () => {
  const now = new Date('2026-12-01T12:00:00Z');
  it('reads naturally in Arabic', () => {
    expect(formatRelativeTime(new Date('2026-12-01T11:59:50Z'), now)).toBe('الآن');
    expect(formatRelativeTime(new Date('2026-12-01T11:55:00Z'), now)).toContain('٥');
    expect(formatRelativeTime(new Date('2026-11-30T12:00:00Z'), now)).toBe('أمس');
    expect(formatRelativeTime(new Date('2026-11-01T12:00:00Z'), now)).toBe(
      formatRelativeTime(new Date('2026-11-01T12:00:00Z'), new Date('2027-01-01T00:00:00Z')),
    );
  });
});
