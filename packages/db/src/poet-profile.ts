/* The shape of a poet's biography and the helpers that need no data: shared by every app. */

export interface PoetProfile {
  /** Matches the poet's slug in the corpus. */
  slug: string;
  /** Honorific or the epithet the poet is known by. */
  epithet: string | null;
  /** Where the poet was born or lived, as a short phrase. */
  place: string | null;
  /** One or two sentences: the short form, used on the daily card. */
  bio: string;
  /** Life: origins, travels, patrons, how it ended. Blank line = new paragraph. */
  life: string;
  /** The poetry: themes, style, best-known poems. Blank line = new paragraph. */
  poetry: string;
  /** Up to three short notes on what the poet is known for. */
  knownFor: string[];
  /** The reference the biography rests on, e.g. «الأعلام — خير الدين الزركلي». */
  reference: string;
  /** 0 = best known. */
  fameRank: number;
}

/** How a source is cited under a biography. */
export function citeSource(source: { title: string; authorOrEditor?: string | null }): string {
  return source.authorOrEditor ? `${source.title} — ${source.authorOrEditor}` : source.title;
}

/** A library poet record (poets.bio_*) as a profile; null when the poet has no biography. */
export function profileFromRecord(record: {
  slug: string;
  bioAr: string | null;
  bioLifeAr: string | null;
  bioPoetryAr: string | null;
  epithet: string | null;
  birthplace: string | null;
  knownFor: string[] | null;
  fameRank: number | null;
  reference: string | null;
}): PoetProfile | null {
  if (!record.bioAr) return null;
  return {
    slug: record.slug,
    epithet: record.epithet,
    place: record.birthplace,
    bio: record.bioAr,
    life: record.bioLifeAr ?? '',
    poetry: record.bioPoetryAr ?? '',
    knownFor: record.knownFor ?? [],
    reference: record.reference ?? '',
    fameRank: record.fameRank ?? 9999,
  };
}

function hash(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * The Poet of the Day: the same poet for everyone on a given (UTC) day.
 * `ranked` is the pool, best-known first (the library's poets that have a
 * biography). It is walked in order and shifted by day, so the best-known poets
 * come around first and none repeats before the whole pool has been shown.
 * `shift` steps further along it (the refresh button).
 */
export function poetOfTheDaySlug(
  dayKey: string,
  ranked: readonly string[],
  shift = 0,
): string | null {
  if (ranked.length === 0) return null;
  const day = Math.floor(Date.parse(`${dayKey}T00:00:00Z`) / 86_400_000);
  // A fixed per-pool offset keeps the cycle from starting at the same poet on every deployment.
  const offset = hash('poet-of-the-day') % ranked.length;
  const start = Number.isNaN(day) ? hash(dayKey) : day + offset;
  return ranked[(((start + shift) % ranked.length) + ranked.length) % ranked.length]!;
}
