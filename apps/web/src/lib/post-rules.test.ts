import { describe, expect, it } from 'vitest';
import {
  parseImageAlt,
  parseImageAlts,
  parseImageIds,
  poetryLinesSchema,
  POST_IMAGES_PER_POST,
  postInputSchema,
} from './post-rules';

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

  it('accepts an optional recording on verses and own poetry, not on thoughts', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    expect(
      postInputSchema.parse({
        kind: 'original',
        lines: [{ sadr: 'بيت من نظمي', ajuz: null }],
        caption: '',
        replyToId: '',
        audioAssetId: id,
      }),
    ).toMatchObject({ kind: 'original', audioAssetId: id });
    expect(
      postInputSchema.parse({
        kind: 'original',
        lines: [{ sadr: 'بيت من نظمي', ajuz: null }],
        caption: '',
        replyToId: '',
        audioAssetId: '',
      }),
    ).toMatchObject({ audioAssetId: null });
    expect(
      postInputSchema.safeParse({
        kind: 'verse',
        libraryVerseId: '',
        lines: [{ sadr: 'صدر', ajuz: 'عجز' }],
        audioAssetId: 'not-a-uuid',
      }).success,
    ).toBe(false);
    expect(
      postInputSchema.parse({ kind: 'thought', body: 'خاطرة', replyToId: '', audioAssetId: id }),
    ).not.toHaveProperty('audioAssetId');
  });

  it('rejects unknown kinds and malformed ids', () => {
    expect(postInputSchema.safeParse({ kind: 'poem', body: 'x' }).success).toBe(false);
    expect(
      postInputSchema.safeParse({ kind: 'thought', body: 'x', replyToId: 'not-a-uuid' }).success,
    ).toBe(false);
  });
});

describe('parseImageIds', () => {
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

  it('keeps order and ignores empty entries', () => {
    expect(parseImageIds(['', id(2), id(1), ''])).toEqual({ ok: true, ids: [id(2), id(1)] });
    expect(parseImageIds([])).toEqual({ ok: true, ids: [] });
  });

  it('rejects too many, duplicated or malformed ids', () => {
    const many = Array.from({ length: POST_IMAGES_PER_POST + 1 }, (_, i) => id(i + 1));
    expect(parseImageIds(many).ok).toBe(false);
    expect(parseImageIds([id(1), id(1)]).ok).toBe(false);
    expect(parseImageIds(['not-an-id']).ok).toBe(false);
  });
});

describe('parseImageAlt', () => {
  it('trims a description and treats an empty one as none', () => {
    expect(parseImageAlt('  نخلة على شاطئ  ')).toEqual({ ok: true, alt: 'نخلة على شاطئ' });
    expect(parseImageAlt('   ')).toEqual({ ok: true, alt: null });
    expect(parseImageAlt(null)).toEqual({ ok: true, alt: null });
  });

  it('rejects a description longer than the limit', () => {
    expect(parseImageAlt('أ'.repeat(300)).ok).toBe(true);
    expect(parseImageAlt('أ'.repeat(301))).toEqual({
      ok: false,
      message: 'وصف الصورة أطول من 300 حرف.',
    });
  });

  it('reads one description per picture', () => {
    const form: Record<string, string> = { 'imageAlt:a': 'قمر', 'imageAlt:b': '' };
    const parsed = parseImageAlts(['a', 'b', 'c'], (name) => form[name]);
    expect(parsed.ok && [...parsed.alts]).toEqual([
      ['a', 'قمر'],
      ['b', null],
      ['c', null],
    ]);
  });
});
