import { describe, expect, it } from 'vitest';
import { selectPoems, type CorpusFile } from '../src/corpus-import';

const verse = { sadr: 'عَلى قَدْرِ أَهْلِ العَزْمِ تَأْتي العَزائِمُ' };

function poem(key: string, poet: string | undefined, source: string): CorpusFile['poems'][number] {
  return {
    key,
    poet,
    form: 'classical',
    completeness: 'complete',
    source,
    textOrigin: 'editorial_transcription',
    rightsStatus: 'public_domain',
    attributionConfidence: 'established',
    verification: { status: 'unreviewed' },
    publish: true,
    verses: [verse],
  };
}

const corpus: CorpusFile = {
  sources: [
    { key: 's1', kind: 'digital_reference', title: 'مصدر', rightsStatus: 'public_domain' },
    { key: 's2', kind: 'digital_reference', title: 'مصدر آخر', rightsStatus: 'public_domain' },
  ],
  poets: [
    { key: 'p1', slug: 'p1', nameAr: 'شاعر' },
    { key: 'p2', slug: 'p2', nameAr: 'شاعر آخر' },
  ],
  poems: [poem('a', 'p1', 's1'), poem('b', 'p2', 's2'), poem('c', undefined, 's2')],
};

describe('selectPoems', () => {
  it('keeps the named poems and only the poets and sources they cite', () => {
    const picked = selectPoems(corpus, ['a']);
    expect(picked.poems.map((p) => p.key)).toEqual(['a']);
    expect(picked.poets.map((p) => p.key)).toEqual(['p1']);
    expect(picked.sources.map((s) => s.key)).toEqual(['s1']);
  });

  it('copes with a poem that has no poet', () => {
    const picked = selectPoems(corpus, ['c']);
    expect(picked.poets).toEqual([]);
    expect(picked.sources.map((s) => s.key)).toEqual(['s2']);
  });

  it('keeps the corpus order, whatever order the keys are given in', () => {
    expect(selectPoems(corpus, ['b', 'a']).poems.map((p) => p.key)).toEqual(['a', 'b']);
  });

  it('refuses a key the corpus does not have', () => {
    expect(() => selectPoems(corpus, ['a', 'zzz'])).toThrow(/zzz/);
  });
});
