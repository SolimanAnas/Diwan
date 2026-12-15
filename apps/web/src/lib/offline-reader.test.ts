import { normalizeForSearch } from '@workspace/arabic';
import { describe, expect, it } from 'vitest';
import { normalizerSource, offlineReaderScript } from './offline-reader';
import { SNAPSHOT_DB, SNAPSHOT_STORE } from './offline-snapshots';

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

describe('offline reader script', () => {
  it('is valid JavaScript and reads the snapshot store the pages write to', () => {
    const script = offlineReaderScript();
    expect(() => new Function(script)).not.toThrow();
    expect(script).toContain(JSON.stringify(SNAPSHOT_DB));
    expect(script).toContain(JSON.stringify(SNAPSHOT_STORE));
    expect(script).toContain('موثّق في ديوان · الأرشيف الكامل');
    expect(script).not.toContain('poem.sourceTitle');
  });
});
