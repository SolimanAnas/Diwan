import 'server-only';
import { schema } from '@workspace/db';
import {
  getLibrary,
  type LibraryPoem,
  type LibraryPoet,
  type LibraryVerse,
} from '@workspace/db/library';
import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import { getDb } from './db';
import { ACTIVITY_TAG, WITHDRAWN_TAG } from './library-tags';
import { optionalRead, readInTime } from './optional-read';

/*
 * The published library, held in memory.
 *
 * Poems, poets and verses come from the files shipped with the site (packages/db/seed), so reading
 * or searching them needs no database. The database keeps what people create, and two small things
 * library pages take from it, each cached for about a day:
 *
 * - the currently published poem IDs, so a takedown needs no new release;
 * - per poem, what readers shared, saved and recorded.
 *
 * A shared publication list authorizes text for at most 24 hours. Missing, invalidated or expired
 * lists never authorize text during an outage. Engagement counts are optional.
 */

/** A verse with its poem, in the order results are listed. */
export interface PublishedVerse {
  verse: LibraryVerse;
  poem: LibraryPoem;
}

export interface PublishedLibrary {
  /** By poet name, then slug; poems without a poet last. */
  poems: readonly LibraryPoem[];
  /** The poets of those poems, by name. */
  poets: readonly LibraryPoet[];
  /** Every verse, poem by poem in the order above. */
  verses: readonly PublishedVerse[];
  poemBySlug: ReadonlyMap<string, LibraryPoem>;
  poemById: ReadonlyMap<string, LibraryPoem>;
  poetBySlug: ReadonlyMap<string, LibraryPoet>;
  verseById: ReadonlyMap<string, PublishedVerse>;
  /** By poet slug: the poet's poems by title, then slug; untitled poems last. */
  poemsByPoet: ReadonlyMap<string, readonly LibraryPoem[]>;
}

/** Plain code-point order, as the database sorted these keys. Missing values come last. */
export function compareKeys(a: string | null | undefined, b: string | null | undefined): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  return a < b ? -1 : 1;
}

export function indexLibrary(
  records: { poems: readonly LibraryPoem[] },
  withdrawn: ReadonlySet<string>,
): PublishedLibrary {
  const poems = records.poems
    .filter(
      (poem) =>
        poem.isPublished && poem.verificationStatus !== 'rejected' && !withdrawn.has(poem.slug),
    )
    .sort(
      (a, b) =>
        compareKeys(a.poet?.nameNorm, b.poet?.nameNorm) ||
        compareKeys(a.poet?.slug, b.poet?.slug) ||
        compareKeys(a.slug, b.slug),
    );
  const verses = poems.flatMap((poem) => poem.verses.map((verse) => ({ verse, poem })));
  const poemsByPoet = new Map<string, LibraryPoem[]>();
  const poetBySlug = new Map<string, LibraryPoet>();
  for (const poem of poems) {
    if (!poem.poet) continue;
    poetBySlug.set(poem.poet.slug, poem.poet);
    const list = poemsByPoet.get(poem.poet.slug);
    if (list) list.push(poem);
    else poemsByPoet.set(poem.poet.slug, [poem]);
  }
  for (const list of poemsByPoet.values()) {
    list.sort((a, b) => compareKeys(a.titleNorm, b.titleNorm) || compareKeys(a.slug, b.slug));
  }
  return {
    poems,
    poets: [...poetBySlug.values()],
    verses,
    poemBySlug: new Map(poems.map((poem) => [poem.slug, poem])),
    poemById: new Map(poems.map((poem) => [poem.id, poem])),
    poetBySlug,
    verseById: new Map(verses.map((entry) => [entry.verse.id, entry])),
    poemsByPoet,
  };
}

const DAY_SECONDS = 86_400;

interface PublicationSnapshot {
  confirmedAt: number;
  publishedIds: string[];
}

async function readPublication(): Promise<PublicationSnapshot> {
  const { poems } = schema;
  const confirmedAt = Date.now();
  const rows = await getDb()
    .select({ id: poems.id })
    .from(poems)
    .where(and(eq(poems.isPublished, true), ne(poems.verificationStatus, 'rejected')))
    .orderBy(poems.id);
  return { confirmedAt, publishedIds: rows.map(({ id }) => id) };
}

/** The list every server shares. The data cache may answer with an old one while it refreshes. */
const getPublication = optionalRead<PublicationSnapshot | null>({
  name: 'library-publication-v3',
  tag: WITHDRAWN_TAG,
  // Refresh ahead of the day's end, so an ordinary background refresh has time to complete.
  seconds: DAY_SECONDS - 3600,
  otherwise: null,
  retainOnError: false,
  load: readPublication,
});

