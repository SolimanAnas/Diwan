import { NextResponse, type NextRequest } from 'next/server';
import { getHeroVerse } from '@/lib/library';
import { LibraryPublicationUnavailable } from '@/lib/published-library';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export async function GET(request: NextRequest) {
  const exclude = request.nextUrl.searchParams.get('exclude');
  if (exclude !== null && !UUID_RE.test(exclude)) {
    return NextResponse.json({ error: 'invalid_exclude' }, { status: 400 });
  }
  let verse;
  try {
    verse = await getHeroVerse(exclude ?? undefined);
  } catch (error) {
    if (!(error instanceof LibraryPublicationUnavailable)) throw error;
    return NextResponse.json(
      { error: 'library_unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  if (!verse) {
    return NextResponse.json({ error: 'no_verses' }, { status: 404 });
  }
  return NextResponse.json(verse, { headers: { 'Cache-Control': 'no-store' } });
}
