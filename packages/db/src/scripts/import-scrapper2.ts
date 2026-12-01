import { loadRootEnv } from './env';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { firstLetter, normalizeForSearch } from '@workspace/arabic';
import { eq, sql } from 'drizzle-orm';
import { createDatabase, requireDatabaseUrl } from '../client';
import { deriveVerseColumns } from '../corpus-import';
import { poems, poets, sources, verses } from '../schema';

const DEFAULT_SCRAPPER2_DIR = path.resolve(process.cwd(), '../../scrapper/scrapper_2/poets');
const ARCHIVE_SOURCE_KEY = 'scrapper2-classical-archive';

const METER_MAP: Record<string, string | null> = {
  الطويل: 'tawil',
  المديد: 'madid',
  البسيط: 'basit',
  'مخلع البسيط': 'basit',
  الوافر: 'wafir',
  'مجزوء الوافر': 'wafir',
  الوفير: 'wafir',
  الكامل: 'kamil',
  'مجزوء الكامل': 'kamil',
  'أحذ الكامل': 'kamil',
  الكاملم: 'kamil',
  الهزج: 'hazaj',
  الرجز: 'rajaz',
  'مجزوء الرجز': 'rajaz',
  الرمل: 'ramal',
  'مجزوء الرمل': 'ramal',
  السريع: 'sari',
  السرييع: 'sari',
  المنسرح: 'munsarih',
  الخفيف: 'khafif',
  'مجزوء الخفيف': 'khafif',
  '<bahrالخفيف>': 'khafif',
  المضارع: 'mudari',
  المقتضب: 'muqtadab',
  المجتث: 'mujtathth',
  المتقارب: 'mutaqarib',
  المتدارك: 'mutadarak',
  موشح: null,
  الموشح: null,
  الدوبيت: null,
  دوبيت: null,
  المواليا: null,
  السلسلة: null,
  'شعر التفعيلة': null,
  عامي: null,
};

interface ParsedPoetInfo {
  nameAr: string;
  birthYearAh: number | null;
  deathYearAh: number | null;
  birthYearCe: number | null;
  deathYearCe: number | null;
  bioAr: string | null;
  eraSlug: string;
  isPublicDomain: boolean;
}

function stripDiacriticsAndTatweel(s: string): string {
  return s.replace(/[\u064b-\u065f\u0670\u0640]/g, '').trim();
}

function parseRange(line: string, suffix: string): [number | null, number | null] {
  if (!line.includes(suffix)) return [null, null];
  const isBefore = line.includes(`ق.${suffix}`);
  const nums = [...line.matchAll(/(\d{1,4})/g)].map((m) => Number(m[1]));
  if (nums.length === 0) return [null, null];
  const sign = isBefore ? -1 : 1;
  if (nums.length === 1) {
    return [null, nums[0]! * sign];
  }
  return [nums[0]! * sign, nums[nums.length - 1]! * sign];
}

function inferEra(deathYearCe: number | null, deathYearAh: number | null, bio: string): string {
  if (bio.includes('مخضرم') || (deathYearCe !== null && deathYearCe >= 622 && deathYearCe <= 661)) {
    return 'early-islamic';
  }
  if (bio.includes('جاهلي') || (deathYearCe !== null && deathYearCe < 622)) {
    return 'jahili';
  }
  if (
    bio.includes('أندلسي') ||
    bio.includes('الأندلس') ||
    bio.includes('قرطب') ||
    bio.includes('إشبيل')
  ) {
    return 'andalusian';
  }
  if (deathYearCe !== null) {
    if (deathYearCe <= 750) return 'umayyad';
    if (deathYearCe <= 1258) return 'abbasid';
    if (deathYearCe <= 1517) return 'mamluk';
    if (deathYearCe <= 1798) return 'ottoman';
    return 'modern';
  }
  if (deathYearAh !== null) {
    if (deathYearAh <= 40) return 'early-islamic';
    if (deathYearAh <= 132) return 'umayyad';
    if (deathYearAh <= 656) return 'abbasid';
    if (deathYearAh <= 923) return 'mamluk';
    if (deathYearAh <= 1213) return 'ottoman';
    return 'modern';
  }
  return 'abbasid';
}

