import { schema } from '@workspace/db';
import { and, eq, inArray } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { readJson } from '@/lib/request-body';

const { eras, poems, poets, verses } = schema;
const headers = { 'Cache-Control': 'no-store' };

const resolveSchema = z.object({
  verseIds: z.array(z.string().uuid()).max(200).default([]),
  poetIds: z.array(z.string().uuid()).max(200).default([]),
  poemIds: z.array(z.string().uuid()).max(200).default([]),
});

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body.ok) {
    return NextResponse.json({ error: 'invalid_body' }, { status: body.status, headers });
  }
  const parsed = resolveSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_payload' }, { status: 400, headers });
  }

  const db = getDb();
  const { verseIds, poetIds, poemIds } = parsed.data;

  const [verseRows, poetRows, poemRows] = await Promise.all([
    verseIds.length > 0
      ? db
          .select({
            id: verses.id,
            sadr: verses.sadr,
            ajuz: verses.ajuz,
            poetName: poets.nameAr,
            poetSlug: poets.slug,
            poemTitle: poems.titleAr,
            poemSlug: poems.slug,
          })
          .from(verses)
          .innerJoin(poems, eq(poems.id, verses.poemId))
          .leftJoin(poets, eq(poets.id, poems.poetId))
          .where(and(inArray(verses.id, verseIds), eq(poems.isPublished, true)))
      : Promise.resolve([]),
    poetIds.length > 0
      ? db
          .select({
            id: poets.id,
            slug: poets.slug,
            nameAr: poets.nameAr,
            eraName: eras.nameAr,
          })
          .from(poets)
          .leftJoin(eras, eq(eras.slug, poets.eraSlug))
          .where(inArray(poets.id, poetIds))
      : Promise.resolve([]),
    poemIds.length > 0
      ? db
          .select({
            id: poems.id,
            slug: poems.slug,
            titleAr: poems.titleAr,
            poetName: poets.nameAr,
            poetSlug: poets.slug,
          })
          .from(poems)
          .leftJoin(poets, eq(poets.id, poems.poetId))
          .where(and(inArray(poems.id, poemIds), eq(poems.isPublished, true)))
      : Promise.resolve([]),
  ]);

  return NextResponse.json(
    {
      verses: verseRows,
      poets: poetRows,
      poems: poemRows,
    },
    { headers },
  );
}
