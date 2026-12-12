/*
 * The archive and the curated library number their verses independently, so a verse is
 * identified across them by its poem slug and its position in the poem, never by an ID.
 */
export interface VersePair {
  slug: string;
  position: number;
}

export interface VerseText {
  sadr: string;
  ajuz: string | null;
}

export interface CuratedVerseLookup {
  curated: string[];
  verified: Record<string, VerseText>;
}

/** A live verification must cover the displayed wording, not just the same verse position. */
export function isVerifiedArchiveHit(
  hit: VerseText & { poemSlug: string; position: number; verificationStatus: string },
  verified: Readonly<Record<string, VerseText>> | null,
): boolean {
  if (!verified) return hit.verificationStatus === 'verified';
  const live = verified[pairKey(hit.poemSlug, hit.position)];
  return live?.sadr === hit.sadr && live.ajuz === hit.ajuz;
}

export const MAX_CURATED_PAIRS = 40;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

export function pairKey(slug: string, position: number): string {
  return `${slug}:${position}`;
}

/** Parse "slug:position,slug:position". Returns null for malformed or oversized input. */
export function parseVersePairs(raw: string | null): VersePair[] | null {
  if (!raw) return null;
  const parts = raw.split(',');
  if (parts.length === 0 || parts.length > MAX_CURATED_PAIRS) return null;
  const pairs: VersePair[] = [];
  for (const part of parts) {
    const at = part.lastIndexOf(':');
    if (at <= 0) return null;
    const slug = part.slice(0, at);
    const positionText = part.slice(at + 1);
    if (slug.length > 80 || !SLUG_RE.test(slug) || !/^\d{1,6}$/u.test(positionText)) return null;
    pairs.push({ slug, position: Number(positionText) });
  }
  return pairs;
}
