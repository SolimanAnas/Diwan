import 'server-only';
import { schema } from '@workspace/db';
import { asc, eq } from 'drizzle-orm';
import { getDb } from './db';

export interface Taste {
  interests: { slug: string; nameAr: string }[];
  favoritePoets: { slug: string; nameAr: string }[];
}

/** A reader's literary taste: chosen poetic purposes and favourite poets. */
export async function getTaste(userId: string): Promise<Taste> {
  const db = getDb();
  const [interests, favoritePoets] = await Promise.all([
    db
      .select({ slug: schema.themes.slug, nameAr: schema.themes.nameAr })
      .from(schema.profileInterests)
      .innerJoin(schema.themes, eq(schema.themes.slug, schema.profileInterests.themeSlug))
      .where(eq(schema.profileInterests.userId, userId))
      .orderBy(asc(schema.themes.sortOrder)),
    db
      .select({ slug: schema.poets.slug, nameAr: schema.poets.nameAr })
      .from(schema.profileFavoritePoets)
      .innerJoin(schema.poets, eq(schema.poets.id, schema.profileFavoritePoets.poetId))
      .where(eq(schema.profileFavoritePoets.userId, userId))
      .orderBy(asc(schema.profileFavoritePoets.position)),
  ]);
  return { interests, favoritePoets };
}

export async function getTasteOptions() {
  const db = getDb();
  const [themes, poets] = await Promise.all([
    db
      .select({ slug: schema.themes.slug, nameAr: schema.themes.nameAr })
      .from(schema.themes)
      .orderBy(asc(schema.themes.sortOrder)),
    db
      .select({ slug: schema.poets.slug, nameAr: schema.poets.nameAr })
      .from(schema.poets)
      .orderBy(asc(schema.poets.nameNorm)),
  ]);
  return { themes, poets };
}

export const TASTE_MAX = 6;