function parsePoetInfo(rawInfo: string): ParsedPoetInfo | null {
  const clean = rawInfo.replace(/^\uFEFF/, '').trim();
  if (!clean) return null;
  const lines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && l !== '*');
  if (lines.length === 0) return null;

  const nameAr = lines[0]!.replace(/\s+/g, ' ').trim();
  let birthYearAh: number | null = null;
  let deathYearAh: number | null = null;
  let birthYearCe: number | null = null;
  let deathYearCe: number | null = null;
  const bioLines: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const l = lines[i]!;
    if (/[\d؟]\s*-\s*[\d؟].*ه(?:\s|$)/.test(l) || /ق\.ه(?:\s|$)/.test(l)) {
      const [bAh, dAh] = parseRange(l, 'ه');
      birthYearAh = bAh;
      deathYearAh = dAh;
    } else if (/[\d؟]\s*-\s*[\d؟].*م(?:\s|$)/.test(l) || /ق\.م(?:\s|$)/.test(l)) {
      const [bCe, dCe] = parseRange(l, 'م');
      birthYearCe = bCe;
      deathYearCe = dCe;
    } else {
      bioLines.push(l);
    }
  }

  const bioAr = bioLines.length > 0 ? bioLines.join('\n\n') : null;
  const isPdByCe = deathYearCe !== null && deathYearCe <= 1945;
  const isPdByAh =
    deathYearCe === null && deathYearAh !== null && (deathYearAh < 0 || deathYearAh <= 1364);
  const isPublicDomain = isPdByCe || isPdByAh;

  return {
    nameAr,
    birthYearAh,
    deathYearAh,
    birthYearCe,
    deathYearCe,
    bioAr,
    eraSlug: inferEra(deathYearCe, deathYearAh, bioAr ?? ''),
    isPublicDomain,
  };
}

function cleanVerseHalf(s: string): string {
  return s
    .replace(/<[^>]+>/g, ' ')
    .replace(/[\u200c-\u200f]/g, '')
    .replace(/\u06a9/g, '\u0643')
    .replace(/\u06cc/g, '\u064a')
    .replace(/\s+/g, ' ')
    .trim();
}

function parsePoemVerses(rawPoem: string) {
  const lines = rawPoem
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const parsed: Array<{
    position: number;
    sourceLine: number;
    sadr: string;
    ajuz: string | null;
    sadrNorm: string;
    ajuzNorm: string | null;
    textNorm: string;
    phoneticKey: string;
    firstLetter: string;
  }> = [];

  for (const line of lines) {
    if (line.startsWith('<') && line.endsWith('>')) continue;
    let sadrRaw: string;
    let ajuzRaw: string | null = null;
    if (line.includes('/')) {
      const idx = line.indexOf('/');
      sadrRaw = line.slice(0, idx);
      ajuzRaw = line.slice(idx + 1);
    } else {
      sadrRaw = line;
    }
    const sadr = cleanVerseHalf(sadrRaw);
    const ajuz = ajuzRaw !== null ? cleanVerseHalf(ajuzRaw) : null;
    if (!sadr || !firstLetter(sadr)) continue;
    const validAjuz = ajuz && ajuz.length > 0 ? ajuz : null;
    const derived = deriveVerseColumns(sadr, validAjuz ?? undefined);
    const position = parsed.length + 1;
    if (position > 32000) break;
    parsed.push({
      position,
      sourceLine: position,
      sadr,
      ajuz: validAjuz,
      ...derived,
    });
  }
  return parsed;
}

function normalizeRhyme(qafiya: string | undefined): string | null {
  if (!qafiya) return null;
  const clean = stripDiacriticsAndTatweel(qafiya);
  if (/^[\u0621-\u064a]$/.test(clean)) return clean;
  return null;
}

function inferForm(bahr: string): 'classical' | 'tafila' | 'other' {
  if (bahr === 'شعر التفعيلة') return 'tafila';
  if (
    bahr === 'موشح' ||
    bahr === 'الموشح' ||
    bahr === 'الدوبيت' ||
    bahr === 'دوبيت' ||
    bahr === 'المواليا' ||
    bahr === 'السلسلة' ||
    bahr === 'عامي'
  ) {
    return 'other';
  }
  return 'classical';
}

