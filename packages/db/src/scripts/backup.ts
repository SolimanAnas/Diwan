import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { execFileSync } from 'node:child_process';
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { createDatabase, requireDatabaseUrl } from '../client';
import { loadRootEnv } from './env';

/*
 * A full, verified data backup of the database in DATABASE_URL, with no tools to install.
 *
 *   pnpm --filter @workspace/db backup              make a backup, verify it, print where it is
 *   pnpm --filter @workspace/db backup --verify DIR re-check an existing backup
 *
 * What it does: one read-only REPEATABLE READ snapshot (so every table is from the same
 * instant), each table written as JSON lines (one object per row) to its own file, a manifest (row counts, columns,
 * sizes, SHA-256), then an independent re-read of every file against the manifest. The folder
 * gets its final name only after verification passes; on any failure it is deleted and the
 * exit code is 1. Restore with `restore` (see restore.ts): schema comes from the migrations.
 *
 * Backups hold everything, including sessions and sign-in codes: keep them private. They go to
 * ~/diwan-backups (or DIWAN_BACKUP_DIR). Nothing is ever deleted automatically.
 * Credentials are never printed: only the host and database name.
 */

export interface TableEntry {
  schema: string;
  name: string;
  file: string;
  columns: string[];
  rows: number;
  bytes: number;
  sha256: string;
}

export interface Manifest {
  format: 1;
  createdAt: string;
  database: { host: string; name: string; serverVersion: string };
  repoCommit: string | null;
  migrations: { applied: number; lastCreatedAt: string };
  tables: TableEntry[];
}

/** Tables a backup of this app must contain, or it is not a backup of this app. */
const REQUIRED = [
  'public.users',
  'public.profiles',
  'public.posts',
  'drizzle.__drizzle_migrations',
];

export const ident = (value: string) => `"${value.replaceAll('"', '""')}"`;

/** SHA-256, size and number of newline bytes of a file (JSON escapes newlines inside values). */
async function fingerprint(
  path: string,
): Promise<{ sha256: string; bytes: number; lines: number }> {
  const hash = createHash('sha256');
  let bytes = 0;
  let lines = 0;
  for await (const chunk of createReadStream(path) as AsyncIterable<Buffer>) {
    hash.update(chunk);
    bytes += chunk.length;
    for (const byte of chunk) if (byte === 0x0a) lines += 1;
  }
  return { sha256: hash.digest('hex'), bytes, lines };
}

/** Write rows (already JSON text) to a file, one per line, with backpressure. */
async function writeLines(rows: AsyncIterable<string[]>, path: string): Promise<void> {
  const out = createWriteStream(path);
  let failure: Error | undefined;
  out.on('error', (error) => (failure = error));
  for await (const batch of rows) {
    if (failure) throw failure;
    if (!out.write(batch.map((line) => `${line}\n`).join(''))) await once(out, 'drain');
  }
  out.end();
  await once(out, 'finish');
  if (failure) throw failure;
}

/** Re-read every file and compare with the manifest. Returns the problems found. */
export async function verifyBackup(dir: string): Promise<string[]> {
  const problems: string[] = [];
  const manifestPath = join(dir, 'manifest.json');
  if (!existsSync(manifestPath)) return ['manifest.json is missing'];
  let manifest: Manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Manifest;
  } catch {
    return ['manifest.json is not valid JSON'];
  }
  const names = new Set(manifest.tables.map((table) => `${table.schema}.${table.name}`));
  for (const required of REQUIRED) {
    if (!names.has(required)) problems.push(`required table ${required} is not in the backup`);
  }
  for (const table of manifest.tables) {
    const label = `${table.schema}.${table.name}`;
    const path = join(dir, table.file);
    if (!existsSync(path)) {
      problems.push(`${label}: file ${table.file} is missing`);
      continue;
    }
    const seen = await fingerprint(path);
    if (seen.bytes !== table.bytes) problems.push(`${label}: size ${seen.bytes} != ${table.bytes}`);
    if (seen.sha256 !== table.sha256) problems.push(`${label}: checksum differs`);
    if (seen.lines !== table.rows)
      problems.push(`${label}: ${seen.lines} rows in file, ${table.rows} expected`);
  }
  return problems;
}

