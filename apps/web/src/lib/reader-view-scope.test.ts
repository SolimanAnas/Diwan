import { describe, expect, it } from 'vitest';
import { readerViewScope, scopedReaderValue } from './reader-view-scope';

describe('reader view scope', () => {
  it('never shows the previous account during sign-out, pending or a different login', () => {
    const alice = {
      scope: readerViewScope('alice', false),
      ids: ['private-verse'],
    };
    expect(scopedReaderValue(alice, readerViewScope('alice', false))).toEqual(alice);
    expect(scopedReaderValue(alice, readerViewScope(null, false))).toBeNull();
    expect(scopedReaderValue(alice, readerViewScope('alice', true))).toBeNull();
    expect(scopedReaderValue(alice, readerViewScope('bob', false))).toBeNull();
  });

  it('reloads account data when onboarding changes', () => {
    const before = { scope: readerViewScope('alice', false, true) };
    expect(scopedReaderValue(before, readerViewScope('alice', false, false))).toBeNull();
  });
});
