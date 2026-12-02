import { getLibrary } from '@/lib/corpus';

export const dynamic = 'force-static';

/**
 * What the library search reads in the browser: every poem (slug, title,
 * poet) and every verse as [poem index, position, صدر, عجز].
 */
export function GET() {
  const { poems } = getLibrary();
  return Response.json({
    poems: poems.map((poem) => [poem.slug, poem.titleAr ?? '', poem.poet?.nameAr ?? '']),
    verses: poems.flatMap((poem, index) =>
      poem.verses.map((verse) => [index, verse.position, verse.sadr, verse.ajuz ?? '']),
    ),
  });
}
