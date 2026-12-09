/*
 * Editorial profiles of the best-known poets. The text lives in
 * seed/poet-bios.json (the single source), which is imported into the library's
 * poet records (poets.bio_*) with the reference it rests on; this module reads
 * the same file for places that run without a database (the static edition).
 * Listed from the most famous down: the order is the "fame rank", and it is the
 * pool the Poet of the Day draws from.
 *
 * Dates are not kept here: birth and death years come from the poet's record.
 */

import bios from '../seed/poet-bios.json';
import { citeSource, type PoetProfile } from './poet-profile';

export { citeSource, poetOfTheDaySlug, profileFromRecord, type PoetProfile } from './poet-profile';

const SOURCE_BY_KEY = new Map(bios.sources.map((source) => [source.key, source]));

export const POET_PROFILES: readonly PoetProfile[] = bios.poets.map((poet, index) => ({
  slug: poet.slug,
  epithet: poet.epithet,
  place: poet.birthplace,
  bio: poet.bio,
  life: poet.life,
  poetry: poet.poetry,
  knownFor: poet.knownFor,
  reference: citeSource(SOURCE_BY_KEY.get(poet.source)!),
  fameRank: index,
}));

const PROFILE_BY_SLUG = new Map(POET_PROFILES.map((profile) => [profile.slug, profile]));

/** The profile in the seed file, if one has been written. */
export function getPoetProfile(slug: string): PoetProfile | null {
  return PROFILE_BY_SLUG.get(slug) ?? null;
}
