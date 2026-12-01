import { describe, expect, it } from 'vitest';
import { bioSchema, createProfileSchema, displayNameSchema, handleSchema } from './profile-rules';

describe('handleSchema', () => {
  it('accepts lowercase latin letters, digits and underscores, normalising case', () => {
    expect(handleSchema.parse('Al_Mutanabbi')).toBe('al_mutanabbi');
    expect(handleSchema.parse('  poet99 ')).toBe('poet99');
  });

  it.each([
    ['too short', 'ab'],
    ['too long', 'a'.repeat(21)],
    ['spaces', 'has space'],
    ['Arabic letters (lookalike-spoofable in URLs)', 'شاعر'],
    ['punctuation', 'poet.name'],
    ['reserved', 'admin'],
    ['reserved, mixed case', 'Settings'],
  ])('rejects %s', (_label, value) => {
    expect(handleSchema.safeParse(value).success).toBe(false);
  });
});

describe('displayNameSchema', () => {
  it('allows Arabic names and collapses whitespace', () => {
    expect(displayNameSchema.parse('  أبو   الطيب ')).toBe('أبو الطيب');
  });

  it('strips invisible direction marks that could disguise a name', () => {
    expect(displayNameSchema.parse('\u202Eأحمد\u200F')).toBe('أحمد');
  });

  it('rejects empty and over-long names', () => {
    expect(displayNameSchema.safeParse('   ').success).toBe(false);
    expect(displayNameSchema.safeParse('ا'.repeat(51)).success).toBe(false);
  });
});

describe('bioSchema', () => {
  it('turns an empty bio into null', () => {
    expect(bioSchema.parse('   ')).toBeNull();
  });

  it('keeps line breaks and enforces the limit', () => {
    expect(bioSchema.parse('سطر\r\nسطر')).toBe('سطر\nسطر');
    expect(bioSchema.safeParse('ب'.repeat(281)).success).toBe(false);
  });
});

describe('createProfileSchema', () => {
  it('validates both fields together', () => {
    expect(createProfileSchema.parse({ handle: 'Reader_1', displayName: 'قارئ' })).toEqual({
      handle: 'reader_1',
      displayName: 'قارئ',
    });
  });
});
