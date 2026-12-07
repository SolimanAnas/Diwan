import { NextResponse, type NextRequest } from 'next/server';
import { getCuratedHeroVerse } from '@/lib/library';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const HERO_VERSE_ID_RE = /^hero-verse-\d+$/u;

export async function GET(request: NextRequest) {
  const exclude = request.nextUrl.searchParams.get('exclude');
  if (exclude !== null && !UUID_RE.test(exclude) && !HERO_VERSE_ID_RE.test(exclude)) {
    return NextResponse.json({ error: 'invalid_exclude' }, { status: 400 });
  }
  const verse = await getCuratedHeroVerse(exclude ?? undefined);
  if (!verse) {
    return NextResponse.json({ error: 'no_verses' }, { status: 404 });
  }
  return NextResponse.json(verse, { headers: { 'Cache-Control': 'no-store' } });
}
