import { describe, expect, it } from 'vitest';
import { hasContent, parseDraft } from './drafts';

const now = Date.UTC(2026, 11, 16);
const draft = {
  kind: 'thought' as const,
  body: 'خاطرة لم تكتمل',
  caption: '',
  claimedPoet: '',
  lines: [],
};

describe('drafts', () => {
  it('reads back a recent draft', () => {
    expect(parseDraft(JSON.stringify({ ...draft, savedAt: now - 1000 }), now)).toMatchObject({
      kind: 'thought',
      body: 'خاطرة لم تكتمل',
    });
  });

  it('drops stale, empty and malformed drafts', () => {
    const week = 7 * 24 * 60 * 60 * 1000;
    expect(parseDraft(JSON.stringify({ ...draft, savedAt: now - week - 1 }), now)).toBeNull();
    expect(parseDraft(JSON.stringify({ ...draft, body: ' ', savedAt: now }), now)).toBeNull();
    expect(parseDraft(JSON.stringify({ ...draft, kind: 'poll', savedAt: now }), now)).toBeNull();
    expect(parseDraft('{not json', now)).toBeNull();
    expect(parseDraft(null, now)).toBeNull();
  });

  it('counts a half-written verse as content', () => {
    expect(hasContent({ ...draft, body: '', lines: [{ sadr: '', ajuz: 'عجز' }] })).toBe(true);
    expect(hasContent({ ...draft, body: '', lines: [{ sadr: ' ', ajuz: '' }] })).toBe(false);
  });
});