function gitCommit(): string | null {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

const stamp = (date: Date) =>
  date
    .toISOString()
    .replace(/[-:]/gu, '')
    .replace(/\.\d+Z$/u, 'Z');

async function makeBackup(): Promise<number> {
  const url = new URL(requireDatabaseUrl());
  const root = process.env.DIWAN_BACKUP_DIR || join(homedir(), 'diwan-backups');
  const name = `diwan-${url.pathname.slice(1)}-${stamp(new Date())}`;
  const finalDir = join(root, name);
  const workDir = `${finalDir}.partial`;
  console.log(`Backing up ${url.hostname}${url.pathname}`);

  const handle = createDatabase(url.toString(), { max: 1, applicationName: 'backup' });
  try {
    mkdirSync(workDir, { recursive: true });
    const tables: TableEntry[] = [];
    let serverVersion = '';
    let applied = 0;
    let lastCreatedAt = '0';

    // One snapshot for everything: every table is from the same instant, and it cannot write.
    await handle.sql.begin('isolation level repeatable read read only', async (tx) => {
      const [version] = await tx`SELECT current_setting('server_version') AS v`;
      serverVersion = String(version?.v);
      const listed = await tx`
        SELECT table_schema AS s, table_name AS t
        FROM information_schema.tables
        WHERE table_type = 'BASE TABLE' AND table_schema IN ('public', 'drizzle')
        ORDER BY 1, 2`;
      for (const { s, t } of listed) {
        const columns = (
          await tx`
            SELECT column_name AS c FROM information_schema.columns
            WHERE table_schema = ${s} AND table_name = ${t} AND is_generated = 'NEVER'
            ORDER BY ordinal_position`
        ).map((row) => String(row.c));
        const target = `${ident(s)}.${ident(t)}`;
        const [count] = await tx.unsafe(`SELECT count(*)::int AS n FROM ${target}`);
        const file = `${s}.${t}.jsonl`;
        const path = join(workDir, file);
        // One JSON object per row. JSON escapes newlines, so lines == rows; every column type
        // survives the round trip because restore reads it back through json_populate_recordset.
        const select = `SELECT row_to_json(r)::text AS j FROM (SELECT ${columns.map(ident).join(', ')} FROM ${target}) r`;
        const batches = (async function* () {
          for await (const rows of tx.unsafe(select).cursor(2000)) {
            yield rows.map((row) => String(row.j));
          }
        })();
        await writeLines(batches, path);
        const { sha256, bytes } = await fingerprint(path);
        tables.push({ schema: s, name: t, file, columns, rows: Number(count?.n), bytes, sha256 });
        console.log(`  ${s}.${t}: ${count?.n} rows`);
      }
      const [migrations] = await tx`
        SELECT count(*)::int AS n, coalesce(max(created_at), 0)::text AS last
        FROM drizzle.__drizzle_migrations`;
      applied = Number(migrations?.n);
      lastCreatedAt = String(migrations?.last);
    });

    const manifest: Manifest = {
      format: 1,
      createdAt: new Date().toISOString(),
      database: { host: url.hostname, name: url.pathname.slice(1), serverVersion },
      repoCommit: gitCommit(),
      migrations: { applied, lastCreatedAt },
      tables,
    };
    writeFileSync(join(workDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

    console.log('Verifying the backup (re-reading every file)...');
    const problems = await verifyBackup(workDir);
    if (problems.length > 0) {
      for (const problem of problems) console.error(`  PROBLEM: ${problem}`);
      throw new Error('the backup did not verify');
    }
    renameSync(workDir, finalDir);
    const rows = tables.reduce((sum, table) => sum + table.rows, 0);
    const size = tables.reduce((sum, table) => sum + statSync(join(finalDir, table.file)).size, 0);
    console.log(
      `BACKUP VERIFIED: ${tables.length} tables, ${rows} rows, ${(size / 1048576).toFixed(1)} MB`,
    );
    console.log(`Saved to: ${finalDir}`);
    return 0;
  } catch (error) {
    rmSync(workDir, { recursive: true, force: true });
    console.error(`BACKUP FAILED: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  } finally {
    await handle.close();
  }
}

if (process.argv[1]?.endsWith('backup.ts')) {
  loadRootEnv();
  const verifyIndex = process.argv.indexOf('--verify');
  if (verifyIndex > -1) {
    const dir = process.argv[verifyIndex + 1];
    const problems = dir ? await verifyBackup(dir) : ['no folder given'];
    for (const problem of problems) console.error(`PROBLEM: ${problem}`);
    console.log(problems.length === 0 ? 'Backup verified.' : 'Backup did NOT verify.');
    process.exitCode = problems.length === 0 ? 0 : 1;
  } else {
    process.exitCode = await makeBackup();
  }
}
