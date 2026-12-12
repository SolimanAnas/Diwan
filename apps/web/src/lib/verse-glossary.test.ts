import { describe, expect, it } from 'vitest';
import { verseGlossSegments } from './verse-gloss-segments';
import { getVerseGlosses } from './verse-glossary';

const slug = 'antara-bin-shaddad-s2-42-113';
const sadr = 'وَإِذا الجَبانُ نَهاكَ يَومَ كَريهَةٍ';
const ajuz = 'خَوفاً عَلَيكَ مِنَ اِزدِحامِ الجَحفَلِ';

describe('contextual verse glosses', () => {
  it('uses the poem and both halves, never a homograph alone', () => {
    expect(getVerseGlosses('another-poem', sadr, ajuz)).toBeUndefined();
    expect(getVerseGlosses(slug, sadr, 'بيت مختلف فيه الجحفل')).toBeUndefined();
    expect(getVerseGlosses(slug, sadr, null)).toBeUndefined();
    expect(getVerseGlosses(slug, sadr, ajuz)).toHaveLength(2);
    expect(
      getVerseGlosses(slug, 'وإذا الجبان نهاك يوم كريهة', 'خوفا عليك من ازدحام الجحفل'),
    ).toEqual(getVerseGlosses(slug, sadr, ajuz));
  });

  it('preserves the original vocalized text, spacing and punctuation', () => {
    const original = 'يَومَ كَرِيهَةٍ،  الكَرِيهَةُ … الجَحفَلِ!';
    const glosses = getVerseGlosses(slug, sadr, ajuz)!;
    const segments = verseGlossSegments(original, glosses, 'sadr');
    expect(segments.map((segment) => segment.text).join('')).toBe(original);
    expect(segments.filter((segment) => segment.gloss).map((segment) => segment.text)).toEqual([
      'يَومَ كَرِيهَةٍ',
    ]);
    expect(verseGlossSegments(ajuz, glosses, 'ajuz').find((segment) => segment.gloss)?.text).toBe(
      'الجَحفَلِ',
    );
  });
});

it('chooses the longest phrase and never joins words across punctuation', () => {
  const sadr = 'قِفا نَبْكِ مِنْ ذِكْرى حَبيبٍ وَمَنْزِلِ';
  const ajuz = 'بِسِقْطِ اللِّوى بَيْنَ الدَّخولِ فَحَوْمَلِ';
  const [phrase] = getVerseGlosses('imru-al-qays-muallaqa', sadr, ajuz)!.filter(
    (gloss) => gloss.half === 'ajuz',
  );
  expect(phrase?.surface).toBe('بسقط اللوى');
  const short = { ...phrase!, surface: 'بسقط' };
  const text = 'بِسِقْطِ  اللِّوى، بِسِقْطِ، اللِّوى';
  const segments = verseGlossSegments(text, [short, phrase!], 'ajuz');
  expect(segments.map(({ text }) => text).join('')).toBe(text);
  expect(segments.filter(({ gloss }) => gloss).map(({ text, gloss }) => [text, gloss])).toEqual([
    ['بِسِقْطِ  اللِّوى', phrase],
    ['بِسِقْطِ', short],
  ]);
});
