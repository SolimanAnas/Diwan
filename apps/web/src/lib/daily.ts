import 'server-only';
import { poetOfTheDaySlug, type PoetProfile } from '@workspace/db/poet-profile';
import { buildDayKey, deterministicIndex, shuffleDeterministic } from './daily-rules';
import {
  getCuratedHeroVerses,
  getPoetPage,
  toFeaturedVerse,
  type FeaturedVerse,
  type PoemListItem,
  type PoetPage,
} from './library';
import { compareKeys, getPublishedLibrary } from './published-library';

export interface CompleteVerseOption {
  id: string;
  ajuz: string;
}

export interface CompleteVersePuzzle {
  id: string;
  dayKey: string | null;
  sadr: string;
  rhymeLetter: string | null;
  poet: FeaturedVerse['poet'];
  poem: FeaturedVerse['poem'];
  provenance: FeaturedVerse['provenance'];
  options: CompleteVerseOption[];
  correctId: string;
}

/** Deterministic Verse of the Day from the curated Hero Verse collection. */
export async function getDailyVerse(
  date: Date = new Date(),
  /** Steps past today's verse (the refresh button); 0 is the verse everyone sees. */
  shift = 0,
): Promise<{ dayKey: string; verse: FeaturedVerse } | null> {
  const dayKey = buildDayKey(date);
  const pool = await getCuratedHeroVerses();
  if (pool.length === 0) return null;
  const index = (deterministicIndex(`daily-verse:${dayKey}`, pool.length) + shift) % pool.length;
  return { dayKey, verse: toFeaturedVerse(pool[index]!) };
}

/** How many candidates the wrong answers are drawn from. */
const DISTRACTOR_POOL = 12;

/**
 * Builds a 4-option complete-the-verse puzzle from the curated Hero Verse collection.
 * When `dayKey` is provided, both the target verse and distractors are deterministic.
 */
export async function getCompleteVersePuzzle(options?: {
  dayKey?: string | null;
  excludeId?: string;
}): Promise<CompleteVersePuzzle | null> {
  const dayKey = options?.dayKey ?? null;
  const pool = await getCuratedHeroVerses();
  const targets = dayKey ? pool : pool.filter(({ verse }) => verse.id !== options?.excludeId);
  const target =
    targets[
      dayKey
        ? deterministicIndex(`complete-verse:${dayKey}`, targets.length)
        : Math.floor(Math.random() * targets.length)
    ];
  if (!target) return null;
  const { id, ajuz, rhymeLetter } = target.verse;

  // Prefer distractors with the same rhyme letter, then fill from any of the collection.
  const others = pool.filter(({ verse }) => verse.id !== id && verse.ajuz !== ajuz);
  const ordered = dayKey ? others : shuffleDeterministic(others, `pool:${id}-${Math.random()}`);
  const sameRhyme = ordered.filter(
    ({ verse }) => rhymeLetter !== null && verse.rhymeLetter === rhymeLetter,
  );
  const candidates = [...sameRhyme, ...ordered.filter((entry) => !sameRhyme.includes(entry))].slice(
    0,
    DISTRACTOR_POOL,
  );

  const distractors: CompleteVerseOption[] = [];
  const seenAjuz = new Set<string>();
  for (const { verse } of dayKey
    ? shuffleDeterministic(candidates, `distractors:${dayKey}`)
    : candidates) {
    if (!verse.ajuz || seenAjuz.has(verse.ajuz)) continue;
    seenAjuz.add(verse.ajuz);
    distractors.push({ id: verse.id, ajuz: verse.ajuz });
    if (distractors.length === 3) break;
  }
  if (distractors.length === 0) return null;

  const { sadr, poet, poem, provenance } = toFeaturedVerse(target);
  return {
    id,
    dayKey,
    sadr,
    rhymeLetter,
    poet,
    poem,
    provenance,
    options: shuffleDeterministic(
      [{ id, ajuz: ajuz! }, ...distractors],
      dayKey ? `options:${dayKey}` : `options:${id}-${Date.now()}`,
    ),
    correctId: id,
  };
}

export interface PoetOfTheDay {
  dayKey: string;
  page: PoetPage;
  profile: PoetProfile;
  /** The poet's best-known poem in the library, for a verse to open with. */
  featured: PoemListItem | null;
}

/**
 * Poet of the Day: a deterministic pick among the library's poets that have a
 * biography and at least one readable poem, best-known first. `shift` steps
 * further along that list (the refresh button).
 */
export async function getPoetOfTheDay(
  date: Date = new Date(),
  shift = 0,
): Promise<PoetOfTheDay | null> {
  const dayKey = buildDayKey(date);
  const { poets } = await getPublishedLibrary();
  const ranked = poets
    .filter((poet) => poet.bioAr)
    .sort((a, b) => (a.fameRank ?? 9999) - (b.fameRank ?? 9999) || compareKeys(a.slug, b.slug));
  const slug = poetOfTheDaySlug(
    dayKey,
    ranked.map((poet) => poet.slug),
    shift,
  );
  const page = slug ? await getPoetPage(slug) : null;
  if (!page?.profile) return null;
  const featured =
    [...page.poems].sort(
      (a, b) => b.popularityScore - a.popularityScore || a.slug.localeCompare(b.slug),
    )[0] ?? null;
  return { dayKey, page, profile: page.profile, featured };
}
