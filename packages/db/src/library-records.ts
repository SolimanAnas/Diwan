import { normalizeForSearch } from '@workspace/arabic';
import { ERAS, METERS } from '../seed/reference';
import type { CorpusFile } from './corpus-import';
import type { PoetBiosFile } from './poet-bios';

/*
 * The library as the site serves it, built from the files in seed/ and never from the database.
 *
 * The database holds the same poems, because posts, saved items and duels point at their rows.
 * Its ids are random, so seed/library-ids.json records them: a page built from the files links to
 * the same poem, poet and verse the database knows. The import gives new rows these ids too, which
 * is why a freshly seeded database matches the files.
 */

type RawPoem = CorpusFile['poems'][number];

/** seed/library-ids.json: database ids by import key. */
export interface LibraryIds {
  poets: Record<string, string>;
  /** `verses` lists the poem's verse ids in order, separated by spaces (one line per poem). */
  poems: Record<string, { id: string; verses: string }>;
}

export interface LibraryPoet {
  id: string;
  slug: string;
  nameAr: string;
  fullNameAr: string | null;
  nameNorm: string;
  era: { slug: string; nameAr: string; sortOrder: number } | null;
  birthYearAh: number | null;
  birthYearCe: number | null;
  deathYearAh: number | null;
  deathYearCe: number | null;
  bioAr: string | null;
  bioLifeAr: string | null;
  bioPoetryAr: string | null;
  epithet: string | null;
  birthplace: string | null;
  knownFor: string[] | null;
  fameRank: number | null;
  bioSource: { title: string; authorOrEditor: string | null } | null;
}

export interface LibraryVerse {
  id: string;
  position: number;
  sourceLine: number | null;
  sadr: string;
  ajuz: string | null;
  rhymeLetter: string | null;
}

export interface LibraryPoem {
  id: string;
  slug: string;
  poet: LibraryPoet | null;
  titleAr: string | null;
  titleNorm: string | null;
  meter: { slug: string; nameAr: string; sortOrder: number } | null;
  rhymeLetter: string | null;
  completeness: RawPoem['completeness'];
  source: { title: string; url: string | null; license: string | null };
  textOrigin: RawPoem['textOrigin'];
  rightsStatus: RawPoem['rightsStatus'];
  attributionConfidence: RawPoem['attributionConfidence'];
  verificationStatus: RawPoem['verification']['status'];
  verifiedAt: string | null;
  isPublished: boolean;
  verses: LibraryVerse[];
}

export interface LibraryRecords {
  poets: LibraryPoet[];
  poems: LibraryPoem[];
}

/** What the files hold that seed/library-ids.json does not, and the other way round. */
export function libraryIdProblems(corpora: readonly CorpusFile[], ids: LibraryIds): string[] {
  const problems: string[] = [];
  const poems = new Map(corpora.flatMap((corpus) => corpus.poems.map((p) => [p.key, p] as const)));
  const poets = new Set(corpora.flatMap((corpus) => corpus.poets.map((p) => p.key)));
  for (const key of poets) if (!ids.poets[key]) problems.push(`poet "${key}" has no id`);
  for (const key of Object.keys(ids.poets))
    if (!poets.has(key)) problems.push(`poet "${key}" has an id but is in no file`);
  for (const [key, poem] of poems) {
    const verseIds = ids.poems[key]?.verses.split(' ');
    if (!verseIds) problems.push(`poem "${key}" has no id`);
    else if (verseIds.length !== poem.verses.length) {
      problems.push(`poem "${key}": ${poem.verses.length} verses but ${verseIds.length} ids`);
    }
  }
  for (const key of Object.keys(ids.poems))
    if (!poems.has(key)) problems.push(`poem "${key}" has an id but is in no file`);
  const all = [
    ...Object.values(ids.poets),
    ...Object.values(ids.poems).flatMap((poem) => [poem.id, ...poem.verses.split(' ')]),
  ];
  if (new Set(all).size !== all.length) problems.push('an id is used twice');
  return problems;
}

