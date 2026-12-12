import { describe, expect, it } from 'vitest';
import { buildGlossaryReviewQueue, type QueuePoem } from './glossary-review-queue';

const pilot: QueuePoem = {
  slug: 'antara-bin-shaddad-s2-42-113',
  titleAr: 'حكّم سيوفك',
  verses: [
    {
      sadr: 'وَإِذا الجَبانُ نَهاكَ يَومَ كَريهَةٍ',
      ajuz: 'خَوفاً عَلَيكَ مِنَ اِزدِحامِ الجَحفَلِ',
    },
  ],
};

describe('glossary editorial queue', () => {
  it('skips covered contexts and offers existing glosses as references for new contexts', () => {
    const other = {
      slug: 'another-poem',
      titleAr: 'قصيدة أخرى',
      verses: [{ sadr: 'رأيتُ الجَحفَلَ', ajuz: 'في تلك الديار' }],
    };
    const result = buildGlossaryReviewQueue([pilot, other], {
      limit: 20,
      minPoems: 2,
      skipCommon: 180,
      terms: ['الجحفل'],
    });
    expect(result.status).toBe('for_editorial_review_only');
    expect(result.candidates).toMatchObject([
      {
        term: 'الجحفل',
        distinctPoems: 1,
        pendingOccurrences: 1,
        examples: [{ slug: 'another-poem', position: 1, half: 'sadr', surface: 'الجَحفَلَ' }],
        existingGlosses: [{ headword: 'الجَحْفَل', source: { label: 'لسان العرب، مادة جحفل' } }],
      },
    ]);
  });

  it('preserves vocalized phrases and never joins terms across punctuation or halves', () => {
    const verses = [
      { sadr: 'قِفا  نَبْكِ', ajuz: 'هذا بيت تام' },
      { sadr: 'قِفا، نَبْكِ', ajuz: 'هذا بيت آخر' },
      { sadr: 'قِفا', ajuz: 'نَبْكِ' },
      { sadr: 'قِفا نَبْكِ', ajuz: null },
    ];
    const result = buildGlossaryReviewQueue([{ slug: 'poem', titleAr: 'القصيدة', verses }], {
      limit: 5,
      minPoems: 1,
      skipCommon: 0,
      terms: ['قفا نبك'],
    });
    expect(result.fullVersesScanned).toBe(3);
    expect(result.candidates).toMatchObject([
      { term: 'قفا نبك', pendingOccurrences: 1, examples: [{ position: 1, surface: 'قِفا  نَبْكِ' }] },
    ]);
  });
});
