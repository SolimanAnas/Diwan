import { normalizeForSearch } from '@workspace/arabic';
import { describe, expect, it } from 'vitest';
import { normalizerSource } from './offline-reader';

// The offline page cannot import the shared package, so it carries a generated
// copy of the search normaliser. It must agree with normalizeForSearch exactly.
const offlineNorm = new Function(`${normalizerSource()}\nreturn norm;`)() as (t: string) => string;

describe('offline reader normaliser', () => {
  it.each([
    'إِذَا الشَّعْبُ يَوْمًا أَرَادَ الْحَيَاةَ',
    'اذا الشعب يوما اراد الحياه',
    'مَسْؤُول مسئول شَيْءٌ شيئ',
    'عــــلى ظَهْرِ ٱلْبَحْرِ ١٢٣ ۴۵',
    'ﻻ يَعْلَمُ ‏الغَيْبَ‏ إلا هو، (والله) أعلم!',
    'HELLO World  ، مرحبًا',
    '',
  ])('matches normalizeForSearch for %j', (sample) => {
    expect(offlineNorm(sample)).toBe(normalizeForSearch(sample));
  });
});
