import { normalizeForSearch, phoneticKey } from '@workspace/arabic';
import { describe, expect, it } from 'vitest';
import {
  alignmentScore,
  editDistance,
  matchVerse,
  wordSimilarity,
  type MatchCandidate,
} from '../src';

function candidate(id: string, sadr: string, ajuz: string, verified = true): MatchCandidate {
  return {
    id,
    sadrNorm: normalizeForSearch(sadr),
    ajuzNorm: normalizeForSearch(ajuz),
    textNorm: normalizeForSearch(`${sadr} ${ajuz}`),
    phoneticKey: phoneticKey(`${sadr} ${ajuz}`),
    verified,
  };
}

// Public-domain verses from the seed.
const corpus = [
  candidate('mutanabbi-khayl', 'الخَيْلُ وَاللَّيْلُ وَالبَيْداءُ تَعْرِفُني', 'وَالسَّيْفُ وَالرُّمْحُ وَالقِرْطاسُ وَالقَلَمُ'),
  candidate('mutanabbi-qadr', 'عَلى قَدْرِ أَهْلِ العَزْمِ تَأْتي العَزائِمُ', 'وَتَأْتي عَلى قَدْرِ الكِرامِ المَكارِمُ'),
  candidate('imru-qifa', 'قِفا نَبْكِ مِنْ ذِكْرى حَبيبٍ وَمَنْزِلِ', 'بِسِقْطِ اللِّوى بَيْنَ الدَّخولِ فَحَوْمَلِ'),
  candidate('imru-wuqufan', 'وُقوفًا بِها صَحْبي عَلَيَّ مَطِيَّهُمْ', 'يَقولونَ لا تَهْلِكْ أَسًى وَتَجَمَّلِ'),
  candidate('tarafa-wuqufan', 'وُقوفًا بِها صَحْبي عَلَيَّ مَطِيَّهُمْ', 'يَقولونَ لا تَهْلِكْ أَسًى وَتَجَلَّدِ'),
  candidate('shabbi-shaab', 'إِذا الشَّعْبُ يَوْمًا أَرادَ الحَياةَ', 'فَلا بُدَّ أَنْ يَسْتَجيبَ القَدَرْ'),
  candidate('shafii-ayyam', 'دَعِ الأَيّامَ تَفْعَل ما تَشاءُ', 'وَطِبْ نَفْسًا إِذا حَكَمَ القَضاءُ', false),
];

describe('similarity primitives', () => {
  it('computes edit distance and word similarity', () => {
    expect(editDistance('القلم', 'القلم')).toBe(0);
    expect(editDistance('ومنزل', 'ومنزلي')).toBe(1);
    expect(wordSimilarity('السيف', 'السيف')).toBe(1);
    expect(wordSimilarity('ومنزل', 'ومنزلي')).toBeCloseTo(5 / 6, 5);
  });

  it('rewards the same words in the same order', () => {
    expect(alignmentScore(['ا', 'ب', 'ج'], ['ا', 'ب', 'ج'])).toBe(1);
    expect(alignmentScore(['ا', 'ب', 'ج'], ['ج', 'ب', 'ا'])).toBeLessThan(0.5);
    expect(alignmentScore([], ['ا'])).toBe(0);
  });
});

describe('matchVerse', () => {
  it('verifies an exact diacritised verse', () => {
    const result = matchVerse(
      { sadr: 'الخَيْلُ وَاللَّيْلُ وَالبَيْداءُ تَعْرِفُني', ajuz: 'وَالسَّيْفُ وَالرُّمْحُ وَالقِرْطاسُ وَالقَلَمُ' },
      corpus,
    );
    expect(result.decision).toBe('verified');
    expect(result.best?.candidate.id).toBe('mutanabbi-khayl');
    expect(result.best?.score).toBeCloseTo(1, 5);
  });

  it('verifies plain text with spelling variants (no diacritics, hamza, teh marbuta)', () => {
    const result = matchVerse(
      { sadr: 'اذا الشعب يوما اراد الحياه', ajuz: 'فلا بد ان يستجيب القدر' },
      corpus,
    );
    expect(result.decision).toBe('verified');
    expect(result.best?.candidate.id).toBe('shabbi-shaab');
  });

  it('tolerates a typing slip in one word', () => {
    const result = matchVerse(
      { sadr: 'الخيل والليل والبيدا تعرفني', ajuz: 'والسيف والرمح والقرطاس والقلم' },
      corpus,
    );
    expect(result.decision).toBe('verified');
    expect(result.best!.score).toBeGreaterThanOrEqual(0.9);
  });

  it('tolerates recitation-style elongation and recognition errors', () => {
    const result = matchVerse(
      { sadr: 'قفا نبكي من زكرى حبيب ومنزلي', ajuz: 'بسقط اللوى بين الدخول فحوملي' },
      corpus,
    );
    expect(result.best?.candidate.id).toBe('imru-qifa');
    expect(result.decision).toBe('verified');
  });

  it('identifies a verse from one hemistich, or from the whole verse on one line', () => {
    const sadrOnly = matchVerse({ sadr: 'على قدر أهل العزم تأتي العزائم', ajuz: null }, corpus);
    expect(sadrOnly.decision).toBe('verified');
    expect(sadrOnly.best?.coverage).toBe('sadr');

    const oneLine = matchVerse(
      { sadr: 'على قدر أهل العزم تأتي العزائم وتأتي على قدر الكرام المكارم', ajuz: null },
      corpus,
    );
    expect(oneLine.best?.coverage).toBe('verse');
    expect(oneLine.decision).toBe('verified');
  });

  it('refuses to choose between two poems that share a hemistich', () => {
    const result = matchVerse({ sadr: 'وقوفا بها صحبي علي مطيهم', ajuz: null }, corpus);
    expect(result.decision).toBe('likely');
    expect(result.alternatives.map((a) => a.candidate.id).sort()).toEqual([
      'imru-wuqufan',
      'tarafa-wuqufan',
    ]);
  });

  it('separates them once the distinguishing hemistich is given', () => {
    const result = matchVerse(
      { sadr: 'وقوفا بها صحبي علي مطيهم', ajuz: 'يقولون لا تهلك أسى وتجلد' },
      corpus,
    );
    expect(result.decision).toBe('verified');
    expect(result.best?.candidate.id).toBe('tarafa-wuqufan');
  });

  it('never verifies against an unverified corpus record, however exact', () => {
    const result = matchVerse(
      { sadr: 'دع الأيام تفعل ما تشاء', ajuz: 'وطب نفسا إذا حكم القضاء' },
      corpus,
    );
    expect(result.best?.candidate.id).toBe('shafii-ayyam');
    expect(result.decision).toBe('likely');
  });

  it('suggests, but does not verify, a loosely similar verse', () => {
    const result = matchVerse({ sadr: 'على قدر أهل العلم تأتي المكارم', ajuz: null }, corpus);
    expect(result.decision).not.toBe('verified');
  });

  it('finds nothing for unrelated text', () => {
    const result = matchVerse({ sadr: 'هذا سطر لا علاقة له بأي بيت', ajuz: null }, corpus);
    expect(result).toEqual({ decision: 'none', best: null, alternatives: [] });
  });

  it('finds nothing when there are no candidates', () => {
    expect(matchVerse({ sadr: 'قفا نبك', ajuz: null }, []).decision).toBe('none');
  });
});
