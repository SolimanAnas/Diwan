import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor } from './feed-cursor';

describe('feed cursor', () => {
  it('round-trips, keeping microseconds', () => {
    const cursor = {
      createdAt: '2026-12-01T10:00:00.123456Z',
      id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
    };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it('still reads cursors written at millisecond precision', () => {
    const cursor = {
      createdAt: '2026-12-01T10:00:00.123Z',
      id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
    };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it('rejects anything else', () => {
    expect(decodeCursor(null)).toBeNull();
    expect(decodeCursor('')).toBeNull();
    expect(decodeCursor('not base64 !!')).toBeNull();
    expect(decodeCursor(Buffer.from('2026-12-01|not-a-uuid').toString('base64url'))).toBeNull();
    expect(
      decodeCursor(
        Buffer.from('yesterday|7c9e6679-7425-40de-944b-e07fc1f90ae7').toString('base64url'),
      ),
    ).toBeNull();
    expect(
      decodeCursor(
        Buffer.from('2026-13-45T99:00:00Z|7c9e6679-7425-40de-944b-e07fc1f90ae7').toString(
          'base64url',
        ),
      ),
    ).toBeNull();
    expect(decodeCursor('a'.repeat(500))).toBeNull();
  });
});
