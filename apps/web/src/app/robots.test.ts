import { describe, expect, it } from 'vitest';
import robots from './robots';

const rules = [robots().rules].flat();
const disallowed = rules.flatMap((rule) => rule.disallow ?? []);

/** The rules are plain prefixes, matched against the path and its query. */
const isBlocked = (path: string) => disallowed.some((prefix) => path.startsWith(prefix));

describe('robots.txt', () => {
  it('has one rule set, for every crawler, made of plain prefixes', () => {
    expect(rules.map((rule) => rule.userAgent)).toEqual(['*']);
    expect(disallowed.filter((prefix) => /[*$]/u.test(prefix))).toEqual([]);
  });

  it.each([
    '/api/library/refresh',
    '/sign-in',
    '/sign-in?next=%2Fverses%2F1',
    '/library?q=%D9%82%D9%81%D8%A7',
    '/library?meter=tawil&page=2',
  ])('asks crawlers to skip %s', (path) => {
    expect(isBlocked(path)).toBe(true);
  });

  it.each([
    '/',
    '/library',
    '/library/topics',
    '/library/topics/love',
    '/poems/mutanabbi-ala-qadr',
    '/poets',
    '/poets/imru-al-qays',
    '/verses/00000000-0000-4000-8000-000000000000',
    '/sitemap.xml',
  ])('leaves %s open', (path) => {
    expect(isBlocked(path)).toBe(false);
  });
});
