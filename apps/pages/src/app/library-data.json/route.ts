import { finalLetter, firstLetter, rhymeLetterClass } from '@workspace/arabic';
import { getLibrary } from '@/lib/corpus';

export const dynamic = 'force-static';

/**
 * Everything the browser needs to work with the library without a server:
 * search, the verse of the day, «أكمل البيت», verse matching in the duel and
 * the practice opponent's verses. Compact arrays, not objects, to keep it
 * small enough to store for offline use.
 *
 * poets:  [slug, name, era]
 * poems:  [slug, title, poet index (-1 none), meter, rhyme letter, verified (0/1)]
 * verses: [poem index, position, صدر, عجز, first letter, last letter]
 */
export function GET() {
  const { poets, poems } = getLibrary();
  const poetIndex = new Map(poets.map((poet, index) => [poet.slug, index]));
  return Response.json({
    poets: poets.map((poet) => [poet.slug, poet.nameAr, poet.era?.nameAr ?? '']),
    poems: poems.map((poem) => [
      poem.slug,
      poem.titleAr ?? '',
      poem.poet ? (poetIndex.get(poem.poet.slug) ?? -1) : -1,
      poem.meterName ?? '',
      poem.rhymeLetter ?? '',
      poem.provenance.verification.status === 'verified' ? 1 : 0,
    ]),
    verses: poems.flatMap((poem, index) =>
      poem.verses.map((verse) => [
        index,
        verse.position,
        verse.sadr,
        verse.ajuz ?? '',
        firstLetter(verse.sadr)?.letter ?? '',
        (poem.rhymeLetter
          ? rhymeLetterClass(poem.rhymeLetter)
          : finalLetter(verse.ajuz ?? verse.sadr)) ?? '',
      ]),
    ),
  });
}
