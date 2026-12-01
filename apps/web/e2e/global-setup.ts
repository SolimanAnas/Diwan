import { createDatabase } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything, seedAll } from '@workspace/db/seed';

/** Fresh, seeded test database for every end-to-end run. */
export default async function globalSetup() {
  const url =
    process.env.TEST_DATABASE_URL ?? 'postgres://poetry:poetry@localhost:5432/poetry_test';
  if (!/\/[\w-]*test[\w-]*(\?|$)/u.test(url)) {
    throw new Error(
      `Refusing to reset "${url}": the end-to-end database name must contain "test".`,
    );
  }
  const reset = createDatabase(url, { max: 1 });
  await dropEverything(reset.db);
  await reset.close();
  await runMigrations(url);
  const seed = createDatabase(url, { max: 1 });
  await seedAll(seed.db);
  await seed.close();
}
