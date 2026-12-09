import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { containsArabic } from '@workspace/arabic';
import type { Database } from './client';
import { poets, sources } from './schema';

/**
 * Poet biographies: written once in seed/poet-bios.json, imported into the
 * library's poet records. The database rule applies as everywhere: no biography
 * without a source, so each entry names one of the file's sources.
 */

const key = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u);
const arabic = z.string().trim().min(1).refine(containsArabic, 'must contain Arabic text');

const sourceSchema = z.strictObject({
  key,
  kind: z.enum(['print_edition', 'manuscript', 'digital_reference', 'license_agreement']),
  title: z.string().trim().min(1),
  authorOrEditor: z.string().trim().min(1).optional(),
  rightsStatus: z.enum(['public_domain', 'licensed', 'unknown']),
  notes: z.string().trim().min(1).optional(),
});

const poetBioSchema = z.strictObject({
  slug: key,
  source: key,
  epithet: arabic.nullable(),
  birthplace: arabic.nullable(),
  bio: arabic,
  life: arabic,
  poetry: arabic,
  knownFor: z.array(arabic).max(3),
});

const poetBiosSchema = z.strictObject({
  $comment: z.string().optional(),
  sources: z.array(sourceSchema).min(1),
  poets: z.array(poetBioSchema).min(1),
});

export type PoetBiosFile = z.infer<typeof poetBiosSchema>;

export function parsePoetBios(raw: unknown, where = 'poet-bios.json'): PoetBiosFile {
  const parsed = poetBiosSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `${where}:\n  - ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n  - ')}`,
    );
  }
  return parsed.data;
}

/** Policy check; `corpusPoetSlugs` are the poets the corpus defines. Empty list = importable. */
export function validatePoetBios(
  file: PoetBiosFile,
  corpusPoetSlugs: ReadonlySet<string>,
): string[] {
  const problems: string[] = [];
  const sourceKeys = new Set(file.sources.map((s) => s.key));
  const seen = new Set<string>();
  for (const poet of file.poets) {
    if (seen.has(poet.slug)) problems.push(`duplicate poet "${poet.slug}"`);
    seen.add(poet.slug);
    if (!corpusPoetSlugs.has(poet.slug)) problems.push(`"${poet.slug}": not a poet in the corpus`);
    if (!sourceKeys.has(poet.source))
      problems.push(`"${poet.slug}": unknown source "${poet.source}"`);
  }
  return problems;
}

/**
 * Write the biographies onto the poets already imported from the corpus.
 * Idempotent; a poet missing from the database is reported, not created.
 */
export async function importPoetBios(
  db: Database,
  file: PoetBiosFile,
): Promise<{ sources: number; poets: number; missing: string[] }> {
  return db.transaction(async (tx) => {
    const sourceIds = new Map<string, string>();
    for (const s of file.sources) {
      const values = {
        importKey: s.key,
        kind: s.kind,
        title: s.title,
        authorOrEditor: s.authorOrEditor ?? null,
        rightsStatus: s.rightsStatus,
        notes: s.notes ?? null,
      };
      const [row] = await tx
        .insert(sources)
        .values(values)
        .onConflictDoUpdate({ target: sources.importKey, set: values })
        .returning({ id: sources.id });
      sourceIds.set(s.key, row!.id);
    }
    const missing: string[] = [];
    let written = 0;
    for (const [rank, p] of file.poets.entries()) {
      const updated = await tx
        .update(poets)
        .set({
          bioAr: p.bio,
          bioLifeAr: p.life,
          bioPoetryAr: p.poetry,
          epithet: p.epithet,
          birthplace: p.birthplace,
          knownFor: p.knownFor,
          fameRank: rank,
          bioSourceId: sourceIds.get(p.source)!,
        })
        .where(eq(poets.slug, p.slug))
        .returning({ id: poets.id });
      if (updated.length === 0) missing.push(p.slug);
      else written += 1;
    }
    return { sources: file.sources.length, poets: written, missing };
  });
}
