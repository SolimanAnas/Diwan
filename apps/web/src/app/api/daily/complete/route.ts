import { NextResponse } from 'next/server';
import { getCompleteVersePuzzle } from '@/lib/daily';

export async function GET(request: Request) {
  const excludeId = new URL(request.url).searchParams.get('exclude') ?? undefined;
  const puzzle = await getCompleteVersePuzzle({ excludeId });
  if (!puzzle) {
    return NextResponse.json({ error: 'no_puzzle' }, { status: 404 });
  }
  return NextResponse.json(puzzle, { headers: { 'Cache-Control': 'no-store' } });
}
