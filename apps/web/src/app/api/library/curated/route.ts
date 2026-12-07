import { NextResponse, type NextRequest } from 'next/server';
import { parseVersePairs } from '@/lib/curated-pairs';
import { findCuratedVerses } from '@/lib/library';

/**
 * GET /api/library/curated?pairs=<slug>:<position>,… — which archive verses also exist in
 * the curated library. Verses are matched by poem slug and position, never by ID. Reads
 * public library data only and holds no user information.
 */
export async function GET(request: NextRequest) {
  const pairs = parseVersePairs(request.nextUrl.searchParams.get('pairs'));
  if (!pairs) return NextResponse.json({ error: 'invalid_pairs' }, { status: 400 });
  const found = await findCuratedVerses(pairs);
  return NextResponse.json(
    { curated: [...found] },
    { headers: { 'Cache-Control': 'public, max-age=300' } },
  );
}
