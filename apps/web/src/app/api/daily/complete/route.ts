import { NextResponse } from 'next/server';
import { getCompleteVersePuzzle } from '@/lib/daily';
import { UUID_RE } from '@/lib/http';

export async function GET(request: Request) {
  const exclude = new URL(request.url).searchParams.get('exclude');
  const excludeId = exclude && UUID_RE.test(exclude) ? exclude : undefined;
  const puzzle = await getCompleteVersePuzzle({ excludeId });
  if (!puzzle) {
    return NextResponse.json({ error: 'no_puzzle' }, { status: 404 });
  }
  return NextResponse.json(puzzle, { headers: { 'Cache-Control': 'no-store' } });
}
