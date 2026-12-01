import { NextResponse, type NextRequest } from 'next/server';
import { getRandomVerifiedVerse } from '@/lib/library';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/** GET /api/verses/random?exclude=<verseId> — a random verified verse with its provenance. */
export async function GET(request: NextRequest) {
  const exclude = request.nextUrl.searchParams.get('exclude');
  if (exclude !== null && !UUID_RE.test(exclude)) {
    return NextResponse.json({ error: 'invalid_exclude' }, { status: 400 });
  }
  const verse = await getRandomVerifiedVerse(exclude ?? undefined);
  if (!verse) {
    return NextResponse.json({ error: 'no_verses' }, { status: 404 });
  }
  return NextResponse.json(verse, { headers: { 'Cache-Control': 'no-store' } });
}
