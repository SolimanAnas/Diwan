import { describe, expect, it } from 'vitest';
import { safeNextPath } from './safe-next';

describe('safeNextPath', () => {
  it('keeps paths on this site, with their query string', () => {
    expect(safeNextPath('/duels')).toBe('/duels');
    expect(safeNextPath('/library?q=%D8%B4&page=2')).toBe('/library?q=%D8%B4&page=2');
    expect(safeNextPath(['/feed', '/x'])).toBe('/feed');
  });

  it('refuses empty values and other sites', () => {
    for (const value of [
      undefined,
      null,
      '',
      'duels',
      'https://evil.com',
      '//evil.com',
      '/\\evil.com',
    ]) {
      expect(safeNextPath(value)).toBeNull();
    }
  });

  it('refuses tabs, line breaks and backslashes that a browser would fold into another host', () => {
    for (const value of [
      '/\t/evil.com',
      '/\n/evil.com',
      '/\r/evil.com',
      '/a\\b',
      '/\u0000/x',
      '/\u007f',
    ]) {
      expect(safeNextPath(value)).toBeNull();
    }
  });
});
