import { schema } from '@workspace/db';
import { and, eq, inArray } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withinActionLimit } from '@/lib/action-limits';
import { getDb } from '@/lib/db';
import { isSameOrigin } from '@/lib/http';
import { getViewer } from '@/lib/viewer';
import { readJson } from '@/lib/request-body';

const headers = { 'Cache-Control': 'no-store' };

const syncSchema = z.object({
  verseIds: z.array(z.string().uuid()).max(200).default([]),
  poetIds: z.array(z.string().uuid()).max(200).default([]),
  poemIds: z.array(z.string().uuid()).max(200).default([]),
});

async function loadUserSavedIds(userId: string) {
  const db = getDb();
  const rows = await db
    .select({
      verseId: schema.savedItems.verseId,
      poetId: schema.savedItems.poetId,
      poemId: schema.savedItems.poemId,
    })
    .from(schema.savedItems)
    .where(eq(schema.savedItems.userId, userId));

  return {
    verseIds: rows.flatMap((r) => (r.verseId ? [r.verseId] : [])),
    poetIds: rows.flatMap((r) => (r.poetId ? [r.poetId] : [])),
    poemIds: rows.flatMap((r) => (r.poemId ? [r.poemId] : [])),
  };
}

export async function GET() {
  const viewer = await getViewer();
  if (!viewer?.profile) {
    return NextResponse.json(
      { signedIn: false, verseIds: [], poetIds: [], poemIds: [] },
      { headers },
    );
  }
  const ids = await loadUserSavedIds(viewer.user.id);
  return NextResponse.json({ signedIn: true, ...ids }, { headers });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403, headers });
  }
  const viewer = await getViewer();
  if (!viewer?.profile) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers });
  }
  if (!(await withinActionLimit(viewer.user.id, 'saveSync'))) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429, headers });
  }
  const body = await readJson(request);
  if (!body.ok) {
    return NextResponse.json({ error: 'invalid_body' }, { status: body.status, headers });
  }
  const parsed = syncSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_payload' }, { status: 400, headers });
  }

  const db = getDb();
  const { verseIds, poetIds, poemIds } = parsed.data;

  if (verseIds.length > 0) {
    const validVerses = await db
      .select({ id: schema.verses.id })
      .from(schema.verses)
      .innerJoin(schema.poems, eq(schema.poems.id, schema.verses.poemId))
      .where(and(inArray(schema.verses.id, verseIds), eq(schema.poems.isPublished, true)));
    if (validVerses.length > 0) {
      await db
        .insert(schema.savedItems)
        .values(validVerses.map((v) => ({ userId: viewer.user.id, verseId: v.id })))
        .onConflictDoNothing();
    }
  }

  if (poetIds.length > 0) {
    const validPoets = await db
      .select({ id: schema.poets.id })
      .from(schema.poets)
      .where(inArray(schema.poets.id, poetIds));
    if (validPoets.length > 0) {
      await db
        .insert(schema.savedItems)
        .values(validPoets.map((p) => ({ userId: viewer.user.id, poetId: p.id })))
        .onConflictDoNothing();
    }
  }

  if (poemIds.length > 0) {
    const validPoems = await db
      .select({ id: schema.poems.id })
      .from(schema.poems)
      .where(and(inArray(schema.poems.id, poemIds), eq(schema.poems.isPublished, true)));
    if (validPoems.length > 0) {
      await db
        .insert(schema.savedItems)
        .values(validPoems.map((p) => ({ userId: viewer.user.id, poemId: p.id })))
        .onConflictDoNothing();
    }
  }

  const merged = await loadUserSavedIds(viewer.user.id);
  return NextResponse.json({ signedIn: true, ...merged }, { headers });
}
