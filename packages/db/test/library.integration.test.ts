import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase, type DatabaseHandle } from '../src/client';
import { getLibrary } from '../src/library';
import { compareLibrary } from '../src/library-check';
import { runMigrations } from '../src/migrate';
import { poems, verses } from '../src/schema';
import { dropEverything, seedAll } from '../src/seed';

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('the shipped library and the database (integration)', () => {
  const library = getLibrary();
  const poem = library.poems[0]!;
  let handle: DatabaseHandle;

  const editPoem = (values: Partial<typeof poems.$inferInsert>) =>
    handle.db.update(poems).set(values).where(eq(poems.id, poem.id));

  beforeAll(async () => {
    handle = createDatabase(url!, { max: 1 });
    await dropEverything(handle.db);
    await runMigrations(url!);
    await seedAll(handle.db);
  }, 60_000);

  afterAll(async () => {
    await handle?.close();
  });

  it('match after seeding: ids, text, order, biographies and provenance', async () => {
    expect(await compareLibrary(handle.db, library)).toEqual({ differences: [], withdrawn: [] });
  });

  it('are reported when they differ', async () => {
    const verse = poem.verses[1]!;
    await editPoem({ titleAr: 'عنوان آخر' });
    await handle.db.update(verses).set({ sadr: 'نص آخر' }).where(eq(verses.id, verse.id));
    expect((await compareLibrary(handle.db, library)).differences).toEqual([
      `poem ${poem.slug}: titleAr, verse 2`,
    ]);
    await handle.db.update(verses).set({ sadr: verse.sadr }).where(eq(verses.id, verse.id));
    await editPoem({ titleAr: poem.titleAr });
  });

  it('count a poem hidden in the database as withdrawn, not as a mistake', async () => {
    await editPoem({ isPublished: false });
    expect(await compareLibrary(handle.db, library)).toEqual({
      differences: [],
      withdrawn: [poem.slug],
    });
    await editPoem({ isPublished: true });
  });
});
