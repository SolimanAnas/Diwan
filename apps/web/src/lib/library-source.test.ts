import { describe, expect, it } from 'vitest';
import {
  chooseLibraryView,
  gateFromStatus,
  hasArchiveHint,
  isCuratedHit,
  type ArchiveStatusLike,
} from './library-source';

const status = (over: Partial<ArchiveStatusLike> = {}): ArchiveStatusLike => ({
  supported: true,
  installed: true,
  ...over,
});

describe('hasArchiveHint', () => {
  it('accepts only the exact value the client writes', () => {
    expect(hasArchiveHint('1')).toBe(true);
    for (const value of [undefined, null, '', '0', 'true', 'yes', ' 1']) {
      expect(hasArchiveHint(value)).toBe(false);
    }
  });
});

describe('gateFromStatus', () => {
  it('is checking until the worker has answered', () => {
    expect(gateFromStatus(null)).toBe('checking');
  });
  it('is ready only for a supported, installed, undamaged archive', () => {
    expect(gateFromStatus(status())).toBe('ready');
  });
  it.each([
    ['unsupported browser', status({ supported: false })],
    ['nothing installed', status({ installed: false })],
    ['evicted or corrupt', status({ installed: false, damaged: true })],
    ['installed but flagged damaged', status({ damaged: true })],
  ])('is unavailable for %s', (_label, value) => {
    expect(gateFromStatus(value)).toBe('unavailable');
  });
});

describe('chooseLibraryView', () => {
  it('without a hint is always the curated library, whatever the client reports', () => {
    for (const gate of ['checking', 'ready', 'unavailable'] as const) {
      expect(chooseLibraryView(false, gate)).toBe('curated');
    }
  });
  it('with a hint shows a neutral shell while the archive is being validated', () => {
    expect(chooseLibraryView(true, 'checking')).toBe('archive-shell');
  });
  it('with a hint uses the archive only once it validates', () => {
    expect(chooseLibraryView(true, 'ready')).toBe('archive');
  });
  it('treats a stale hint (archive evicted or damaged) as curated', () => {
    expect(chooseLibraryView(true, 'unavailable')).toBe('curated-fallback');
  });
});

describe('isCuratedHit', () => {
  const keys = new Set(['a-poem:3']);
  it('trusts the server answer, matched by slug and position', () => {
    expect(isCuratedHit(keys, 'a-poem:3', 'unreviewed')).toBe(true);
    expect(isCuratedHit(keys, 'a-poem:4', 'verified')).toBe(false);
  });
  it('falls back to the archive status when the server cannot be asked', () => {
    expect(isCuratedHit(null, 'a-poem:3', 'verified')).toBe(true);
    expect(isCuratedHit(null, 'a-poem:3', 'unreviewed')).toBe(false);
  });
});
