import { describe, expect, it } from 'vitest';
import { SUPPORT_EMAIL } from './site-info';
import {
  TAKEDOWN_BUSY_MESSAGE,
  TAKEDOWN_IP_MESSAGE,
  TAKEDOWNS_PER_HOUR,
  TAKEDOWNS_PER_IP_PER_HOUR,
  takedownSchema,
} from './takedown-rules';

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

describe('takedown flood guard', () => {
  it('points a blocked rights-holder to the support address, so the cap cannot shut them out', () => {
    expect(TAKEDOWN_BUSY_MESSAGE).toContain(SUPPORT_EMAIL);
  });

  it('keeps a cap high enough for real traffic and finite enough to stop a flood', () => {
    expect(TAKEDOWNS_PER_HOUR).toBeGreaterThanOrEqual(10);
    expect(TAKEDOWNS_PER_HOUR).toBeLessThanOrEqual(200);
  });

  it('keeps the per-visitor cap well below the global one, so one source cannot fill it alone', () => {
    expect(TAKEDOWNS_PER_IP_PER_HOUR).toBeLessThan(TAKEDOWNS_PER_HOUR / 2);
    expect(TAKEDOWN_IP_MESSAGE).toContain(SUPPORT_EMAIL);
  });
});
