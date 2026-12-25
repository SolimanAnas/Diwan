import { describe, expect, it } from 'vitest';
import { isKnownGuest, readerViewScope, scopedReaderValue } from './reader-view-scope';

/** The scope after each session answer, as `useReader` keeps it between renders. */
function scopesOver(answers: [userId: string | null, pending: boolean][]): string[] {
  let guest = false;
  return answers.map(([userId, pending]) => {
    guest = isKnownGuest(guest, userId, pending);
    return readerViewScope(userId, pending && !guest);
  });
}

describe('reader view scope', () => {
  it('keeps a guest view while the session is checked again', () => {
    expect(
      scopesOver([
        [null, true],
        [null, false],
        [null, true],
        [null, false],
      ]),
    ).toEqual(['pending', 'guest', 'guest', 'guest']);
  });

  it('still changes the view on sign-in, account switch and sign-out', () => {
    expect(
      scopesOver([
        [null, false],
        [null, true],
        ['alice', false],
        ['bob', false],
        [null, false],
      ]),
    ).toEqual(['guest', 'guest', 'account:alice:ready', 'account:bob:ready', 'guest']);
    // With no answer after an account, the reader is unknown: never a guest, never that account.
    expect(
      scopesOver([
        [null, false],
        ['alice', false],
        [null, true],
      ]),
    ).toEqual(['guest', 'account:alice:ready', 'pending']);
  });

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
