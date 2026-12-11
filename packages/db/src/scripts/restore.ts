import { createReadStream, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { createDatabase } from '../client';
import { MIGRATIONS_FOLDER, runMigrations } from '../migrate';
import { ident, verifyBackup, type Manifest } from './backup';
import { loadRootEnv } from './env';

/*
 * Restore a backup made by `backup` into an EMPTY database:
 *
 *   RESTORE_DATABASE_URL=postgres://... pnpm --filter @workspace/db restore <backup-folder>
 *
 * The schema comes from this checkout's migrations (use the commit in manifest.json, or newer:
 * columns added since are left at their defaults), then each table is loaded back and its
 * row count checked against the manifest. It refuses a database that already has tables, and the
 * one the backup came from, so it cannot overwrite live data. Use a fresh Neon branch or database.
 */
loadRootEnv();

async function main(): Promise<number> {
  const dir = process.argv[2];
  const target = process.env.RESTORE_DATABASE_URL;
  if (!dir || !target) {
    console.error('Usage: RESTORE_DATABASE_URL=<empty database url> pnpm restore <backup-folder>');
    return 1;
  }
  const problems = await verifyBackup(dir);
  if (problems.length > 0) {
    for (const problem of problems) console.error(`PROBLEM: ${problem}`);
    console.error('The backup does not verify; nothing was restored.');
    return 1;
  }
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as Manifest;
  const url = new URL(target);
  console.log(`Restoring into ${url.hostname}${url.pathname}`);
  if (url.hostname === manifest.database.host && url.pathname.slice(1) === manifest.database.name) {
    console.error('STOPPED: that is the database the backup came from. Restore into a new one.');
    return 1;
  }

  const journal = JSON.parse(
    readFileSync(join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8'),
  ) as { entries: unknown[] };
  if (journal.entries.length < manifest.migrations.applied) {
    console.error(
      `STOPPED: the backup has ${manifest.migrations.applied} migrations, this checkout only ` +
        `${journal.entries.length}. Update the checkout first.`,
    );
    return 1;
  }

  const handle = createDatabase(target, { max: 1, applicationName: 'restore' });
  try {
    const [existing] = await handle.sql`
      SELECT count(*)::int AS n FROM information_schema.tables
      WHERE table_schema IN ('public', 'drizzle') AND table_type = 'BASE TABLE'`;
    if (Number(existing?.n) > 0) {
      console.error('STOPPED: the target database is not empty. Restore only into a new one.');
      return 1;
    }
    await runMigrations(target);
    console.log('Schema created from the migrations.');

    const data = manifest.tables.filter(
      (t) => `${t.schema}.${t.name}` !== 'drizzle.__drizzle_migrations',
    );
    await handle.sql.begin(async (tx) => {
      // Rows reference each other in any order (posts reference posts), and turning checks off
      // needs a superuser. So: drop the foreign keys, load, then add them back, which also
      // re-checks every reference. All inside this transaction: any failure undoes the lot.
      const keys = await tx`
        SELECT conrelid::regclass::text AS tbl, conname AS name, pg_get_constraintdef(oid) AS def
        FROM pg_constraint
        WHERE contype = 'f' AND connamespace = 'public'::regnamespace`;
      for (const key of keys) {
        await tx.unsafe(`ALTER TABLE ${key.tbl} DROP CONSTRAINT ${ident(String(key.name))}`);
      }
      const targets = data.map((t) => `${ident(t.schema)}.${ident(t.name)}`);
      await tx.unsafe(`TRUNCATE ${targets.join(', ')}`);
      for (const table of data) {
        const name = `${ident(table.schema)}.${ident(table.name)}`;
        const cols = table.columns.map(ident).join(', ');
        const insert = `INSERT INTO ${name} (${cols}) SELECT ${cols} FROM json_populate_recordset(null::${name}, $1::json)`;
        let batch: string[] = [];
        let size = 0;
        const flush = async () => {
          if (batch.length > 0) await tx.unsafe(insert, [`[${batch.join(',')}]`]);
          batch = [];
          size = 0;
        };
        const lines = createInterface({
          input: createReadStream(join(dir, table.file)),
          crlfDelay: Infinity,
        });
        for await (const line of lines) {
          if (line === '') continue;
          batch.push(line);
          size += line.length;
          if (batch.length >= 1000 || size >= 4_000_000) await flush();
        }
        await flush();
        const [count] = await tx.unsafe(`SELECT count(*)::int AS n FROM ${name}`);
        if (Number(count?.n) !== table.rows) {
          throw new Error(
            `${table.schema}.${table.name}: ${count?.n} rows restored, ${table.rows} expected`,
          );
        }
        // Serial columns carry on after the highest restored value.
        for (const column of table.columns) {
          const [sequence] = await tx`
            SELECT pg_get_serial_sequence(${name}, ${column}) AS s`;
          if (sequence?.s) {
            await tx.unsafe(
              `SELECT setval('${sequence.s}', coalesce((SELECT max(${ident(column)}) FROM ${name}), 0) + 1, false)`,
            );
          }
        }
        console.log(`  ${table.schema}.${table.name}: ${table.rows} rows`);
      }
      for (const key of keys) {
        await tx.unsafe(
          `ALTER TABLE ${key.tbl} ADD CONSTRAINT ${ident(String(key.name))} ${key.def}`,
        );
      }
      console.log(`  ${keys.length} foreign keys re-added and checked`);
    });
    console.log(`RESTORED: ${data.length} tables from ${manifest.createdAt}.`);
    return 0;
  } catch (error) {
    console.error(`RESTORE FAILED: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  } finally {
    await handle.close();
  }
}

process.exitCode = await main();