function hashText(s: string): string {
  return createHash('sha1').update(s).digest('base64url').slice(0, 16);
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const dirArg = args.find((a) => !a.startsWith('--'));
  const poetsDir = dirArg ? path.resolve(dirArg) : DEFAULT_SCRAPPER2_DIR;

  if (!fs.existsSync(poetsDir)) {
    throw new Error(`scrapper_2 poets directory not found: ${poetsDir}`);
  }

  loadRootEnv();
  const handle = createDatabase(requireDatabaseUrl(), {
    max: 1,
    applicationName: 'import-scrapper2',
  });
  const { db } = handle;

  try {
    console.log(`Loading existing corpus index from PostgreSQL (dryRun=${dryRun})...`);

    // 1. Existing poets (never overwrite!)
    const existingPoetRows = await db
      .select({
        id: poets.id,
        importKey: poets.importKey,
        slug: poets.slug,
        nameAr: poets.nameAr,
      })
      .from(poets);

    const poetByNameNorm = new Map<string, { id: string; slug: string }>();
    const usedPoetKeys = new Set<string>();
    const usedPoetSlugs = new Set<string>();

    for (const p of existingPoetRows) {
      if (p.importKey) usedPoetKeys.add(p.importKey);
      usedPoetSlugs.add(p.slug);
      const normName = normalizeForSearch(p.nameAr);
      if (normName && !poetByNameNorm.has(normName)) {
        poetByNameNorm.set(normName, { id: p.id, slug: p.slug });
      }
    }

    // 2. Existing poems & opening verses (never repeat or overwrite!)
    const existingPoemRows = await db
      .select({
        id: poems.id,
        importKey: poems.importKey,
        slug: poems.slug,
        poetId: poems.poetId,
        titleNorm: poems.titleNorm,
      })
      .from(poems);

    const usedPoemKeys = new Set<string>();
    const usedPoemSlugs = new Set<string>();
    const seenPoetTitle = new Set<string>();

    for (const pm of existingPoemRows) {
      if (pm.importKey) usedPoemKeys.add(pm.importKey);
      usedPoemSlugs.add(pm.slug);
      if (pm.poetId && pm.titleNorm) {
        seenPoetTitle.add(`${pm.poetId}|${pm.titleNorm}`);
      }
    }

    // Load all existing first-verse normalized texts (position = 1) + full-verse hashes
    const firstVerseRows = await db
      .select({ textNorm: verses.textNorm })
      .from(verses)
      .where(eq(verses.position, 1));

    const seenOpeningVerses = new Set<string>();
    for (const v of firstVerseRows) {
      seenOpeningVerses.add(hashText(v.textNorm));
    }

    console.log(
      `Existing DB: ${existingPoetRows.length} poets, ${existingPoemRows.length} poems, ${firstVerseRows.length} opening verses indexed.`,
    );

    // 3. Ensure archive source row exists (append-only, never overwrites other sources)
    let archiveSourceId: string | null = null;
    const [existingSource] = await db
      .select({ id: sources.id })
      .from(sources)
      .where(eq(sources.importKey, ARCHIVE_SOURCE_KEY));

    if (existingSource) {
      archiveSourceId = existingSource.id;
    } else if (!dryRun) {
      const [insertedSource] = await db
        .insert(sources)
        .values({
          importKey: ARCHIVE_SOURCE_KEY,
          kind: 'digital_reference',
          title: 'أرشيف الشعر العربي الكلاسيكي (scrapper_2)',
          accessedOn: '2026-12-02',
          rightsStatus: 'public_domain',
          notes:
            'Bulk public-domain classical poetry archive imported from local scrapper_2 dataset (filtered strictly to poets deceased <= 1945 CE).',
        })
        .returning({ id: sources.id });
      archiveSourceId = insertedSource!.id;
    }

    // 4. Stream poet files
    const files = fs
      .readdirSync(poetsDir)
      .filter((f) => f.endsWith('.txt'))
      .sort((a, b) => Number(a.replace('.txt', '')) - Number(b.replace('.txt', '')));

    const stats = {
      filesScanned: files.length,
      skippedNonPublicDomain: 0,
      poetsMatchedExisting: 0,
      poetsCreated: 0,
      poemsSkippedDuplicate: 0,
      poemsSkippedEmpty: 0,
      poemsImported: 0,
      versesImported: 0,
    };

    const BATCH_POEM_FLUSH = 150;
    const BATCH_VERSE_CHUNK = 1000;

    let pendingPoems: Array<{
      poemValues: typeof poems.$inferInsert;
      verseRows: Array<Omit<typeof verses.$inferInsert, 'poemId'> & { rhymeLetter: string | null }>;
    }> = [];

    async function flushBatch() {
      if (dryRun || pendingPoems.length === 0) {
        pendingPoems = [];
        return;
      }

      const insertedPoems = await db
        .insert(poems)
        .values(pendingPoems.map((p) => p.poemValues))
        .onConflictDoNothing()
        .returning({ id: poems.id, importKey: poems.importKey });

      const poemIdByKey = new Map<string, string>();
      for (const row of insertedPoems) {
        if (row.importKey) poemIdByKey.set(row.importKey, row.id);
      }

      const allVerseValues: (typeof verses.$inferInsert)[] = [];
      for (const item of pendingPoems) {
        const poemId = item.poemValues.importKey
          ? poemIdByKey.get(item.poemValues.importKey)
          : undefined;
        if (!poemId) continue;
        for (const v of item.verseRows) {
          allVerseValues.push({
            ...v,
            poemId,
          });
        }
      }

      for (let i = 0; i < allVerseValues.length; i += BATCH_VERSE_CHUNK) {
        const chunk = allVerseValues.slice(i, i + BATCH_VERSE_CHUNK);
        await db.insert(verses).values(chunk).onConflictDoNothing();
      }

      pendingPoems = [];
    }

    for (const file of files) {
      const fileId = file.replace('.txt', '');
      const raw = JSON.parse(fs.readFileSync(path.join(poetsDir, file), 'utf8')) as Record<
        string,
        unknown
      >;
      const infoRaw = typeof raw.info === 'string' ? raw.info : '';
      const parsedInfo = parsePoetInfo(infoRaw);
      if (!parsedInfo || !parsedInfo.isPublicDomain) {
        stats.skippedNonPublicDomain++;
        continue;
      }

      const normName = normalizeForSearch(parsedInfo.nameAr);
      let poetId: string | null = null;
      const existingPoet = poetByNameNorm.get(normName);

      if (existingPoet) {
        poetId = existingPoet.id;
        stats.poetsMatchedExisting++;
      } else {
        const importKey = `s2-poet-${fileId}`;
        const slug = usedPoetSlugs.has(`s2-poet-${fileId}`)
          ? `s2-poet-${fileId}-${hashText(parsedInfo.nameAr).slice(0, 4)}`
          : `s2-poet-${fileId}`;

        if (!dryRun) {
          const [insertedPoet] = await db
            .insert(poets)
            .values({
              importKey,
              slug,
              nameAr: parsedInfo.nameAr,
              nameNorm: normName,
              eraSlug: parsedInfo.eraSlug,
              birthYearCe: parsedInfo.birthYearCe,
              deathYearCe: parsedInfo.deathYearCe,
              birthYearAh: parsedInfo.birthYearAh,
              deathYearAh: parsedInfo.deathYearAh,
              bioAr: parsedInfo.bioAr,
              bioSourceId: parsedInfo.bioAr ? archiveSourceId : null,
              verificationStatus: 'unreviewed',
            })
            .onConflictDoNothing()
            .returning({ id: poets.id, slug: poets.slug });

          if (insertedPoet) {
            poetId = insertedPoet.id;
          } else {
            const [fallback] = await db
              .select({ id: poets.id })
              .from(poets)
              .where(eq(poets.importKey, importKey));
            poetId = fallback?.id ?? null;
          }
        } else {
          poetId = `dry-${fileId}`;
        }

        usedPoetKeys.add(importKey);
        usedPoetSlugs.add(slug);
        if (poetId) poetByNameNorm.set(normName, { id: poetId, slug });
        stats.poetsCreated++;
      }

      if (!poetId) continue;

      for (const [poemNum, entry] of Object.entries(raw)) {
        if (poemNum === 'info' || !entry || typeof entry !== 'object') continue;
        const pObj = entry as { bahr?: string; qafiya?: string; poem?: string };
        if (!pObj.poem || typeof pObj.poem !== 'string') {
          stats.poemsSkippedEmpty++;
          continue;
        }

        const parsedVerses = parsePoemVerses(pObj.poem);
        if (parsedVerses.length === 0) {
          stats.poemsSkippedEmpty++;
          continue;
        }

        const firstVerse = parsedVerses[0]!;
        const openingHash = hashText(firstVerse.textNorm);
        const titleAr = firstVerse.sadr;
        const titleNorm = normalizeForSearch(titleAr);
        const poetTitleKey = `${poetId}|${titleNorm}`;

        // Deduplicate against existing curated DB + already seen poems in this run
        if (seenOpeningVerses.has(openingHash) || seenPoetTitle.has(poetTitleKey)) {
          stats.poemsSkippedDuplicate++;
          continue;
        }

        const poemKey = `s2-${fileId}-${poemNum}`;
        if (usedPoemKeys.has(poemKey)) {
          stats.poemsSkippedDuplicate++;
          continue;
        }

        let slug = poemKey;
        if (usedPoemSlugs.has(slug)) {
          slug = `${poemKey}-${openingHash.slice(0, 6)}`;
        }

        const bahr = (pObj.bahr ?? '').trim();
        const meterSlug = METER_MAP[bahr] ?? null;
        const form = inferForm(bahr);
        const rhymeLetter = normalizeRhyme(pObj.qafiya);

        seenOpeningVerses.add(openingHash);
        seenPoetTitle.add(poetTitleKey);
        usedPoemKeys.add(poemKey);
        usedPoemSlugs.add(slug);

        pendingPoems.push({
          poemValues: {
            importKey: poemKey,
            slug,
            poetId,
            titleAr,
            titleNorm,
            form,
            meterSlug,
            rhymeLetter,
            completeness: 'complete',
            sourceId: archiveSourceId ?? 'dry-source',
            sourceLocator: `poets/${file}#${poemNum}`,
            textOrigin: 'editorial_transcription',
            rightsStatus: 'public_domain',
            rightsNote: parsedInfo.deathYearCe
              ? `The poet died in ${parsedInfo.deathYearCe} CE; the work is in the public domain.`
              : `Classical pre-modern poet (${parsedInfo.deathYearAh ?? ''} AH); the work is in the public domain.`,
            attributionConfidence: 'attributed',
            verificationStatus: 'unreviewed',
            editorialNote: bahr && meterSlug === null ? `Archive form/meter label: ${bahr}.` : null,
            isPublished: true,
          },
          verseRows: parsedVerses.map((v) => ({
            ...v,
            rhymeLetter,
          })),
        });

        stats.poemsImported++;
        stats.versesImported += parsedVerses.length;

        if (pendingPoems.length >= BATCH_POEM_FLUSH) {
          await flushBatch();
          if (stats.poemsImported % 5000 < BATCH_POEM_FLUSH) {
            console.log(
              `Progress: ${stats.poemsImported} poems / ${stats.versesImported} verses imported...`,
            );
          }
        }
      }
    }

    await flushBatch();

    const [finalPoetsRow] = await db.select({ count: sql<number>`count(*)::int` }).from(poets);
    const [finalPoemsRow] = await db.select({ count: sql<number>`count(*)::int` }).from(poems);
    const [finalVersesRow] = await db.select({ count: sql<number>`count(*)::int` }).from(verses);

    console.log('IMPORT STATS:', JSON.stringify(stats, null, 2));
    console.log('DATABASE TOTALS:', {
      poets: finalPoetsRow?.count ?? 0,
      poems: finalPoemsRow?.count ?? 0,
      verses: finalVersesRow?.count ?? 0,
    });
  } finally {
    await handle.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
