import { asc, eq } from 'drizzle-orm';
import type { Database } from './client';
import type { LibraryRecords } from './library-records';
import { poems, poets, sources, verses } from './schema';

export interface LibraryComparison {
  /** What differs between the shipped files and the database. Empty when they match. */
  differences: string[];
  /** Poems in the files that the database hides. The site hides them too (a takedown). */
  withdrawn: string[];
}

/** The fields of `shipped` whose value is not the same in `stored`. */
function changedFields(shipped: Record<string, unknown>, stored: Record<string, unknown>) {
  return Object.keys(shipped).filter(
    (key) => JSON.stringify(shipped[key]) !== JSON.stringify(stored[key]),
  );
}

/**
 * Compare the shipped library with a database, reading only. Posts, saved items and duels point at
 * the database's rows while pages come from the files, so ids, text and order must be the same.
 */
export async function compareLibrary(
  db: Database,
  library: LibraryRecords,
): Promise<LibraryComparison> {
  const differences: string[] = [];
  const withdrawn: string[] = [];

  const poetRows = await db
    .select({
      poet: poets,
      bioSource: { title: sources.title, authorOrEditor: sources.authorOrEditor },
    })
    .from(poets)
    .leftJoin(sources, eq(sources.id, poets.bioSourceId));
  const storedPoets = new Map(poetRows.map((row) => [row.poet.slug, row]));
  for (const { era, bioSource, ...poet } of library.poets) {
    const row = storedPoets.get(poet.slug);
    storedPoets.delete(poet.slug);
    if (!row) {
      differences.push(`poet ${poet.slug}: not in the database`);
      continue;
    }
    const changed = changedFields(
      { ...poet, eraSlug: era?.slug ?? null, bioSource },
      { ...row.poet, bioSource: row.bioSource },
    );
    if (changed.length > 0) differences.push(`poet ${poet.slug}: ${changed.join(', ')}`);
  }
  for (const slug of storedPoets.keys()) differences.push(`poet ${slug}: not in the files`);

  const poemRows = await db
    .select({
      poem: poems,
      source: { title: sources.title, url: sources.url, license: sources.license },
    })
    .from(poems)
    .innerJoin(sources, eq(sources.id, poems.sourceId));
  const verseRows = await db
    .select({
      poemId: verses.poemId,
      id: verses.id,
      position: verses.position,
      sourceLine: verses.sourceLine,
      sadr: verses.sadr,
      ajuz: verses.ajuz,
      rhymeLetter: verses.rhymeLetter,
    })
    .from(verses)
    .orderBy(asc(verses.poemId), asc(verses.position));
  const storedVerses = new Map<string, typeof verseRows>();
  for (const verse of verseRows) {
    const list = storedVerses.get(verse.poemId);
    if (list) list.push(verse);
    else storedVerses.set(verse.poemId, [verse]);
  }
  const storedPoems = new Map(poemRows.map((row) => [row.poem.slug, row]));
  for (const { poet, meter, source, verses: shipped, isPublished, ...poem } of library.poems) {
    const row = storedPoems.get(poem.slug);
    storedPoems.delete(poem.slug);
    if (!row) {
      differences.push(`poem ${poem.slug}: not in the database`);
      continue;
    }
    const hidden = !row.poem.isPublished || row.poem.verificationStatus === 'rejected';
    if (hidden && isPublished) {
      withdrawn.push(poem.slug);
      continue;
    }
    const changed = changedFields(
      { ...poem, isPublished, poetId: poet?.id ?? null, meterSlug: meter?.slug ?? null, source },
      { ...row.poem, source: row.source },
    );
    const stored = storedVerses.get(row.poem.id) ?? [];
    if (stored.length !== shipped.length) {
      changed.push(`${shipped.length} verses in the files, ${stored.length} in the database`);
    } else {
      const position = shipped.findIndex(
        (verse, index) =>
          changedFields(verse as unknown as Record<string, unknown>, stored[index]!).length > 0,
      );
      if (position !== -1) changed.push(`verse ${position + 1}`);
    }
    if (changed.length > 0) differences.push(`poem ${poem.slug}: ${changed.join(', ')}`);
  }
  for (const [slug, { poem }] of storedPoems) {
    if (poem.isPublished) differences.push(`poem ${slug}: not in the files`);
  }

  return { differences, withdrawn };
}
