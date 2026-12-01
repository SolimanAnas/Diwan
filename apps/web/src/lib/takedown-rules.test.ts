import { describe, expect, it } from 'vitest';
import { takedownSchema } from './takedown-rules';

const valid = {
  claimantName: 'صاحب الحق',
  claimantEmail: 'owner@example.org',
  claimantRelationship: 'owner',
  workDescription: 'ديوان معاصر صدر سنة ٢٠٢٠، والحقوق محفوظة.',
  targetUrls: 'https://example.org/poems/a\nhttps://example.org/verses/b',
  goodFaith: 'on',
};

describe('takedownSchema', () => {
  it('accepts a complete request and splits the links into a list', () => {
    expect(takedownSchema.parse(valid).targetUrls).toEqual([
      'https://example.org/poems/a',
      'https://example.org/verses/b',
    ]);
  });

  it('requires the good-faith statement', () => {
    expect(takedownSchema.safeParse({ ...valid, goodFaith: undefined }).success).toBe(false);
  });

  it('requires at least one real link and rejects non-web schemes', () => {
    expect(takedownSchema.safeParse({ ...valid, targetUrls: '   ' }).success).toBe(false);
    expect(takedownSchema.safeParse({ ...valid, targetUrls: 'javascript:alert(1)' }).success).toBe(
      false,
    );
  });

  it('rejects an unknown relationship and a malformed email', () => {
    expect(takedownSchema.safeParse({ ...valid, claimantRelationship: 'fan' }).success).toBe(false);
    expect(takedownSchema.safeParse({ ...valid, claimantEmail: 'not-an-email' }).success).toBe(
      false,
    );
  });
});
