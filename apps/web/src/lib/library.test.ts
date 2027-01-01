import { normalizeForSearch } from '@workspace/arabic';
import { getLibrary, type LibraryPoem } from '@workspace/db/library';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  findCuratedVerses,
  getCuratedHeroVerses,
  getHeroVerse,
  getLibraryFacets,
  getLibraryStats,
  getPoemPage,
  getPoetPage,
  getPublishedSlugs,
  getVersePage,
  listPoets,
  searchPoemsByName,
  searchPoets,
  searchVerses,
} from './library';
import { CURATED_HERO_VERSE_REFS } from './hero-verses';
import { LIBRARY_PAGE_SIZE, parseLibraryQuery } from './library-params';
import type * as PublishedLibraryModule from './published-library';
import { getLibraryActivity, getPublishedLibrary, indexLibrary } from './published-library';

vi.mock('./published-library', async (original) => ({
  ...(await original<typeof PublishedLibraryModule>()),
  getPublishedLibrary: vi.fn(),
  getLibraryActivity: vi.fn(),
}));

/** The shipped library, with some poems changed or withdrawn. */
function publish(
  change: (poem: LibraryPoem) => LibraryPoem = (poem) => poem,
  withdrawn: string[] = [],
) {
  const library = indexLibrary({ poems: getLibrary().poems.map(change) }, new Set(withdrawn));
  vi.mocked(getPublishedLibrary).mockResolvedValue(library);
  return library;
}

beforeEach(() => {
  publish();
  vi.mocked(getLibraryActivity).mockResolvedValue({ engagement: {}, recordings: {} });
});

describe('library pages', () => {
  const slug = 'mutanabbi-ala-qadr';

  it('link a poem, its poet, its verses and its neighbours to each other', async () => {
    const poem = (await getPoemPage(slug))!;
    expect(poem.verses).toHaveLength(46);
    expect(poem.provenance.verificationStatus).toBe('verified');
    const poet = (await getPoetPage(poem.poet!.slug))!;
    const order = poet.poems.map((entry) => entry.slug);
    expect(order[order.indexOf(slug) + 1]).toBe(poem.nextPoem?.slug);
    expect(poet.poet.poemCount).toBe(order.length);

    const [first, second] = poem.verses;
    const verse = (await getVersePage(first!.id.toUpperCase()))!;
    expect(verse).toMatchObject({ sadr: first!.sadr, previous: null, next: { id: second!.id } });
    expect(verse.poem).toMatchObject({ slug, verseCount: 46 });
    expect((await getVersePage(poem.verses.at(-1)!.id))!.next).toBeNull();
  });

  it('answer null for what is not in the library', async () => {
    expect(await getPoemPage('no-such-poem')).toBeNull();
    expect(await getPoetPage('no-such-poet')).toBeNull();
    expect(await getVersePage('00000000-0000-4000-8000-000000000000')).toBeNull();
  });

  it('list what readers share and save first among verified poems', async () => {
    const { poems } = (await getPoetPage('al-mutanabbi'))!;
    const quiet = [...poems].sort((a, b) => a.popularityScore - b.popularityScore)[0]!;
    vi.mocked(getLibraryActivity).mockResolvedValue({
      engagement: { [quiet.slug]: 5 },
      recordings: {},
    });
    const after = (await getPoetPage('al-mutanabbi'))!.poems;
    const top = [...after].sort((a, b) => b.popularityScore - a.popularityScore)[0]!;
    expect(top.slug).toBe(quiet.slug);
  });

  it('drop a withdrawn poem everywhere, and a poet left without poems', async () => {
    const { poemsByPoet } = publish();
    const [poetSlug, [only]] = [...poemsByPoet].find(([, poems]) => poems.length === 1)! as [
      string,
      LibraryPoem[],
    ];
    const verse = only!.verses[0]!;
    const before = await getLibraryStats();
    publish(undefined, [only!.slug]);
    expect(await getPoemPage(only!.slug)).toBeNull();
    expect(await getPoetPage(poetSlug)).toBeNull();
    expect(await getVersePage(verse.id)).toBeNull();
    expect((await getPublishedSlugs()).poems).not.toContain(only!.slug);
    expect((await listPoets()).some((poet) => poet.slug === poetSlug)).toBe(false);
    expect((await getLibraryFacets()).poets.some((poet) => poet.slug === poetSlug)).toBe(false);
    const found = await searchVerses(parseLibraryQuery({ q: `${verse.sadr} ${verse.ajuz}` }));
    expect(found.hits.some((hit) => hit.id === verse.id)).toBe(false);
    expect(await getLibraryStats()).toEqual({
      verses: before.verses - only!.verses.length,
      poems: before.poems - 1,
      poets: before.poets - 1,
    });
  });

  it('never publish a rejected or unpublished poem', async () => {
    publish((poem) => (poem.slug === slug ? { ...poem, verificationStatus: 'rejected' } : poem));
    expect(await getPoemPage(slug)).toBeNull();
    publish((poem) => (poem.slug === slug ? { ...poem, isPublished: false } : poem));
    expect(await getPoemPage(slug)).toBeNull();
  });

  it('do not verify a curated verse when its poem is published but unreviewed', async () => {
    const { sadr, ajuz } = (await getPoemPage(slug))!.verses[0]!;
    const pairs = [
      { slug, position: 1 },
      { slug, position: 999 },
      { slug: 'no-such-poem', position: 1 },
    ];
    const key = `${slug}:1`;
    expect(await findCuratedVerses(pairs)).toEqual({
      curated: [key],
      verified: { [key]: { sadr, ajuz } },
    });
    publish((poem) => (poem.slug === slug ? { ...poem, verificationStatus: 'unreviewed' } : poem));
    expect(await findCuratedVerses(pairs)).toEqual({ curated: [key], verified: {} });
  });

  it('show every curated hero verse, and never the one on screen', async () => {
    const heroes = await getCuratedHeroVerses();
    const refs = new Set(CURATED_HERO_VERSE_REFS.map((ref) => `${ref.poemSlug}:${ref.position}`));
    expect(heroes).toHaveLength(refs.size);
    const first = (await getHeroVerse())!;
    for (let i = 0; i < 20; i += 1) expect((await getHeroVerse(first.id))!.id).not.toBe(first.id);
  });
});

