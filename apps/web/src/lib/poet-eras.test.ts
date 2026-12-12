import {
  correctPoetEra,
  correctedPoetEraSlug,
  poetEraOrder,
} from '@workspace/archive-client/poet-eras';
import { expect, test } from 'vitest';

test('corrects public archive identities without changing their dates', () => {
  const archive = {
    slug: 's2-poet-77',
    eraSlug: 'jahili',
    eraName: 'العصر الجاهلي',
    deathYearAh: 80,
  };
  expect(correctPoetEra(archive)).toMatchObject({
    eraSlug: 'umayyad',
    eraName: 'العصر الأموي',
    deathYearAh: 80,
  });
  expect(archive.eraSlug).toBe('jahili');
});

test('reconciles curated and archive aliases and preserves other records', () => {
  expect(correctedPoetEraSlug('s2-poet-203')).toBe(correctedPoetEraSlug('ruba-bin-al-ajjaj'));
  expect(correctedPoetEraSlug('constructor')).toBeUndefined();
  const labid = { slug: 'labid-bin-rabia', eraSlug: 'early-islamic', eraName: 'عصر صدر الإسلام' };
  expect(correctPoetEra(labid)).toBe(labid);
  expect(poetEraOrder('umayyad-abbasid')).toBeGreaterThan(poetEraOrder('umayyad'));
  expect(poetEraOrder('umayyad-abbasid')).toBeLessThan(poetEraOrder('abbasid'));
  expect(poetEraOrder('ayyubid')).toBeLessThan(poetEraOrder('mamluk'));
});

test('moves the poets whose archive tag contradicts their biography, once per identity', () => {
  const eras = (slugs: string[]) => slugs.map(correctedPoetEraSlug);
  expect(eras(['s2-poet-824', 's2-poet-874'])).toEqual(['andalusian', 'andalusian']);
  expect(eras(['s2-poet-37', 's2-poet-50', 's2-poet-400'])).toEqual(['jahili', 'jahili', 'jahili']);
  // Two records for الأعشى must land in the same era.
  expect(correctedPoetEraSlug('s2-poet-47')).toBe('jahili');
});
