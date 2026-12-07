/**
 * Curated Hero Verse collection (exclusive source for Homepage Hero + بيت اليوم).
 *
 * Source of truth: /diwan_hero_verses_expanded.md (Step 1 audit).
 * Only entries that are:
 * - present in the markdown curated collection
 * - not marked for attribution/review exclusion (Sections 6/15/inline review notes)
 * - mapped to an existing verified, published, poem-linked verse in the DB (matched by
 *   text against the seed corpus; entries 135+ come from the second expansion list)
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
  { entryNumber: 2, poemSlug: 'zuhayr-muallaqa', position: 50 },
  { entryNumber: 56, poemSlug: 'hatim-amawi-qad-tala', position: 3 },
  { entryNumber: 135, poemSlug: 'imru-al-qays-muallaqa', position: 1 },
  { entryNumber: 136, poemSlug: 'imru-al-qays-muallaqa', position: 18 },
  { entryNumber: 137, poemSlug: 'imru-al-qays-muallaqa', position: 44 },
  { entryNumber: 138, poemSlug: 'imru-al-qays-muallaqa', position: 50 },
  { entryNumber: 139, poemSlug: 'imru-al-qays-muallaqa', position: 46 },
  { entryNumber: 140, poemSlug: 'tarafa-muallaqa', position: 1 },
  { entryNumber: 141, poemSlug: 'tarafa-muallaqa', position: 111 },
  { entryNumber: 142, poemSlug: 'tarafa-muallaqa', position: 86 },
  { entryNumber: 144, poemSlug: 'amr-bin-kulthum-muallaqa', position: 1 },
  { entryNumber: 146, poemSlug: 'antara-muallaqa', position: 43 },
  { entryNumber: 147, poemSlug: 'antara-muallaqa', position: 66 },
  { entryNumber: 150, poemSlug: 'zuhayr-muallaqa', position: 1 },
  { entryNumber: 151, poemSlug: 'zuhayr-muallaqa', position: 28 },
  { entryNumber: 153, poemSlug: 'samawal-idha-al-maru-lam-yadnas', position: 1 },
  { entryNumber: 154, poemSlug: 'samawal-idha-al-maru-lam-yadnas', position: 3 },
  { entryNumber: 155, poemSlug: 'samawal-idha-al-maru-lam-yadnas', position: 22 },
  { entryNumber: 159, poemSlug: 'labid-muallaqa', position: 1 },
  { entryNumber: 165, poemSlug: 'jarir-ban-al-khalit', position: 5 },
  { entryNumber: 167, poemSlug: 'farazdaq-hadha-alladhi', position: 1 },
  { entryNumber: 168, poemSlug: 'farazdaq-hadha-alladhi', position: 13 },
  { entryNumber: 169, poemSlug: 'jamil-ala-layta-rayan', position: 1 },
  { entryNumber: 175, poemSlug: 'buhturi-suntu-nafsi', position: 1 },
  { entryNumber: 184, poemSlug: 'abu-firas-araka', position: 9 },
  { entryNumber: 185, poemSlug: 'sharif-radi-ya-zabyata-al-ban', position: 1 },
  { entryNumber: 187, poemSlug: 'maarri-fi-sabil-al-majd', position: 2 },
  { entryNumber: 188, poemSlug: 'ibn-zaydun-nuniyya', position: 1 },
  { entryNumber: 189, poemSlug: 'ibn-zaydun-nuniyya', position: 7 },
  { entryNumber: 191, poemSlug: 'rundi-li-kulli-shay', position: 1 },
  { entryNumber: 192, poemSlug: 'busiri-burda', position: 1 },
  { entryNumber: 193, poemSlug: 'busiri-burda', position: 3 },
  { entryNumber: 195, poemSlug: 'hilli-sali-al-rimah', position: 19 },
  { entryNumber: 196, poemSlug: 'hilli-sali-al-rimah', position: 20 },
  { entryNumber: 197, poemSlug: 'tughrai-lamiyyat-al-ajam', position: 1 },
  { entryNumber: 198, poemSlug: 'tughrai-lamiyyat-al-ajam', position: 38 },
] as const;
