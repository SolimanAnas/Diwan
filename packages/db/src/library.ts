import canonicalMasterpieces from '../seed/corpus/canonical-masterpieces.json';
import classicalBatch1 from '../seed/corpus/classical-expansion-batch1.json';
import classicalBatch2 from '../seed/corpus/classical-expansion-batch2.json';
import classicalBatch3 from '../seed/corpus/classical-expansion-batch3.json';
import classicalSeed from '../seed/corpus/classical-seed.json';
import famousPoems from '../seed/corpus/famous-poems.json';
import heroVersePoems from '../seed/corpus/hero-verse-poems.json';
import wikisourceExpansion from '../seed/corpus/wikisource-expansion.json';
import libraryIds from '../seed/library-ids.json';
import poetBios from '../seed/poet-bios.json';
import type { CorpusFile } from './corpus-import';
import { buildLibraryRecords, type LibraryIds, type LibraryRecords } from './library-records';
import type { PoetBiosFile } from './poet-bios';

export type { LibraryPoem, LibraryPoet, LibraryRecords, LibraryVerse } from './library-records';

/**
 * Every file of seed/corpus, by name, in the order the import reads them. They are imported
 * rather than read from disk so that the bundler ships them with the site; library.test.ts fails
 * when a file is missing here. The shape and the rights policy are checked by the tests and by the
 * import, not again on every server start.
 */
export const CORPUS_FILES = {
  'canonical-masterpieces.json': canonicalMasterpieces,
  'classical-expansion-batch1.json': classicalBatch1,
  'classical-expansion-batch2.json': classicalBatch2,
  'classical-expansion-batch3.json': classicalBatch3,
  'classical-seed.json': classicalSeed,
  'famous-poems.json': famousPoems,
  'hero-verse-poems.json': heroVersePoems,
  'wikisource-expansion.json': wikisourceExpansion,
} as unknown as Readonly<Record<string, CorpusFile>>;

export const LIBRARY_IDS: LibraryIds = libraryIds;

let records: LibraryRecords | null = null;

/** The library as shipped with this release. Built on first use, then kept in memory. */
export function getLibrary(): LibraryRecords {
  records ??= buildLibraryRecords(
    Object.values(CORPUS_FILES),
    poetBios as PoetBiosFile,
    LIBRARY_IDS,
  );
  return records;
}