/** The list as the database holds it now. */
const getPublicationNow = optionalRead<PublicationSnapshot | null>({
  name: 'library-publication-now',
  otherwise: null,
  retainOnError: false,
  load: readPublication,
});

/** Never let a stale-while-revalidate cache entry authorize an expired publication list. */
function isFresh(snapshot: PublicationSnapshot | null): snapshot is PublicationSnapshot {
  if (!snapshot) return false;
  const age = Date.now() - snapshot.confirmedAt;
  return age >= 0 && age < DAY_SECONDS * 1000;
}

async function lastConfirmedPublication(): Promise<PublicationSnapshot | null> {
  const shared = await getPublication();
  // A cache miss or failed refresh may be an explicit invalidation. Never reuse an older
  // process-local list or the derived index in that case.
  if (!shared) return null;
  if (isFresh(shared)) return shared;
  // Next may return a stale shared entry while refreshing it. Verify directly, rather than
  // trusting it. The failure cooldown bounds repeated reads while the database is unavailable.
  const fresh = await getPublicationNow();
  return isFresh(fresh) ? fresh : null;
}

/**
 * Whether the database can say what is published. Ask before expiring the shared list: without an
 * answer there would be no list left to go by.
 */
export async function canConfirmPublication(): Promise<boolean> {
  try {
    await readInTime(readPublication);
    return true;
  } catch (error) {
    console.error('library publication could not be confirmed', error);
    return false;
  }
}

/** No confirmed list is at hand, and an outage is not proof that the bundled poems are published. */
export class LibraryPublicationUnavailable extends Error {
  constructor() {
    super('Library publication status temporarily unavailable');
    this.name = 'LibraryPublicationUnavailable';
  }
}

let current: { withdrawn: string; library: PublishedLibrary } | null = null;

/** What readers may see now. Only a list the database confirmed can authorize text. */
export async function getPublishedLibrary(): Promise<PublishedLibrary> {
  const snapshot = await lastConfirmedPublication();
  if (!snapshot) throw new LibraryPublicationUnavailable();
  const records = getLibrary();
  const published = new Set(snapshot.publishedIds);
  // Deleted rows and replacement IDs are also absent, not implicitly published.
  const withdrawn = records.poems
    .filter((poem) => !published.has(poem.id))
    .map((poem) => poem.slug);
  const key = withdrawn.join(' ');
  if (!current || current.withdrawn !== key) {
    current = { withdrawn: key, library: indexLibrary(records, new Set(withdrawn)) };
  }
  return current.library;
}

export interface LibraryActivity {
  /** Per poem slug: how often readers shared or saved it. Poems without any are left out. */
  engagement: Record<string, number>;
  /**
   * Per poem slug: its public recordings. A poem no reader ever recorded has no entry, so its
   * page need not ask; one whose recordings were all hidden or deleted has 0.
   */
  recordings: Record<string, number>;
}

/** What readers did with each poem, up to a day behind. */
export const getLibraryActivity = optionalRead<LibraryActivity>({
  name: 'library-activity',
  tag: ACTIVITY_TAG,
  seconds: DAY_SECONDS,
  otherwise: { engagement: {}, recordings: {} },
  load: async () => {
    const { poems, posts, savedItems, verses } = schema;
    const visible = and(isNull(posts.deletedAt), eq(posts.moderationState, 'visible'));
    const [posted, saved] = await Promise.all([
      getDb()
        .select({
          poem: poems.slug,
          shared: sql<number>`count(*) FILTER (WHERE ${visible})`.mapWith(Number),
          // Posts in groups are left out: a private group's activity is not counted in public.
          recordings:
            sql<number>`count(*) FILTER (WHERE ${visible} AND ${posts.kind} = 'recitation' AND ${posts.replyToId} IS NULL AND ${posts.groupId} IS NULL)`.mapWith(
              Number,
            ),
        })
        .from(posts)
        .innerJoin(poems, eq(poems.id, posts.poemId))
        .groupBy(poems.slug),
      getDb()
        .select({ poem: poems.slug, saves: sql<number>`count(*)`.mapWith(Number) })
        .from(savedItems)
        .innerJoin(verses, eq(verses.id, savedItems.verseId))
        .innerJoin(poems, eq(poems.id, verses.poemId))
        .groupBy(poems.slug),
    ]);
    const engagement: Record<string, number> = {};
    for (const { poem, shared } of posted) if (shared > 0) engagement[poem] = shared;
    for (const { poem, saves } of saved) engagement[poem] = (engagement[poem] ?? 0) + saves;
    return {
      engagement,
      recordings: Object.fromEntries(posted.map(({ poem, recordings }) => [poem, recordings])),
    };
  },
});
