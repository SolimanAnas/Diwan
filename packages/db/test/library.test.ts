import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CORPUS_FILES, getLibrary, LIBRARY_IDS } from '../src/library';
import { buildLibraryRecords, libraryIdProblems } from '../src/library-records';
import { loadPoetBios, loadSeedCorpora } from '../src/seed';

const corpora = loadSeedCorpora().map(({ corpus }) => corpus);

describe('the shipped library', () => {
  it('holds every file of seed/corpus, in the order the import reads them', () => {
    const dir = fileURLToPath(new URL('../seed/corpus', import.meta.url));
    const files = readdirSync(dir).filter((name) => name.endsWith('.json'));
    expect(Object.keys(CORPUS_FILES)).toEqual(files.sort());
  });

  // Failing here? Import the changed poems, then run `pnpm --filter @workspace/db export:library-ids`.
  it('has a recorded id for every poet, poem and verse, and none left over', () => {
    expect(libraryIdProblems(corpora, LIBRARY_IDS)).toEqual([]);
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
    for (const poem of getLibrary().poems) {
      expect(poem.id).toMatch(uuid);
      expect(poem.verses.every((verse) => uuid.test(verse.id))).toBe(true);
    }
  });

  it('is the validated corpus, unchanged', () => {
    expect(getLibrary()).toEqual(buildLibraryRecords(corpora, loadPoetBios(), LIBRARY_IDS));
    const written = corpora.flatMap((corpus) => corpus.poems.flatMap((poem) => poem.verses));
    const shipped = getLibrary().poems.flatMap((poem) => poem.verses);
    expect(shipped.map(({ sadr, ajuz }) => [sadr, ajuz])).toEqual(
      written.map(({ sadr, ajuz }) => [sadr, ajuz ?? null]),
    );
  });

  it('refuses to start with a verse that has no id', () => {
    const [first, ...rest] = corpora;
    const [poem, ...others] = first!.poems;
    const longer = { ...poem!, verses: [...poem!.verses, { sadr: 'بيت بلا معرّف' }] };
    expect(() =>
      buildLibraryRecords(
        [{ ...first!, poems: [longer, ...others] }, ...rest],
        loadPoetBios(),
        LIBRARY_IDS,
      ),
    ).toThrow(poem!.key);
  });
});
