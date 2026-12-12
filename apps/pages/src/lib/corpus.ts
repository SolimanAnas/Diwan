import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cache } from 'react';
import { firstLetter } from '@workspace/arabic';
import { correctedPoetEraSlug, POET_ERAS } from '@workspace/archive-client/poet-eras';
import { parseCorpusFile, validateCorpus, type CorpusFile } from '@workspace/db/corpus-import';
import { parsePoetBios, validatePoetBios } from '@workspace/db/poet-bios';
import { citeSource, type PoetProfile } from '@workspace/db/poet-profile';
import { ERAS, METERS } from '../../../../packages/db/seed/reference';

/*
 * The library, read from the corpus files at build time (the same files the
 * database is seeded from). The same policy applies: every file is validated,
 * and only poems that are published, in the public domain or licensed, and not
 * rejected are shown. Later files override earlier ones key by key, as the
 * import does.
 */

const CORPUS_DIR = join(process.cwd(), '../../packages/db/seed/corpus');

type RawPoem = CorpusFile['poems'][number];
type RawPoet = CorpusFile['poets'][number];
type RawSource = CorpusFile['sources'][number];

export interface Poet {
  slug: string;
  nameAr: string;
  fullNameAr: string | null;
  era: { slug: string; nameAr: string; sortOrder: number } | null;
  birthYearAh: number | null;
  deathYearAh: number | null;
  birthYearCe: number | null;
  deathYearCe: number | null;
  /** The biography written for the poet, with its source; null when there is none. */
  profile: PoetProfile | null;
}

export interface Verse {
  /** 1-based position in the poem as published. */
  position: number;
  sadr: string;
  ajuz: string | null;
  sourceLine: number | null;
}

export interface Poem {
  slug: string;
  titleAr: string | null;
  poet: Poet | null;
  meterName: string | null;
  rhymeLetter: string | null;
  completeness: RawPoem['completeness'];
  verses: Verse[];
  provenance: {
    source: RawSource;
    sourceLocator: string | null;
    textOrigin: RawPoem['textOrigin'];
    rightsStatus: RawPoem['rightsStatus'];
    rightsNote: string | null;
    attributionConfidence: RawPoem['attributionConfidence'];
    verification: RawPoem['verification'];
    editorialNote: string | null;
  };
}

export interface Library {
  poets: Poet[];
  poems: Poem[];
  verseCount: number;
}

const REFERENCE = {
  eras: new Set<string>(ERAS.map((era) => era.slug)),
  meters: new Set<string>(METERS.map((meter) => meter.slug)),
};

