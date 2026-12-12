import { createHash, randomUUID } from 'node:crypto';
import {
  createReadStream,
  createWriteStream,
  mkdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import { createDatabase, requireDatabaseUrl } from '../client';
import { eras, meters, poems, poets, sources, verses } from '../schema';
import { loadRootEnv } from './env';

loadRootEnv();

const OUT_DIR = join(process.cwd(), 'dist-sqlite');
const DB_PATH = join(OUT_DIR, 'diwan.db');
const MANIFEST_PATH = join(OUT_DIR, 'diwan-manifest.json');
const SCHEMA_VERSION = 1;
const POEM_BATCH = 500;

async function sha256File(filePath: string): Promise<string> {
  const hash = createHash('sha256');
  await new Promise<void>((resolve, reject) => {
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve());
    stream.on('error', reject);
  });
  return hash.digest('hex');
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  rmSync(DB_PATH, { force: true });

  const pg = createDatabase(requireDatabaseUrl(), { max: 2 });
  const sqlite = new DatabaseSync(DB_PATH);

  try {
    sqlite.exec(`
      PRAGMA journal_mode = MEMORY;
      PRAGMA synchronous = OFF;
      PRAGMA temp_store = MEMORY;
      PRAGMA cache_size = -65536;
      PRAGMA page_size = 4096;

      CREATE TABLE meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE eras (
        slug TEXT PRIMARY KEY,
        name_ar TEXT NOT NULL,
        sort_order INTEGER NOT NULL
      );

      CREATE TABLE meters (
        slug TEXT PRIMARY KEY,
        name_ar TEXT NOT NULL,
        sort_order INTEGER NOT NULL
      );

      CREATE TABLE sources (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        url TEXT,
        license TEXT,
        rights_status TEXT NOT NULL
      );

      CREATE TABLE poets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT NOT NULL UNIQUE,
        slug TEXT NOT NULL UNIQUE,
        name_ar TEXT NOT NULL,
        name_norm TEXT NOT NULL,
        full_name_ar TEXT,
        era_slug TEXT,
        birth_year_ah INTEGER,
        death_year_ah INTEGER,
        birth_year_ce INTEGER,
        death_year_ce INTEGER
      );

      CREATE TABLE poems (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT NOT NULL UNIQUE,
        slug TEXT NOT NULL UNIQUE,
        poet_id INTEGER REFERENCES poets(id),
        title_ar TEXT,
        title_norm TEXT,
        meter_slug TEXT,
        rhyme_letter TEXT,
        completeness TEXT NOT NULL,
        source_id INTEGER NOT NULL REFERENCES sources(id),
        source_locator TEXT,
        text_origin TEXT NOT NULL,
        rights_status TEXT NOT NULL,
        rights_note TEXT,
        attribution_confidence TEXT NOT NULL,
        verification_status TEXT NOT NULL,
        verified_at TEXT,
        editorial_note TEXT
      );

      CREATE TABLE verses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT NOT NULL UNIQUE,
        poem_id INTEGER NOT NULL REFERENCES poems(id),
        position INTEGER NOT NULL,
        source_line INTEGER,
        sadr TEXT NOT NULL,
        ajuz TEXT,
        sadr_norm TEXT NOT NULL,
        ajuz_norm TEXT,
        text_norm TEXT NOT NULL,
        phonetic_key TEXT NOT NULL,
        first_letter TEXT NOT NULL,
        rhyme_letter TEXT
      );
    `);

    const eligibleRights = ['public_domain', 'licensed'] as const;

    const [eraRows, meterRows, sourceRows] = await Promise.all([
      pg.db.select().from(eras).orderBy(asc(eras.sortOrder)),
      pg.db.select().from(meters).orderBy(asc(meters.sortOrder)),
      pg.db
        .select({
          id: sources.id,
          title: sources.title,
          url: sources.url,
          license: sources.license,
          rightsStatus: sources.rightsStatus,
        })
        .from(sources)
        .where(inArray(sources.rightsStatus, [...eligibleRights])),
    ]);

    const insertEra = sqlite.prepare(
      'INSERT INTO eras (slug, name_ar, sort_order) VALUES (?, ?, ?)',
    );
    for (const row of eraRows) {
      insertEra.run(row.slug, row.nameAr, row.sortOrder);
    }

    const insertMeter = sqlite.prepare(
      'INSERT INTO meters (slug, name_ar, sort_order) VALUES (?, ?, ?)',
    );
    for (const row of meterRows) {
      insertMeter.run(row.slug, row.nameAr, row.sortOrder);
    }

    const sourceIdMap = new Map<string, number>();
    const insertSource = sqlite.prepare(
      'INSERT INTO sources (uuid, title, url, license, rights_status) VALUES (?, ?, ?, ?, ?)',
    );
    for (const row of sourceRows) {
      const res = insertSource.run(row.id, row.title, row.url, row.license, row.rightsStatus);
      sourceIdMap.set(row.id, Number(res.lastInsertRowid));
    }

    // Export only eligible published, non-rejected poems whose source is also eligible.
    const eligiblePoems = await pg.db
      .select({
        id: poems.id,
        slug: poems.slug,
        poetId: poems.poetId,
        titleAr: poems.titleAr,
        titleNorm: poems.titleNorm,
        meterSlug: poems.meterSlug,
        rhymeLetter: poems.rhymeLetter,
        completeness: poems.completeness,
        sourceId: poems.sourceId,
        sourceLocator: poems.sourceLocator,
        textOrigin: poems.textOrigin,
        rightsStatus: poems.rightsStatus,
        rightsNote: poems.rightsNote,
        attributionConfidence: poems.attributionConfidence,
        verificationStatus: poems.verificationStatus,
        verifiedAt: poems.verifiedAt,
        editorialNote: poems.editorialNote,
      })
      .from(poems)
      .innerJoin(sources, eq(sources.id, poems.sourceId))
      .where(
        and(
          eq(poems.isPublished, true),
          ne(poems.verificationStatus, 'rejected'),
          inArray(poems.rightsStatus, [...eligibleRights]),
          inArray(sources.rightsStatus, [...eligibleRights]),
        ),
      )
      .orderBy(asc(poems.slug));

    const eligiblePoetUuids = [
      ...new Set(eligiblePoems.flatMap((p) => (p.poetId ? [p.poetId] : []))),
    ];
    const poetIdMap = new Map<string, number>();
    const insertPoet = sqlite.prepare(`
      INSERT INTO poets (
        uuid, slug, name_ar, name_norm, full_name_ar, era_slug,
        birth_year_ah, death_year_ah, birth_year_ce, death_year_ce
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    if (eligiblePoetUuids.length > 0) {
      const poetRows = await pg.db
        .select()
        .from(poets)
        .where(inArray(poets.id, eligiblePoetUuids))
        .orderBy(asc(poets.nameNorm), asc(poets.slug));

      sqlite.exec('BEGIN');
      for (const row of poetRows) {
        const res = insertPoet.run(
          row.id,
          row.slug,
          row.nameAr,
          row.nameNorm,
          row.fullNameAr,
          row.eraSlug,
          row.birthYearAh,
          row.deathYearAh,
          row.birthYearCe,
          row.deathYearCe,
        );
        poetIdMap.set(row.id, Number(res.lastInsertRowid));
      }
      sqlite.exec('COMMIT');
    }

    const insertPoem = sqlite.prepare(`
      INSERT INTO poems (
        uuid, slug, poet_id, title_ar, title_norm, meter_slug, rhyme_letter,
        completeness, source_id, source_locator, text_origin, rights_status,
        rights_note, attribution_confidence, verification_status, verified_at, editorial_note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertVerse = sqlite.prepare(`
      INSERT INTO verses (
        uuid, poem_id, position, source_line, sadr, ajuz,
        sadr_norm, ajuz_norm, text_norm, phonetic_key, first_letter, rhyme_letter
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    let verseCount = 0;
    for (let i = 0; i < eligiblePoems.length; i += POEM_BATCH) {
      const batch = eligiblePoems.slice(i, i + POEM_BATCH);
      const poemIdMap = new Map<string, number>();

      sqlite.exec('BEGIN');
      for (const p of batch) {
        const srcRowId = sourceIdMap.get(p.sourceId);
        if (!srcRowId) continue;
        const poetRowId = p.poetId ? (poetIdMap.get(p.poetId) ?? null) : null;
        const res = insertPoem.run(
          p.id,
          p.slug,
          poetRowId,
          p.titleAr,
          p.titleNorm,
          p.meterSlug,
          p.rhymeLetter,
          p.completeness,
          srcRowId,
          p.sourceLocator,
          p.textOrigin,
          p.rightsStatus,
          p.rightsNote,
          p.attributionConfidence,
          p.verificationStatus,
          p.verifiedAt ? p.verifiedAt.toISOString() : null,
          p.editorialNote,
        );
        poemIdMap.set(p.id, Number(res.lastInsertRowid));
      }

      const batchUuids = [...poemIdMap.keys()];
      if (batchUuids.length > 0) {
        const verseRows = await pg.db
          .select()
          .from(verses)
          .where(inArray(verses.poemId, batchUuids))
          .orderBy(asc(verses.poemId), asc(verses.position));

        for (const v of verseRows) {
          const poemRowId = poemIdMap.get(v.poemId);
          if (!poemRowId) continue;
          insertVerse.run(
            v.id,
            poemRowId,
            v.position,
            v.sourceLine,
            v.sadr,
            v.ajuz,
            v.sadrNorm,
            v.ajuzNorm,
            v.textNorm,
            v.phoneticKey,
            v.firstLetter,
            v.rhymeLetter,
          );
          verseCount++;
        }
      }
      sqlite.exec('COMMIT');

      if ((i + POEM_BATCH) % 10_000 === 0 || i + POEM_BATCH >= eligiblePoems.length) {
        console.info(
          `Exported ${Math.min(i + POEM_BATCH, eligiblePoems.length)}/${eligiblePoems.length} poems (${verseCount} verses)...`,
        );
      }
    }

    console.info('Building SQLite indexes and FTS5 table...');
    sqlite.exec(`
      CREATE INDEX idx_poets_slug ON poets(slug);
      CREATE INDEX idx_poets_era ON poets(era_slug);
      CREATE INDEX idx_poets_name_norm ON poets(name_norm);

      CREATE INDEX idx_poems_slug ON poems(slug);
      CREATE INDEX idx_poems_poet ON poems(poet_id);
      CREATE INDEX idx_poems_meter ON poems(meter_slug);
      CREATE INDEX idx_poems_verified ON poems(verification_status);

      CREATE INDEX idx_verses_poem_pos ON verses(poem_id, position);
      CREATE INDEX idx_verses_first_letter ON verses(first_letter);
      CREATE INDEX idx_verses_rhyme_letter ON verses(rhyme_letter);

      CREATE VIRTUAL TABLE verses_fts USING fts5(
        text_norm,
        content='verses',
        content_rowid='id',
        tokenize='unicode61 remove_diacritics 0'
      );
      INSERT INTO verses_fts(verses_fts) VALUES('rebuild');
      INSERT INTO verses_fts(verses_fts) VALUES('optimize');
      ANALYZE;
    `);

    const generatedAt = new Date().toISOString();
    // Editing the wording or provenance can change the archive without changing the count.
    const version = `${generatedAt.replace(/[^0-9]/gu, '')}-${randomUUID()}`;
    const insertMeta = sqlite.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
    insertMeta.run('schema_version', String(SCHEMA_VERSION));
    insertMeta.run('version', version);
    insertMeta.run('generated_at', generatedAt);
    insertMeta.run('verse_count', String(verseCount));
    insertMeta.run('poem_count', String(eligiblePoems.length));
    insertMeta.run('poet_count', String(poetIdMap.size));

    sqlite.exec('PRAGMA journal_mode = DELETE; VACUUM;');
    sqlite.close();

    const compressedFile = `diwan-${version}.db.gz`;
    const compressedPath = join(OUT_DIR, compressedFile);
    console.info(`Compressing diwan.db -> ${compressedFile}...`);
    await pipeline(
      createReadStream(DB_PATH),
      createGzip({ level: 9 }),
      createWriteStream(compressedPath, { flags: 'wx' }),
    );

    const [dbSha, gzSha] = await Promise.all([sha256File(DB_PATH), sha256File(compressedPath)]);
    const uncompressedBytes = statSync(DB_PATH).size;
    const compressedBytes = statSync(compressedPath).size;

    const manifest = {
      schemaVersion: SCHEMA_VERSION,
      version,
      generatedAt,
      dbFile: 'diwan.db',
      compressedFile,
      sha256: dbSha,
      compressedSha256: gzSha,
      uncompressedBytes,
      compressedBytes,
      counts: {
        poets: poetIdMap.size,
        poems: eligiblePoems.length,
        verses: verseCount,
      },
    };

    writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    console.info('SQLite export complete:', JSON.stringify(manifest, null, 2));
  } finally {
    try {
      sqlite.close();
    } catch {
      // already closed
    }
    await pg.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
