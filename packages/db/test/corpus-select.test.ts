import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { selectPoems, type CorpusFile } from '../src/corpus-import';
import { parseImportArgs, planCorpusImport } from '../src/scripts/corpus-import-plan';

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

describe('import preflight', () => {
  const inputs = [
    { file: 'first.json', corpus: selectPoems(corpus, ['a']) },
    { file: 'second.json', corpus: selectPoems(corpus, ['b', 'c']) },
  ];

  it.each(['--only=', '--only= , ', '--only=a,', '--only=a,,b', '--only'])(
    'rejects a malformed selection %s instead of importing everything',
    (option) => {
      expect(() => parseImportArgs([option, 'first.json'])).toThrow(/--only/);
    },
  );

  it('resolves repeated selection flags across files without importing unrelated poems', () => {
    const { only } = parseImportArgs(['--only= a', '--only=b,a', 'first.json', 'second.json']);
    expect(
      planCorpusImport(inputs, only).map(({ corpus }) => corpus.poems.map((p) => p.key)),
    ).toEqual([['a'], ['b']]);
  });

  it('does not return any import plan if even one requested key is missing', () => {
    expect(() => planCorpusImport(inputs, ['a', 'missing'])).toThrow(/missing/);
  });

  it('rejects an ambiguous key defined in two input files', () => {
    expect(() =>
      planCorpusImport([inputs[0]!, { ...inputs[0]!, file: 'copy.json' }], ['a']),
    ).toThrow(/more than one input/);
  });

  it('preserves unscoped imports when no selection flag is supplied', () => {
    const { only } = parseImportArgs(['first.json']);
    expect(planCorpusImport(inputs, only)).toBe(inputs);
  });

  it.each([
    ['--only=', /nonempty poem keys/],
    ['--only=nonexistent-test-key', /Poems not found/],
  ])('rejects %s at the actual CLI before needing a database URL', (option, error) => {
    const script = fileURLToPath(new URL('../src/scripts/import-corpus-files.ts', import.meta.url));
    const result = spawnSync(
      process.execPath,
      ['--import', 'tsx', script, option, 'classical-seed.json'],
      {
        cwd: fileURLToPath(new URL('..', import.meta.url)),
        encoding: 'utf8',
        env: { ...process.env, DATABASE_URL: 'not-a-database-url' },
      },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(error);
    expect(result.stdout).not.toContain('Database:');
  });
});
