import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createDatabase, requireDatabaseUrl } from '../client';
import { MIGRATIONS_FOLDER } from '../migrate';
import { loadRootEnv } from './env';

/*
 * Read-only: which database is this, what is applied, and what would `pnpm migrate` apply?
 * Never prints credentials (only the host and database name) and never writes.
 *
 * Exit code: 0 = migrations pending, 3 = pending and some look destructive,
 *            2 = nothing pending, 1 = could not check.
 */
loadRootEnv();

interface JournalEntry {
  when: number;
  tag: string;
}

// Statements that can lose data or break running code; flagged, not blocked.
const RISKY = [
  /\bDROP\s+(TABLE|COLUMN|TYPE|SCHEMA|CONSTRAINT|INDEX)\b/iu,
  /\bTRUNCATE\b/iu,
  /\bDELETE\s+FROM\b/iu,
  /\bRENAME\s+(TO|COLUMN)\b/iu,
  /\bALTER\s+COLUMN\b[^;]*\b(TYPE|SET\s+NOT\s+NULL)\b/iu,
];

async function main(): Promise<number> {
  const url = new URL(requireDatabaseUrl());
  console.log(`Database: ${url.hostname}${url.pathname}`);

  const journal = JSON.parse(
    readFileSync(join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8'),
  ) as { entries: JournalEntry[] };

  const handle = createDatabase(url.toString(), { max: 1, applicationName: 'migration-status' });
  let last = 0;
  let applied = 0;
  try {
    const [table] = await handle.sql`SELECT to_regclass('drizzle.__drizzle_migrations') AS t`;
    if (table?.t) {
      const [row] = await handle.sql`
        SELECT count(*)::int AS n, coalesce(max(created_at), 0)::bigint AS last
        FROM drizzle.__drizzle_migrations`;
      applied = Number(row?.n ?? 0);
      last = Number(row?.last ?? 0);
    }
  } finally {
    await handle.close();
  }

  const pending = journal.entries.filter((entry) => entry.when > last);
  console.log(`Applied: ${applied}   In this checkout: ${journal.entries.length}`);
  if (pending.length === 0) {
    console.log('Nothing pending.');
    return 2;
  }

  console.log(`Pending (${pending.length}):`);
  let risky = false;
  for (const entry of pending) {
    const sql = readFileSync(join(MIGRATIONS_FOLDER, `${entry.tag}.sql`), 'utf8');
    const flagged = sql
      .split('--> statement-breakpoint')
      .map((statement) => statement.trim())
      .filter((statement) => RISKY.some((pattern) => pattern.test(statement)))
      .map((statement) => statement.split(/\s+/u).slice(0, 4).join(' '));
    console.log(`  ${entry.tag}`);
    for (const line of flagged) console.log(`    ! may lose data or break code: ${line} ...`);
    if (flagged.length > 0) risky = true;
  }
  return risky ? 3 : 0;
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(`Could not check: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
