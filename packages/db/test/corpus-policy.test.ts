import { describe, expect, it } from 'vitest';
import {
  deriveVerseColumns,
  parseCorpusFile,
  validateCorpus,
  type CorpusFile,
} from '../src/corpus-import';
import { loadSeedCorpora, REFERENCE_KEYS } from '../src/seed';

function baseCorpus(): CorpusFile {
  return {
    sources: [
      {
        key: 'ref',
        kind: 'digital_reference',
        title: 'مرجع',
        url: 'https://example.org/ref',
        license: 'CC BY-SA 4.0',
        rightsStatus: 'licensed',
      },
    ],
    poets: [{ key: 'poet', slug: 'poet', nameAr: 'شاعر', era: 'abbasid' }],
    poems: [
      {
        key: 'poem',
        poet: 'poet',
        form: 'classical',
        meter: 'tawil',
        rhymeLetter: 'م',
        completeness: 'excerpt',
        source: 'ref',
        textOrigin: 'editorial_transcription',
        rightsStatus: 'public_domain',
        attributionConfidence: 'established',
        verification: { status: 'verified', date: '2026-11-30', note: 'checked' },
        publish: true,
        verses: [
          {
            sadr: 'عَلى قَدْرِ أَهْلِ العَزْمِ تَأْتي العَزائِمُ',
            ajuz: 'وَتَأْتي عَلى قَدْرِ الكِرامِ المَكارِمُ',
          },
        ],
      },
    ],
  };
}

describe('the curated seed corpus', () => {
  it('parses and passes every policy check', () => {
    const corpora = loadSeedCorpora();
    expect(corpora.length).toBeGreaterThan(0);
    for (const { corpus } of corpora) {
      expect(validateCorpus(corpus, REFERENCE_KEYS)).toEqual([]);
    }
  });

  it('cites a source, records rights and attribution for every poem, and only publishes verified work', () => {
    for (const { corpus } of loadSeedCorpora()) {
      const sourceKeys = new Set(corpus.sources.map((s) => s.key));
      for (const poem of corpus.poems) {
        expect(sourceKeys.has(poem.source)).toBe(true);
        expect(poem.rightsStatus).toBe('public_domain');
        expect(poem.attributionConfidence).toBeDefined();
        if (poem.publish) expect(poem.verification.status).toBe('verified');
      }
    }
  });
});

describe('parseCorpusFile', () => {
  it('rejects unknown keys so typos cannot silently drop data', () => {
    const input = { ...baseCorpus(), poemz: [] };
    expect(() => parseCorpusFile(input)).toThrow(/poemz|Unrecognized/u);
  });

  it('rejects non-HTTPS source URLs', () => {
    const input = baseCorpus();
    input.sources[0] = { ...input.sources[0]!, url: 'http://example.org/ref' };
    expect(() => parseCorpusFile(input)).toThrow(/sources\.0\.url/u);
  });

  it('rejects a rhyme letter that is not a single Arabic letter', () => {
    const input = baseCorpus();
    input.poems[0] = { ...input.poems[0]!, rhymeLetter: 'mm' };
    expect(() => parseCorpusFile(input)).toThrow(/rhymeLetter/u);
  });
});

describe('validateCorpus (rights and trust policy)', () => {
  it('accepts a well-formed corpus', () => {
    expect(validateCorpus(baseCorpus(), REFERENCE_KEYS)).toEqual([]);
  });

  it('refuses to publish a poem with unknown rights', () => {
    const corpus = baseCorpus();
    corpus.poems[0] = { ...corpus.poems[0]!, rightsStatus: 'unknown' };
    expect(validateCorpus(corpus, REFERENCE_KEYS)).toContainEqual(
      expect.stringMatching(/rights status is "unknown"/u),
    );
  });

  it('refuses to copy text from a share-alike or otherwise licensed source', () => {
    const corpus = baseCorpus();
    corpus.poems[0] = { ...corpus.poems[0]!, textOrigin: 'source_transcription' };
    expect(validateCorpus(corpus, REFERENCE_KEYS)).toContainEqual(
      expect.stringMatching(/may only be copied from a public-domain source/u),
    );
  });

  it('allows copying text from a public-domain source', () => {
    const corpus = baseCorpus();
    corpus.sources[0] = { ...corpus.sources[0]!, rightsStatus: 'public_domain' };
    corpus.poems[0] = { ...corpus.poems[0]!, textOrigin: 'source_transcription' };
    expect(validateCorpus(corpus, REFERENCE_KEYS)).toEqual([]);
  });

  it('requires a date and note for verified poems', () => {
    const corpus = baseCorpus();
    corpus.poems[0] = { ...corpus.poems[0]!, verification: { status: 'verified' } };
    expect(validateCorpus(corpus, REFERENCE_KEYS)).toContainEqual(
      expect.stringMatching(/verification date and note/u),
    );
  });

  it('requires unknown attribution when the poet is unknown', () => {
    const corpus = baseCorpus();
    const { poet: _poet, ...withoutPoet } = corpus.poems[0]!;
    corpus.poems[0] = withoutPoet;
    expect(validateCorpus(corpus, REFERENCE_KEYS)).toContainEqual(
      expect.stringMatching(/without a poet must have attributionConfidence "unknown"/u),
    );
  });

  it('reports unknown references and duplicate verses', () => {
    const corpus = baseCorpus();
    corpus.poems.push({ ...corpus.poems[0]!, key: 'poem-2', meter: 'nope', source: 'missing' });
    const problems = validateCorpus(corpus, REFERENCE_KEYS);
    expect(problems).toContainEqual(expect.stringMatching(/unknown meter "nope"/u));
    expect(problems).toContainEqual(expect.stringMatching(/unknown source "missing"/u));
    expect(problems).toContainEqual(expect.stringMatching(/same verse appears more than once/u));
  });

  it('requires both hemistichs for classical verses', () => {
    const corpus = baseCorpus();
    corpus.poems[0] = { ...corpus.poems[0]!, verses: [{ sadr: 'على قدر أهل العزم' }] };
    expect(validateCorpus(corpus, REFERENCE_KEYS)).toContainEqual(
      expect.stringMatching(/needs both صدر and عجز/u),
    );
  });
});

describe('deriveVerseColumns', () => {
  it('derives search keys without touching the canonical text', () => {
    const sadr = 'إِذا الشَّعْبُ يَوْمًا أَرادَ الحَياةَ';
    const ajuz = 'فَلا بُدَّ أَنْ يَسْتَجيبَ القَدَرْ';
    const derived = deriveVerseColumns(sadr, ajuz);
    expect(derived.sadrNorm).toBe('اذا الشعب يوما اراد الحياه');
    expect(derived.textNorm).toBe('اذا الشعب يوما اراد الحياه فلا بد ان يستجيب القدر');
    expect(derived.firstLetter).toBe('ا');
    expect(sadr).toBe('إِذا الشَّعْبُ يَوْمًا أَرادَ الحَياةَ');
  });
});
