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
