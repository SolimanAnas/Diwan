import { NextResponse } from 'next/server';
import { z } from 'zod';
import { cancelRankedQueue, enqueueRankedMatch, pollRankedQueue } from '@/lib/duels/matchmaking';
import { isSameOrigin } from '@/lib/http';
import { getViewer } from '@/lib/viewer';
import { readJson } from '@/lib/request-body';

const headers = { 'Cache-Control': 'no-store' };

const enqueueSchema = z.object({
  mode: z.enum(['last_letter', 'same_letter']),
});

export async function GET() {
  const viewer = await getViewer();
  if (!viewer?.profile) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers });
  }
  const result = await pollRankedQueue(viewer.user.id);
  return NextResponse.json(result, { headers });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403, headers });
  }
  const viewer = await getViewer();
  if (!viewer?.profile) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers });
  }
  const body = await readJson(request);
  if (!body.ok) {
    return NextResponse.json({ error: 'invalid_body' }, { status: body.status, headers });
  }
  const parsed = enqueueSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_mode' }, { status: 400, headers });
  }
  try {
    const result = await enqueueRankedMatch(viewer.user.id, parsed.data.mode);
    return NextResponse.json(result, { headers });
  } catch (err) {
    // The error's own text can hold the failed query and its values: log it, never send it.
    console.error('Joining the ranked queue failed', err);
    return NextResponse.json({ error: 'matchmaking_failed' }, { status: 409, headers });
  }
}

export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403, headers });
  }
  const viewer = await getViewer();
  if (!viewer?.profile) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers });
  }
  const result = await cancelRankedQueue(viewer.user.id);
  return NextResponse.json(result, { headers });
}
