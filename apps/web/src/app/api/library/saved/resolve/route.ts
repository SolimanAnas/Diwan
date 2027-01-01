import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getPublishedLibrary, LibraryPublicationUnavailable } from '@/lib/published-library';
import { readJson } from '@/lib/request-body';

const headers = { 'Cache-Control': 'no-store' };

const resolveSchema = z.object({
  verseIds: z.array(z.string().uuid()).max(200).default([]),
  poetIds: z.array(z.string().uuid()).max(200).default([]),
  poemIds: z.array(z.string().uuid()).max(200).default([]),
});

/** The titles and text behind a reader's saved ids. Public library data only. */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body.ok) {
    return NextResponse.json({ error: 'invalid_body' }, { status: body.status, headers });
  }
  const parsed = resolveSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_payload' }, { status: 400, headers });
  }

  const { verseIds, poetIds, poemIds } = parsed.data;
  const library = await getPublishedLibrary().catch((error) => {
    if (!(error instanceof LibraryPublicationUnavailable)) throw error;
    return null;
  });
  if (!library) {
    return NextResponse.json({ error: 'library_unavailable' }, { status: 503, headers });
  }
  const poetsById = new Map(library.poets.map((poet) => [poet.id, poet]));

  return NextResponse.json(
    {
      verses: [...new Set(verseIds)].flatMap((id) => {
        const entry = library.verseById.get(id.toLowerCase());
        if (!entry) return [];
        const { verse, poem } = entry;
        return [
          {
            id: verse.id,
            sadr: verse.sadr,
            ajuz: verse.ajuz,
            poetName: poem.poet?.nameAr ?? null,
            poetSlug: poem.poet?.slug ?? null,
            poemTitle: poem.titleAr,
            poemSlug: poem.slug,
          },
        ];
      }),
      poets: [...new Set(poetIds)].flatMap((id) => {
        const poet = poetsById.get(id.toLowerCase());
        if (!poet) return [];
        return [
          { id: poet.id, slug: poet.slug, nameAr: poet.nameAr, eraName: poet.era?.nameAr ?? null },
        ];
      }),
      poems: [...new Set(poemIds)].flatMap((id) => {
        const poem = library.poemById.get(id.toLowerCase());
        if (!poem) return [];
        return [
          {
            id: poem.id,
            slug: poem.slug,
            titleAr: poem.titleAr,
            poetName: poem.poet?.nameAr ?? null,
            poetSlug: poem.poet?.slug ?? null,
          },
        ];
      }),
    },
    { headers },
  );
}
