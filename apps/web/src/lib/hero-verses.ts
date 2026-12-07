/**
 * Curated Hero Verse collection (exclusive source for Homepage Hero + بيت اليوم).
 *
 * Source of truth: /diwan_hero_verses_expanded.md (Step 1 audit).
 * Only entries that are:
 * - present in the markdown curated collection
 * - not marked for attribution/review exclusion (Sections 6/15/inline review notes)
 * - mapped to an existing verified, published, poem-linked verse in the DB
 * are included here. No random/general-corpus fallback is allowed.
 *
 * Mapping is by poem slug + verse position (stable within a poem).
 */
export interface CuratedHeroVerseRef {
  /** Original numbered entry in diwan_hero_verses_expanded.md */
  entryNumber: number;
  poemSlug: string;
  /** 1-based verse position within the poem */
  position: number;
}

export const CURATED_HERO_VERSE_REFS: readonly CuratedHeroVerseRef[] = [
  { entryNumber: 3, poemSlug: 'zuhayr-muallaqa', position: 51 },
  { entryNumber: 4, poemSlug: 'zuhayr-muallaqa', position: 53 },
  { entryNumber: 5, poemSlug: 'zuhayr-muallaqa', position: 54 },
  { entryNumber: 6, poemSlug: 'mutanabbi-ala-qadr', position: 1 },
  { entryNumber: 7, poemSlug: 'mutanabbi-ala-qadr', position: 2 },
  { entryNumber: 10, poemSlug: 'mutanabbi-idha-ghamarta', position: 1 },
  { entryNumber: 16, poemSlug: 'mutanabbi-wa-harra-qalbah', position: 9 },
  { entryNumber: 21, poemSlug: 'shafii-da-al-ayyam', position: 1 },
  { entryNumber: 31, poemSlug: 'shabbi-iradat-al-hayat', position: 1 },
  { entryNumber: 32, poemSlug: 'shabbi-iradat-al-hayat', position: 2 },
  { entryNumber: 42, poemSlug: 'abu-tammam-amuriyya', position: 1 },
  { entryNumber: 43, poemSlug: 'abu-tammam-amuriyya', position: 2 },
  { entryNumber: 44, poemSlug: 'shawqi-salu-qalbi', position: 2 },
  { entryNumber: 45, poemSlug: 'shawqi-salu-qalbi', position: 3 },
  { entryNumber: 53, poemSlug: 'shafii-da-al-ayyam', position: 3 },
  { entryNumber: 55, poemSlug: 'hatim-amawi-qad-tala', position: 2 },
  { entryNumber: 60, poemSlug: 'rusafi-hiya-al-akhlaq-tanbutu', position: 1 },
  { entryNumber: 65, poemSlug: 'hafiz-al-lugha', position: 3 },
  { entryNumber: 74, poemSlug: 'abu-firas-araka', position: 8 },
  { entryNumber: 79, poemSlug: 'zuhayr-muallaqa', position: 46 },
  { entryNumber: 80, poemSlug: 'zuhayr-muallaqa', position: 48 },
  { entryNumber: 96, poemSlug: 'mutanabbi-wa-harra-qalbah', position: 7 },
  { entryNumber: 97, poemSlug: 'mutanabbi-wa-harra-qalbah', position: 8 },
  { entryNumber: 123, poemSlug: 'hafiz-al-lugha', position: 1 },
] as const;