export const getLibrary = cache((): Library => {
  const sources = new Map<string, RawSource>();
  const poets = new Map<string, RawPoet>();
  const poems = new Map<string, RawPoem>();
  const files = readdirSync(CORPUS_DIR)
    .filter((name) => name.endsWith('.json'))
    .sort();
  for (const file of files) {
    const corpus = parseCorpusFile(JSON.parse(readFileSync(join(CORPUS_DIR, file), 'utf8')), file);
    const problems = validateCorpus(corpus, REFERENCE);
    if (problems.length > 0) throw new Error(`${file}:\n  - ${problems.join('\n  - ')}`);
    for (const source of corpus.sources) sources.set(source.key, source);
    for (const poet of corpus.poets) poets.set(poet.key, poet);
    for (const poem of corpus.poems) poems.set(poem.key, poem);
  }

  // Biographies, written once for the library (seed/poet-bios.json) and checked against its poets.
  const bioFile = parsePoetBios(
    JSON.parse(readFileSync(join(CORPUS_DIR, '../poet-bios.json'), 'utf8')),
  );
  const bioProblems = validatePoetBios(bioFile, new Set([...poets.values()].map((p) => p.slug)));
  if (bioProblems.length > 0) throw new Error(`poet-bios.json:\n  - ${bioProblems.join('\n  - ')}`);
  const bioSources = new Map(bioFile.sources.map((source) => [source.key, source]));
  const profiles = new Map<string, PoetProfile>(
    bioFile.poets.map((bio, rank) => [
      bio.slug,
      {
        slug: bio.slug,
        epithet: bio.epithet,
        place: bio.birthplace,
        bio: bio.bio,
        life: bio.life,
        poetry: bio.poetry,
        knownFor: bio.knownFor,
        reference: citeSource(bioSources.get(bio.source)!),
        fameRank: rank,
      },
    ]),
  );

  const toPoet = (raw: RawPoet): Poet => {
    const correction = correctedPoetEraSlug(raw.slug);
    const era = correction
      ? {
          slug: correction,
          nameAr: POET_ERAS[correction].nameAr,
          sortOrder: POET_ERAS[correction].order,
        }
      : (ERAS.find((candidate) => candidate.slug === raw.era) ?? null);
    return {
      slug: raw.slug,
      nameAr: raw.nameAr,
      fullNameAr: raw.fullNameAr ?? null,
      era: era ? { slug: era.slug, nameAr: era.nameAr, sortOrder: era.sortOrder } : null,
      birthYearAh: raw.birthYearAh ?? null,
      deathYearAh: raw.deathYearAh ?? null,
      birthYearCe: raw.birthYearCe ?? null,
      deathYearCe: raw.deathYearCe ?? null,
      profile: profiles.get(raw.slug) ?? null,
    };
  };
  const poetByKey = new Map([...poets].map(([key, raw]) => [key, toPoet(raw)]));

  const visible = [...poems.values()].filter(
    (poem) =>
      poem.publish &&
      (poem.rightsStatus === 'public_domain' || poem.rightsStatus === 'licensed') &&
      poem.verification.status !== 'rejected',
  );

  const result: Poem[] = visible.map((raw) => ({
    slug: raw.slug ?? raw.key,
    titleAr: raw.titleAr ?? null,
    poet: raw.poet ? (poetByKey.get(raw.poet) ?? null) : null,
    meterName: METERS.find((meter) => meter.slug === raw.meter)?.nameAr ?? null,
    rhymeLetter: raw.rhymeLetter ?? null,
    completeness: raw.completeness,
    verses: raw.verses.map((verse, index) => ({
      position: index + 1,
      sadr: verse.sadr,
      ajuz: verse.ajuz ?? null,
      sourceLine: verse.sourceLine ?? null,
    })),
    provenance: {
      source: sources.get(raw.source)!,
      sourceLocator: raw.sourceLocator ?? null,
      textOrigin: raw.textOrigin,
      rightsStatus: raw.rightsStatus,
      rightsNote: raw.rightsNote ?? null,
      attributionConfidence: raw.attributionConfidence,
      verification: raw.verification,
      editorialNote: raw.editorialNote ?? null,
    },
  }));

  // Only poets with something to read.
  const withPoems = new Set(result.map((poem) => poem.poet?.slug).filter(Boolean));
  const listedPoets = [...poetByKey.values()]
    .filter((poet) => withPoems.has(poet.slug))
    .sort(
      (a, b) =>
        (a.era?.sortOrder ?? 99) - (b.era?.sortOrder ?? 99) ||
        (a.deathYearCe ?? 9999) - (b.deathYearCe ?? 9999) ||
        a.nameAr.localeCompare(b.nameAr, 'ar'),
    );

  return {
    poets: listedPoets,
    poems: result.sort((a, b) => (a.titleAr ?? '').localeCompare(b.titleAr ?? '', 'ar')),
    verseCount: result.reduce((sum, poem) => sum + poem.verses.length, 0),
  };
});

export function poemsBy(poetSlug: string): Poem[] {
  return getLibrary().poems.filter((poem) => poem.poet?.slug === poetSlug);
}

/** A poet's poems in the order the poet page lists them: verified first, then longest, then by title. */
export function poemsInPoetOrder(poetSlug: string): Poem[] {
  return poemsBy(poetSlug).sort((a, b) => {
    const aVerified = a.provenance.verification.status === 'verified' ? 1 : 0;
    const bVerified = b.provenance.verification.status === 'verified' ? 1 : 0;
    if (bVerified !== aVerified) return bVerified - aVerified;
    if (b.verses.length !== a.verses.length) return b.verses.length - a.verses.length;
    return (a.titleAr ?? '').localeCompare(b.titleAr ?? '', 'ar');
  });
}

export interface LetterCount {
  letter: string;
  verseCount: number;
}

/** Verses per rhyme letter and per opening letter; «popular» counts verified poems only. */
export const getLetterFacets = cache(() => {
  const tally = () => new Map<string, number>();
  const rhymes = tally();
  const popularRhymes = tally();
  const starts = tally();
  const popularStarts = tally();
  const bump = (map: Map<string, number>, key: string | null | undefined, by: number) => {
    if (key) map.set(key, (map.get(key) ?? 0) + by);
  };
  for (const poem of getLibrary().poems) {
    const verified = poem.provenance.verification.status === 'verified';
    bump(rhymes, poem.rhymeLetter, poem.verses.length);
    if (verified) bump(popularRhymes, poem.rhymeLetter, poem.verses.length);
    for (const verse of poem.verses) {
      const letter = firstLetter(verse.sadr)?.letter;
      bump(starts, letter, 1);
      if (verified) bump(popularStarts, letter, 1);
    }
  }
  const list = (map: Map<string, number>): LetterCount[] =>
    [...map]
      .map(([letter, verseCount]) => ({ letter, verseCount }))
      .sort((a, b) => a.letter.localeCompare(b.letter, 'ar'));
  return {
    rhymes: list(rhymes),
    popularRhymes: list(popularRhymes),
    starts: list(starts),
    popularStarts: list(popularStarts),
  };
});