describe('searchPoets', () => {
  it('ranks the closest name first, then poets whose biography mentions the words', async () => {
    const byName = await searchPoets(normalizeForSearch('المتنبي'));
    expect(byName[0]?.slug).toBe('al-mutanabbi');
    expect(byName.length).toBeLessThanOrEqual(5);
    // A misspelt name still finds the poet.
    expect((await searchPoets(normalizeForSearch('المتنبى')))[0]?.slug).toBe('al-mutanabbi');
    expect(await searchPoets('')).toEqual([]);
  });
});

describe('searchVerses', () => {
  it('finds exact normalized verse substring matches', async () => {
    const res = await searchVerses(parseLibraryQuery({ q: 'قفا نبك' }));
    expect(res.total).toBeGreaterThanOrEqual(1);
    expect(res.hits.some((h) => normalizeForSearch(h.sadr).includes('قفا نبك'))).toBe(true);
  });

  it('matches whole words and anchors words to the verse rather than its title', async () => {
    const opening = await searchVerses(parseLibraryQuery({ q: 'قفا نبك *' }));
    const hit = opening.hits.find((row) => row.poemSlug === 'imru-al-qays-muallaqa');
    expect(hit).toBeDefined();
    expect(opening.hits.every((row) => normalizeForSearch(row.sadr).startsWith('قفا نبك '))).toBe(
      true,
    );

    const endWord = normalizeForSearch(hit!.ajuz ?? hit!.sadr)
      .split(' ')
      .at(-1);
    const ending = await searchVerses(
      parseLibraryQuery({ q: '*' + endWord, poet: 'imru-al-qays' }),
    );
    expect(ending.hits.some((row) => row.id === hit!.id)).toBe(true);

    const words = await searchVerses(parseLibraryQuery({ q: 'نبك قفا', words: '1' }));
    expect(words.hits.some((row) => row.id === hit!.id)).toBe(true);

    const fragment = await searchVerses(parseLibraryQuery({ q: 'قفا نب*' }));
    expect(fragment.hits.some((row) => row.id === hit!.id)).toBe(false);
  });

  it('finds the same exact opening with attached or detached waw and does not relax it', async () => {
    const attached = await searchVerses(parseLibraryQuery({ q: 'يا منزل الآيات والفرقان*' }));
    const detached = await searchVerses(parseLibraryQuery({ q: 'يا منزل الآيات و الفرقان*' }));
    const expected = attached.hits.find((hit) => hit.poemSlug === 'al-qahtani-nuniyya');
    expect(expected).toBeDefined();
    expect(detached.hits.map((hit) => hit.id)).toEqual(attached.hits.map((hit) => hit.id));
    expect(detached.relaxedWords).toBeFalsy();
  });

  it('discovers verses by poet name', async () => {
    const res = await searchVerses(parseLibraryQuery({ q: 'المتنبي' }));
    expect(res.total).toBeGreaterThanOrEqual(1);
    expect(res.hits.some((h) => h.poetName?.includes('المتنبي'))).toBe(true);
  });

  it('discovers verses by poem title', async () => {
    const res = await searchVerses(parseLibraryQuery({ q: 'المقصورة الدريدية' }));
    expect(res.total).toBeGreaterThanOrEqual(1);
    expect(res.hits.some((h) => h.poemTitle?.includes('المقصورة'))).toBe(true);
  });

  it('supports diacritics-free and alef-normalized queries', async () => {
    const res = await searchVerses(parseLibraryQuery({ q: 'اذا الشعب يوما اراد الحياه' }));
    expect(res.total).toBe(1);
    expect(res.totalCapped).toBe(false);
    expect(res.hits[0]?.sadr).toContain('الشَّعْبُ');
  });

  it('falls back to fuzzy pg_trgm matching when exact/title yield fewer than page size', async () => {
    const res = await searchVerses(parseLibraryQuery({ q: 'العزايم' }));
    expect(res.total).toBeGreaterThanOrEqual(1);
    expect(res.hits.length).toBeGreaterThanOrEqual(1);
  });

  it('ranks exact verse matches before poet/title matches without duplicates', async () => {
    // "علي" / "المتنبي" / "أحمد" can match both verse text and poet/title.
    const res1 = await searchVerses(parseLibraryQuery({ q: 'أحمد', page: '1' }));
    const res2 = await searchVerses(parseLibraryQuery({ q: 'أحمد', page: '2' }));
    const ids = [...res1.hits, ...res2.hits].map((h) => h.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('preserves poet/title discovery even when exact verse hits exceed page size', async () => {
    // "على" within Abbasid poems has >20 exact verse hits AND matches the title
    // "على قدر أهل العزم" (mutanabbi-ala-qadr).
    const page1 = await searchVerses(parseLibraryQuery({ q: 'على', era: 'abbasid', page: '1' }));
    expect(page1.hits.length).toBe(LIBRARY_PAGE_SIZE);
    expect(page1.hasMore).toBe(true);

    const allIds = new Set(page1.hits.map((h) => h.id));
    let foundTitleMatch = page1.hits.some((h) => h.poemSlug === 'mutanabbi-ala-qadr');
    for (let p = 2; p <= 20 && !foundTitleMatch; p++) {
      const next = await searchVerses(
        parseLibraryQuery({ q: 'على', era: 'abbasid', page: String(p) }),
      );
      for (const h of next.hits) {
        expect(allIds.has(h.id)).toBe(false);
        allIds.add(h.id);
        if (h.poemSlug === 'mutanabbi-ala-qadr') foundTitleMatch = true;
      }
      if (!next.hasMore) break;
    }
    expect(foundTitleMatch).toBe(true);
  });

  it('produces deterministic ordering and accurate hasMore across pages', async () => {
    const a = await searchVerses(parseLibraryQuery({ q: 'ليل', page: '1' }));
    const b = await searchVerses(parseLibraryQuery({ q: 'ليل', page: '1' }));
    expect(a.hits.map((h) => h.id)).toEqual(b.hits.map((h) => h.id));
    expect(a.total).toBe(b.total);

    if (a.total > LIBRARY_PAGE_SIZE) {
      expect(a.hasMore).toBe(true);
      const p2 = await searchVerses(parseLibraryQuery({ q: 'ليل', page: '2' }));
      expect(p2.hits.length).toBeGreaterThan(0);
      const p1Ids = new Set(a.hits.map((h) => h.id));
      for (const h of p2.hits) expect(p1Ids.has(h.id)).toBe(false);
    }
  });

  it('handles filter-only (empty q) and no-result queries cleanly', async () => {
    const filtered = await searchVerses(parseLibraryQuery({ meter: 'mutaqarib' }));
    expect(filtered.total).toBeGreaterThanOrEqual(8);
    expect(filtered.hits.length).toBeGreaterThanOrEqual(8);

    const empty = await searchVerses(parseLibraryQuery({ q: 'زرافة', meter: 'tawil' }));
    expect(empty.total).toBe(0);
    expect(empty.totalCapped).toBe(false);
    expect(empty.hasMore).toBe(false);
    expect(empty.hits).toEqual([]);
  });

  it('finds newly integrated Batch 1 poems by verse, poet, title, and diacritics-free text', async () => {
    const byVerse = await searchVerses(parseLibraryQuery({ q: 'جزوى وهاتيك رباها' }));
    expect(byVerse.total).toBeGreaterThanOrEqual(1);
    expect(byVerse.hits.some((h) => h.poemSlug === 'umari-hadhihi-jazwa')).toBe(true);

    const byPoet = await searchVerses(parseLibraryQuery({ q: 'عبد الباقي العمري' }));
    expect(byPoet.total).toBeGreaterThanOrEqual(1);
    expect(byPoet.hits.some((h) => h.poetSlug === 'abd-al-baqi-al-umari')).toBe(true);

    const byTitle = await searchVerses(parseLibraryQuery({ q: 'يا وقعة إذ أطل' }));
    expect(byTitle.total).toBeGreaterThanOrEqual(1);
    expect(byTitle.hits.some((h) => h.poemSlug === 'khudari-ya-waqatan-idh-atalla')).toBe(true);

    const diacriticsFree = await searchVerses(parseLibraryQuery({ q: 'خذ بيدي ان بيننا نسب' }));
    expect(diacriticsFree.total).toBeGreaterThanOrEqual(1);
    expect(diacriticsFree.hits.some((h) => h.poemSlug === 'ibn-al-nahhas-khudh-bi-yadi')).toBe(
      true,
    );

    const batch2Poet = await searchVerses(parseLibraryQuery({ q: 'رؤبة بن العجاج' }));
    expect(batch2Poet.total).toBeGreaterThanOrEqual(1);
    expect(batch2Poet.hits.some((h) => h.poetSlug === 'ruba-bin-al-ajjaj')).toBe(true);

    const batch2Verse = await searchVerses(parseLibraryQuery({ q: 'دق شوال في قفا رمضان' }));
    expect(batch2Verse.total).toBeGreaterThanOrEqual(1);
    expect(batch2Verse.hits.some((h) => h.poemSlug === 'safi-hilli-daqqa-shawwal')).toBe(true);

    const batch3Poet = await searchVerses(parseLibraryQuery({ q: 'الكميت بن زيد' }));
    expect(batch3Poet.total).toBeGreaterThanOrEqual(1);
    expect(batch3Poet.hits.some((h) => h.poetSlug === 'al-kumayt-bin-zayd')).toBe(true);

    const batch3Title = await searchVerses(parseLibraryQuery({ q: 'لم أر كالفتيان' }));
    expect(batch3Title.total).toBeGreaterThanOrEqual(1);
    expect(batch3Title.hits.some((h) => h.poemSlug === 'adi-bin-zayd-158-5')).toBe(true);
  });

  it('finds famous poems by the names they are known by', async () => {
    const lamiyyat = await searchPoemsByName(normalizeForSearch('لامية'));
    expect(lamiyyat.map((p) => p.slug)).toEqual([
      'shanfara-lamiyyat-al-arab',
      'tughrai-lamiyyat-al-ajam',
      'ibn-al-wardi-lamiyya',
      'kab-banat-suad',
    ]);
    expect(lamiyyat[1]).toMatchObject({ name: 'لامية العجم', poetName: 'الطغرائي' });
    expect(lamiyyat[1]!.verseCount).toBeGreaterThan(50);

    const qahtani = await searchPoemsByName(normalizeForSearch('نونية القحطاني'));
    expect(qahtani.map((p) => p.slug)).toEqual(['al-qahtani-nuniyya']);

    // The verses of a named poem are in the results too, though none contains the name.
    const tughrai = await searchVerses(parseLibraryQuery({ q: 'لامية الطغرائي' }));
    expect(tughrai.hits.length).toBeGreaterThan(0);
    expect(tughrai.hits.every((h) => h.poemSlug === 'tughrai-lamiyyat-al-ajam')).toBe(true);

    expect(await searchPoemsByName(normalizeForSearch('قفا نبك'))).toEqual([]);
  });
});
