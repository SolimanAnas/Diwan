import { describe, expect, it } from 'vitest';
import { poetryLinesSchema, postInputSchema } from './post-rules';

describe('poetryLinesSchema', () => {
  it('drops empty lines, trims, and keeps single-line verses', () => {
    expect(
      poetryLinesSchema.parse([
        { sadr: '  قفا نبك  ', ajuz: ' من ذكرى حبيب ' },
        { sadr: '', ajuz: '' },
        { sadr: 'سطر من شعر التفعيلة', ajuz: '' },
      ]),
    ).toEqual([
      { sadr: 'قفا نبك', ajuz: 'من ذكرى حبيب' },
      { sadr: 'سطر من شعر التفعيلة', ajuz: null },
    ]);
  });

  it('requires at least one line, a sadr per line, and Arabic text', () => {
    expect(poetryLinesSchema.safeParse([{ sadr: '', ajuz: '' }]).success).toBe(false);
    expect(poetryLinesSchema.safeParse([{ sadr: '', ajuz: 'عجز وحده' }]).success).toBe(false);
    expect(poetryLinesSchema.safeParse([{ sadr: 'hello', ajuz: 'world' }]).success).toBe(false);
  });

  it('strips invisible direction marks', () => {
    expect(poetryLinesSchema.parse([{ sadr: '\u202Eقفا\u200F', ajuz: null }])[0]?.sadr).toBe('قفا');
  });

  it('limits line count and hemistich length', () => {
    const many = Array.from({ length: 61 }, () => ({ sadr: 'بيت', ajuz: 'بيت' }));
    expect(poetryLinesSchema.safeParse(many).success).toBe(false);
    expect(poetryLinesSchema.safeParse([{ sadr: 'ب'.repeat(201), ajuz: null }]).success).toBe(
      false,
    );
  });
});

describe('postInputSchema', () => {
  it('accepts a thought and rejects an empty one', () => {
    expect(postInputSchema.parse({ kind: 'thought', body: ' خاطرة ', replyToId: '' })).toEqual({
      kind: 'thought',
      body: 'خاطرة',
      replyToId: null,
    });
    expect(postInputSchema.safeParse({ kind: 'thought', body: '  ', replyToId: '' }).success).toBe(
      false,
    );
  });

  it('accepts a typed verse with an optional claimed poet', () => {
    const parsed = postInputSchema.parse({
      kind: 'verse',
      libraryVerseId: '',
      lines: [{ sadr: 'صدر البيت', ajuz: 'عجز البيت' }],
      confirmedVerseId: '',
      claimedPoet: ' المتنبي ',
      caption: '',
      replyToId: '',
    });
    expect(parsed).toMatchObject({ kind: 'verse', claimedPoet: 'المتنبي', caption: null });
  });

  it('rejects unknown kinds and malformed ids', () => {
    expect(postInputSchema.safeParse({ kind: 'poem', body: 'x' }).success).toBe(false);
    expect(
      postInputSchema.safeParse({ kind: 'thought', body: 'x', replyToId: 'not-a-uuid' }).success,
    ).toBe(false);
  });
});