/**
 * Build the library. `corpora` must be in file-name order: when two files name the same poet or
 * source, the later one wins, as in the import.
 */
export function buildLibraryRecords(
  corpora: readonly CorpusFile[],
  bios: PoetBiosFile,
  ids: LibraryIds,
): LibraryRecords {
  const problems = libraryIdProblems(corpora, ids);
  if (problems.length > 0) {
    throw new Error(
      `seed/library-ids.json does not match the library files:\n  - ${problems.join('\n  - ')}`,
    );
  }

  const bySlug = <T extends { slug: string }>(rows: readonly T[]) =>
    new Map<string, T>(rows.map((row) => [row.slug, row]));
  const eras = bySlug(ERAS);
  const meters = bySlug(METERS);
  const sources = new Map(
    corpora.flatMap((corpus) => corpus.sources.map((source) => [source.key, source] as const)),
  );
  const bioSources = new Map(bios.sources.map((source) => [source.key, source]));
  const bioBySlug = new Map(bios.poets.map((bio, fameRank) => [bio.slug, { ...bio, fameRank }]));

  const poets = new Map<string, LibraryPoet>();
  for (const { poets: list } of corpora) {
    for (const poet of list) {
      const bio = bioBySlug.get(poet.slug);
      const bioSource = bio ? bioSources.get(bio.source) : undefined;
      poets.set(poet.key, {
        id: ids.poets[poet.key]!,
        slug: poet.slug,
        nameAr: poet.nameAr,
        fullNameAr: poet.fullNameAr ?? null,
        nameNorm: normalizeForSearch(`${poet.nameAr} ${poet.fullNameAr ?? ''}`),
        era: (poet.era && eras.get(poet.era)) || null,
        birthYearAh: poet.birthYearAh ?? null,
        birthYearCe: poet.birthYearCe ?? null,
        deathYearAh: poet.deathYearAh ?? null,
        deathYearCe: poet.deathYearCe ?? null,
        bioAr: bio?.bio ?? null,
        bioLifeAr: bio?.life ?? null,
        bioPoetryAr: bio?.poetry ?? null,
        epithet: bio?.epithet ?? null,
        birthplace: bio?.birthplace ?? null,
        knownFor: bio?.knownFor ?? null,
        fameRank: bio?.fameRank ?? null,
        bioSource: bioSource
          ? { title: bioSource.title, authorOrEditor: bioSource.authorOrEditor ?? null }
          : null,
      });
    }
  }

  const poems = new Map<string, LibraryPoem>();
  for (const { poems: list } of corpora) {
    for (const poem of list) {
      const { id, verses } = ids.poems[poem.key]!;
      const verseIds = verses.split(' ');
      const source = sources.get(poem.source)!;
      const { status, date } = poem.verification;
      poems.set(poem.key, {
        id,
        slug: poem.slug ?? poem.key,
        poet: poem.poet ? poets.get(poem.poet)! : null,
        titleAr: poem.titleAr ?? null,
        titleNorm: poem.titleAr ? normalizeForSearch(poem.titleAr) : null,
        meter: (poem.meter && meters.get(poem.meter)) || null,
        rhymeLetter: poem.rhymeLetter ?? null,
        completeness: poem.completeness,
        source: { title: source.title, url: source.url ?? null, license: source.license ?? null },
        textOrigin: poem.textOrigin,
        rightsStatus: poem.rightsStatus,
        attributionConfidence: poem.attributionConfidence,
        verificationStatus: status,
        verifiedAt: status === 'verified' && date ? `${date}T00:00:00.000Z` : null,
        isPublished: poem.publish,
        verses: poem.verses.map((verse, index) => ({
          id: verseIds[index]!,
          position: index + 1,
          sourceLine: verse.sourceLine ?? null,
          sadr: verse.sadr,
          ajuz: verse.ajuz ?? null,
          rhymeLetter: poem.form === 'classical' ? (poem.rhymeLetter ?? null) : null,
        })),
      });
    }
  }

  return { poets: [...poets.values()], poems: [...poems.values()] };
}
