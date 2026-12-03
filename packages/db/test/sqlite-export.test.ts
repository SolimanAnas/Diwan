import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { normalizeForSearch } from '@workspace/arabic';
import { describe, expect, it } from 'vitest';

const distDir = join(process.cwd(), 'dist-sqlite');
const dbPath = join(distDir, 'diwan.db');
const manifestPath = join(distDir, 'diwan-manifest.json');

describe.skipIf(!existsSync(dbPath) || !existsSync(manifestPath))(
  'exported sqlite distribution',
  () => {
    it('contains only eligible public-domain/licensed non-rejected poems and matches manifest counts', () => {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
        version: string;
        counts: { poets: number; poems: number; verses: number };
      };
      const db = new DatabaseSync(dbPath, { readOnly: true });
      try {
        const poetCount = (db.prepare('SELECT COUNT(*) AS c FROM poets').get() as { c: number }).c;
        const poemCount = (db.prepare('SELECT COUNT(*) AS c FROM poems').get() as { c: number }).c;
        const verseCount = (db.prepare('SELECT COUNT(*) AS c FROM verses').get() as { c: number })
          .c;
        expect(poetCount).toBe(manifest.counts.poets);
        expect(poemCount).toBe(manifest.counts.poems);
        expect(verseCount).toBe(manifest.counts.verses);

        const ineligible = (
          db
            .prepare(
              "SELECT COUNT(*) AS c FROM poems WHERE verification_status = 'rejected' OR rights_status NOT IN ('public_domain', 'licensed')",
            )
            .get() as { c: number }
        ).c;
        expect(ineligible).toBe(0);

        const norm = normalizeForSearch('قِفَا نَبْكِ');
        const hits = db
          .prepare(
            'SELECT v.sadr FROM verses_fts f JOIN verses v ON v.id = f.rowid WHERE verses_fts MATCH ? LIMIT 5',
          )
          .all(`"${norm.split(' ').join('" "')}"`);
        expect(hits.length).toBeGreaterThan(0);
      } finally {
        db.close();
      }
    });
  },
);
