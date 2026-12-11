import { describe, expect, it } from 'vitest';
import { normalizeForSearch } from '@workspace/arabic';
import { poemSlugsNamed } from './poem-names';

const named = (q: string) => poemSlugsNamed(normalizeForSearch(q));

describe('poemSlugsNamed', () => {
  it('finds a poem by the name it is known by, whatever the spelling', () => {
    expect(named('لامية الطغرائي')).toEqual(['tughrai-lamiyyat-al-ajam']);
    expect(named('لاميّة العجم')).toEqual(['tughrai-lamiyyat-al-ajam']);
    expect(named('نونيه القحطاني')).toEqual(['al-qahtani-nuniyya']);
    expect(named('المنفرجة')).toEqual(['ibn-al-nahwi-al-munfarija']);
  });

  it('a partial name lists every poem it fits', () => {
    expect(named('لامية')).toEqual([
      'shanfara-lamiyyat-al-arab',
      'tughrai-lamiyyat-al-ajam',
      'ibn-al-wardi-lamiyya',
      'kab-banat-suad',
    ]);
    expect(named('البردة')).toEqual(['kab-banat-suad', 'busiri-burda', 'shawqi-nahj-al-burda']);
    expect(named('المعلقات')).toHaveLength(10);
  });

  it('a query that contains a name finds it', () => {
    expect(named('قصيدة البردة للبوصيري')).toContain('busiri-burda');
    expect(named('فتح عموريه لأبي تمام')).toEqual(['abu-tammam-amuriyya']);
  });

  it('ignores queries too short to name anything', () => {
    expect(named('لا')).toEqual([]);
    expect(named('')).toEqual([]);
  });
});
