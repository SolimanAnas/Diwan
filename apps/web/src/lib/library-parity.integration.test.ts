import { normalizeForSearch } from '@workspace/arabic';
import { createDatabase, type DatabaseHandle } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything, seedAll } from '@workspace/db/seed';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as DailyBefore from './daily-before';
import type * as Daily from './daily';
import type * as Before from './library-before';
import type * as After from './library';
import { parseLibraryQuery } from './library-params';

const baseUrl = process.env.TEST_DATABASE_URL;

/** Old database queries against the shipped library, on the same seeded data. */
describe.skipIf(!baseUrl)('library parity (integration)', () => {
  let handle: DatabaseHandle;
  let before: typeof Before;
  let after: typeof After;
  let dailyBefore: typeof DailyBefore;
  let daily: typeof Daily;

  beforeAll(async () => {
    process.env.DATABASE_URL = baseUrl!;
    process.env.APP_URL ??= 'http://localhost:3100';
    process.env.BETTER_AUTH_SECRET ??= 'test-secret-for-vitest-integration-32chars';
    handle = createDatabase(baseUrl!, { max: 1 });
    await dropEverything(handle.db);
    await runMigrations(baseUrl!);
    await seedAll(handle.db);
    // The live database sorts by code point; CI's sorts by locale.
    await handle.db.execute(sql`ALTER TABLE poems ALTER COLUMN title_norm TYPE text COLLATE "C"`);
    await handle.db.execute(sql`ALTER TABLE poems ALTER COLUMN slug TYPE text COLLATE "C"`);
    await handle.db.execute(sql`ALTER TABLE poets ALTER COLUMN name_norm TYPE text COLLATE "C"`);
    before = await import('./library-before');
    after = await import('./library');
    dailyBefore = await import('./daily-before');
    daily = await import('./daily');
  }, 180_000);
  afterAll(async () => {
    await handle?.close();
  });

  it('every poem, poet and biography page', async () => {
    const { poems, poets } = await after.getPublishedSlugs();
    for (const slug of poems) {
      expect(await after.getPoemPage(slug), slug).toEqual(await before.getPoemPage(slug));
    }
    for (const slug of poets) {
      expect(await after.getPoetPage(slug), slug).toMatchObject({
        ...(await before.getPoetPage(slug))!,
      });
    }
  }, 300_000);

  it('verse pages', async () => {
    const { poems } = await after.getPublishedSlugs();
    for (const slug of poems) {
      const { verses } = (await after.getPoemPage(slug))!;
      for (const { id } of [verses[0]!, verses[Math.floor(verses.length / 2)]!, verses.at(-1)!]) {
        expect(await after.getVersePage(id)).toEqual(await before.getVersePage(id));
      }
    }
  }, 300_000);

  it('lists, totals and filter options', async () => {
    expect(await after.getLibraryStats()).toEqual(await before.getLibraryStats());
    const [a, b] = [await after.getLibraryFacets(), await before.getLibraryFacets()];
    const sorted = (facets: typeof a) => ({
      ...facets,
      poets: facets.poets.map((poet) => ({ ...poet, meterSlugs: [...poet.meterSlugs].sort() })),
    });
    expect(sorted(a)).toEqual(sorted(b));
    const pick = <T extends { slug: string; poemCount: number }>(list: T[]) =>
      list.map(({ slug, poemCount }) => [slug, poemCount]);
    expect(pick(await after.listPoets())).toEqual(pick(await before.listPoets()));
    const bios = await before.listPoetsWithBios();
    expect(
      (await after.listPoetsWithBios()).map((poet) => ({ ...poet, eraOrder: undefined })),
    ).toEqual(
      bios.map((poet) => {
        const copy: Record<string, unknown> = { ...poet };
        delete copy.nameNorm;
        delete copy.eraOrder;
        return copy;
      }),
    );
  });

  it('daily picks for sixty days', async () => {
    for (let day = 0; day < 60; day += 1) {
      const date = new Date(Date.UTC(2026, 11, 1 + day));
      expect(await daily.getDailyVerse(date, day % 3)).toEqual(
        await dailyBefore.getDailyVerse(date, day % 3),
      );
      const dayKey = date.toISOString().slice(0, 10);
      expect(await daily.getCompleteVersePuzzle({ dayKey })).toEqual(
        await dailyBefore.getCompleteVersePuzzle({ dayKey }),
      );
      expect((await daily.getPoetOfTheDay(date))?.page.poet.slug).toBe(
        (await dailyBefore.getPoetOfTheDay(date))?.page.poet.slug,
      );
    }
  }, 300_000);

  const queries: Record<string, string>[] = [
    'قفا نبك',
    'قِفا نَبْكِ',
    'العزايم',
    'المتنبي',
    'المتنبى',
    'إذا الشعب يوما أراد الحياة',
    'اذا الشعب يوما اراد الحياه',
    'الخيل والليل',
    'الخيل و الليل',
    'ليل',
    'ليــل',
    'حبيب',
    'أحمد',
    'احمد',
    'مسؤول',
    'شيء',
    'لامية العرب',
    'البردة',
    'ابن الرومي',
    'يا دار',
    'زرافة',
    'على قدر أهل العزم',
    'نبك قفا',
    'حبيب ومنزل ذكرى',
    'الدهر',
    'الموت حق',
    'صبر',
    'قمر',
    'والدي',
    'هوى',
    'ال',
    'و',
    'خير جليس',
    'السيف اصدق',
    'عيون المها',
    'أبو نواس',
    'سلمى',
    'كرم',
  ].flatMap((q): Record<string, string>[] => [{ q }, { q, page: '2' }, { q, words: '1' }]);
  queries.push(
    ...([
      { q: 'قفا نبك*' },
      { q: '*حبيب' },
      { q: 'مصر*' },
      { q: '*مصر' },
      { meter: 'mutaqarib' },
      { era: 'abbasid' },
      { era: 'umayyad-abbasid' },
      { era: 'ayyubid', page: '2' },
      { rhyme: 'ء' },
      { rhyme: 'م', page: '3' },
      { start: 'أ' },
      { start: 'ض' },
      { poet: 'al-mutanabbi', page: '4' },
      { verified: '1' },
      { q: 'ليل', era: 'abbasid' },
      { q: 'ليل', meter: 'tawil', rhyme: 'م' },
      { q: 'على', era: 'abbasid', page: '3' },
      { q: 'حب', poet: 'al-mutanabbi' },
      { q: 'المتنبي', meter: 'basit' },
      { q: 'الليل', start: 'و' },
      { q: 'سيف', verified: '1' },
      { q: 'زرافة', meter: 'tawil' },
      { q: 'ليل', page: '50' },
      { era: 'no-such-era' },
    ] as Record<string, string>[]),
  );

  it('search results: verses, order and paging', async () => {
    const report: string[] = [];
    let same = 0;
    for (const params of queries) {
      const query = parseLibraryQuery(params);
      const [a, b] = [await after.searchVerses(query), await before.searchVerses(query)];
      const [ids, was] = [a.hits.map((hit) => hit.id), b.hits.map((hit) => hit.id)];
      const equal =
        JSON.stringify(a.hits) === JSON.stringify(b.hits) &&
        a.hasMore === b.hasMore &&
        a.total === b.total &&
        a.totalCapped === b.totalCapped &&
        Boolean(a.relaxedWords) === Boolean(b.relaxedWords);
      if (equal) same += 1;
      else {
        report.push(
          `${JSON.stringify(params)}: hits ${ids.length}/${was.length} same order ${ids.join() === was.join()} ` +
            `same set ${[...ids].sort().join() === [...was].sort().join()} total ${a.total}/${b.total} ` +
            `capped ${a.totalCapped}/${b.totalCapped} more ${a.hasMore}/${b.hasMore}`,
        );
      }
    }
    console.info(`PARITY ${same}/${queries.length} identical\n${report.join('\n')}`);
    expect(report).toEqual([]);
  }, 300_000);

  it('poets and named poems above the results', async () => {
    const report: string[] = [];
    for (const { q, page, words } of queries) {
      if (!q || page || words) continue;
      const norm = normalizeForSearch(q);
      expect(await after.searchPoemsByName(norm)).toEqual(await before.searchPoemsByName(norm));
      const a = (await after.searchPoets(norm)).map((poet) => poet.slug);
      const b = (await before.searchPoets(norm)).map((poet) => poet.slug);
      if (a.join() !== b.join()) report.push(`${q}: ${a.join()} was ${b.join()}`);
    }
    console.info(`POETS\n${report.join('\n')}`);
    expect(report).toEqual([]);
  });

  it('speed', async () => {
    const time = async (run: () => Promise<unknown>) => {
      const start = performance.now();
      for (let i = 0; i < 5; i += 1) await run();
      return ((performance.now() - start) / 5).toFixed(1);
    };
    const rows: string[] = [];
    for (const [name, a, b] of [
      [
        'poem',
        () => after.getPoemPage('mutanabbi-ala-qadr'),
        () => before.getPoemPage('mutanabbi-ala-qadr'),
      ],
      ['poet', () => after.getPoetPage('al-mutanabbi'), () => before.getPoetPage('al-mutanabbi')],
      [
        'search',
        () => after.searchVerses(parseLibraryQuery({ q: 'ليل' })),
        () => before.searchVerses(parseLibraryQuery({ q: 'ليل' })),
      ],
      [
        'phrase',
        () => after.searchVerses(parseLibraryQuery({ q: 'قفا نبك' })),
        () => before.searchVerses(parseLibraryQuery({ q: 'قفا نبك' })),
      ],
      [
        'meter',
        () => after.searchVerses(parseLibraryQuery({ meter: 'tawil' })),
        () => before.searchVerses(parseLibraryQuery({ meter: 'tawil' })),
      ],
    ] as [string, () => Promise<unknown>, () => Promise<unknown>][]) {
      rows.push(`${name}: files ${await time(a)} ms, database ${await time(b)} ms`);
    }
    console.info(`SPEED\n${rows.join('\n')}`);
  });
});
